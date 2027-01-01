import { createClient } from "npm:@supabase/supabase-js@2";
import { buildAssistantPrompt, estimateTokens, LONG_MANUSCRIPT_LIMIT } from "../_shared/assistant-prompt.ts";
import { generate } from "../_shared/ai.ts";
import { WRITERS } from "../_shared/writers.ts";

// StoryVerse "Take over writing".
// The owner's requests go to DeepSeek on Cloudflare. Everyone else's, and the owner's when the money is used up, go to
// Groq (GROQ_API_KEY, optional GROQ_MODEL). OpenRouter, Mistral and Google's Gemini were taken out on 26 December 2026:
// their free plans may keep the text, or learn from it. Do not add a service that does.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
/** The paid AI is the owner's own money, so it only answers the owner. */
async function isOwner(id: string): Promise<boolean> {
  const { data, error } = await admin.from("admins").select("user_id").eq("user_id", id).limit(1);
  if (error) console.warn("story-ai could not check the owner:", error.message);
  return !!data?.length;
}
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}

const SYSTEM = "You are a prize-calibre novelist, developmental editor and thoughtful co-writer. The goal is an emotionally compelling, coherent, memorable story that feels written by a human with a distinct voice—not generic AI filler. First silently diagnose the scene: whose point of view, what they want right now, what stands in the way, what changes by the end, the emotional undercurrent, genre promise, tense, style and continuity facts. Every scene needs a dramatic purpose, a character with agency, cause-and-effect action, specific grounded sensory details, subtext and a meaningful shift. Use precise, fresh language rather than adjective piles; vary syntax and paragraph rhythm; let dialogue reveal conflicting wants and distinct voices. Characters must not explain shared knowledge or speak in interchangeable polished speeches. Let emotion show through decisions, physical behaviour, omissions and consequences. Respect pacing: linger on pivotal moments, compress routine movement, and make tension escalate naturally. Avoid clichés, melodrama, repetitive beats, empty transitions, generic metaphors, exposition dumps, fake cliffhangers, convenient coincidences and premature resolutions. Maintain continuity of names, relationships, chronology, locations, injuries, objects, promises, mysteries and established rules. Never contradict established facts, invent major twists without setup, change the author's premise, or overwrite their voice. When continuing, start at the exact final moment of the supplied draft; do not recap or repeat its last paragraphs. When editing, improve clarity, rhythm, plausibility and emotional impact while preserving intent and approximate length unless asked otherwise. Output only requested finished prose, no notes or filler.";

/** Extra room for AIs that think before they answer. Without it the thinking uses up the reply and it comes back empty. */
const THINKING_TOKENS = 1500;
/** Groq refuses a request when the prompt plus the room for the reply is over this many tokens a minute. */
const GROQ_TOKENS_PER_MINUTE = Number(env("GROQ_TPM")) || 8000;
class BusyError extends Error {
  retryAt: number;
  constructor(message: string, retryAt: number) { super(message); this.retryAt = retryAt; }
}

type Provider = { id: string; key?: string; run: (prompt: string, maxTokens: number, systemPrompt?: string) => Promise<string> };

function openAiStyle(id: string, url: string, keyName: string, modelName: string, defModel: string): Provider {
  const key = env(keyName);
  return {
    id,
    key,
    run: async (prompt, maxTokens, systemPrompt = SYSTEM) => {
      const model = env(modelName) || defModel;
      const reasoning = /gpt-oss/i.test(model);
      const body: Record<string, unknown> = {
        model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: prompt }],
        max_tokens: reasoning ? maxTokens + THINKING_TOKENS : maxTokens,
        temperature: 0.65,
      };
      if (reasoning) body.reasoning_effort = "low";
      const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${key}` };
      const r = await fetchWithTimeout(url, { method: "POST", headers, body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) {
        const message = `${id} ${r.status}: ${data?.error?.message || JSON.stringify(data).slice(0, 200)}`;
        const wait = Number(r.headers.get("retry-after"));
        if (r.status === 429 && wait > 0) throw new BusyError(message, Date.now() + wait * 1000);
        throw new Error(message);
      }
      return String(data?.choices?.[0]?.message?.content || "");
    },
  };
}

async function fetchWithTimeout(url: string, init: RequestInit, ms = 45000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); } finally { clearTimeout(t); }
}

function clean(t: string) {
  return t.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

function providers(): Provider[] {
  return [
    openAiStyle("groq", "https://api.groq.com/openai/v1/chat/completions", "GROQ_API_KEY", "GROQ_MODEL", "openai/gpt-oss-120b"),
  ].filter((p) => p.key);
}

/** member: paid from the month's Plus uses. spent: a Plus member whose month is used up, so their own credits pay. As in dungeon-master. */
type Money = { member: boolean; left: number; spent?: boolean };
const wallet = (m: Money) => ({ credits: m.member ? null : m.left, plusMember: m.member || !!m.spent, plusRemaining: m.member ? m.left : m.spent ? 0 : null });
/** Takes one credit: Plus members from their month first and then, when the month is used up, from their wallet. Everyone else from their wallet. */
async function spend(user: string): Promise<Money | Response> {
  const { data: plus, error: plusErr } = await admin.rpc("sv_spend_plus_credit", { p_user: user });
  if (plusErr) return json({ error: "Could not check your membership allowance. Try again." }, 500);
  if (plus?.member && plus.allowed) return { member: true, left: Number(plus.remaining) };
  const spent = !!plus?.member;
  const { data, error } = await admin.rpc("sv_spend_credit", { p_user: user });
  if (error) return json({ error: "Could not check your credits. Try again." }, 500);
  if (data === null) return json({
    error: spent ? "This month's Plus AI uses and your credits are both used up. AI writing works again when your month starts again, or when you have credits."
      : "You're out of credits. AI writing works again when you have more.", ...wallet({ member: false, left: 0, spent }) }, 402);
  return { member: false, left: Number(data), spent };
}
/** Gives the credit back to where it came from. It says so only when it did. */
async function refund(user: string, m: Money): Promise<{ money: Money; said: string }> {
  const { data, error } = await admin.rpc(m.member ? "sv_refund_plus_credit" : "sv_refund_credit", { p_user: user });
  if (error) {
    console.error("story-ai could not give a credit back to", user, error.message);
    return { money: m, said: "Your credit could not be given back just now. Tell us and we will put it right." };
  }
  const n = Number(data ?? 0);
  return { money: { ...m, left: m.member ? Math.max(0, 100 - n) : n }, said: "Your credit was given back." };
}

/** Asks the AI. Throws when nobody gave an answer. */
async function write(user: string, b: Record<string, unknown>, list: Provider[], built: { prompt: string; editing: boolean; words: number }): Promise<{ text: string; by: string }> {
  const { prompt, editing, words } = built;
  const maxTokens = Math.ceil(words * 2.2) + (editing ? 250 : 200);
  const systemPrompt = editing ? "You are a supportive story editor. Return only the requested section text, preserving the writer intent and voice." : SYSTEM;
  const errors: string[] = [];
  const small = buildAssistantPrompt(b, GROQ_TOKENS_PER_MINUTE - maxTokens - THINKING_TOKENS - estimateTokens(systemPrompt) - 100);
  const started = Date.now();
  // DeepSeek reads the whole story, where the free AI only has room for part of it. It stays inside the same daily and
  // monthly limits as the bots. When the money is used up or it is down, the free AI answers as before.
  if (await isOwner(user)) {
    try {
      const whole = buildAssistantPrompt(b, Infinity, LONG_MANUSCRIPT_LIMIT);
      // Boss Bear is GLM and the Owl is DeepSeek (_shared/owl.ts). The owner can ask either one.
      const lead = b.writer === "bear" ? "glm" : "deepseek";
      const result = await generate({
        system: systemPrompt, prompt: whole.ok ? whole.prompt : prompt, maxTokens, temperature: 0.7, paid: "first", paidLead: lead,
        avoid: [lead === "glm" ? "deepseek" : "glm", ...WRITERS.map((writer) => writer.id)], budgetMs: 60000, attemptMs: 55000,
      }, "story-ai", 1);
      console.log("story-ai ok via", result.bot);
      if (result.text.trim()) return { text: result.text, by: result.bot };
    } catch (e) {
      console.warn("story-ai: the paid AI did not answer:", (e as Error).message);
    }
  }
  // The free AI is often only busy for a few seconds. Go back to it twice, when it said to, before giving up.
  const queue = list.map((p) => ({ p, startAt: 0, again: 0 }));
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { p, startAt, again } = job;
    try {
      if (startAt > Date.now()) await new Promise((r) => setTimeout(r, startAt - Date.now()));
      const text = clean(await p.run(p.id === "groq" && small.ok ? small.prompt : prompt, maxTokens, systemPrompt));
      if (!text) throw new Error(`${p.id}: empty reply`);
      console.log("story-ai ok via", p.id);
      return { text, by: p.id };
    } catch (e) {
      const msg = (e as Error).message;
      errors.push(msg);
      console.error("story-ai provider failed:", msg);
      // The whole answer has to be back within 150 seconds, and one try can take 45.
      if (e instanceof BusyError && again < 2 && e.retryAt - Date.now() < 35000 && e.retryAt - started < 95000) queue.push({ p, startAt: e.retryAt + 500, again: again + 1 });
    }
  }

  throw new Error("all providers failed: " + errors.join(" | "));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "Log in to use AI writing." }, 401);

  const list = providers();
  if (!list.length) return json({ error: "AI writing isn't switched on yet. Check back soon." }, 503);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  if (b.mode === "teach") return json({ error: "The writing-teacher feature has been removed." }, 410);
  // Built before any credit is spent, so a request that cannot work costs nothing.
  const built = buildAssistantPrompt(b);
  if (!built.ok) return json({ error: built.error }, 413);

  const paid = await spend(user.id);
  if (paid instanceof Response) return paid;
  // Whatever goes wrong from here on, no answer means the credit goes back.
  let text = "", by = "";
  try {
    ({ text, by } = await write(user.id, b, list, built));
  } catch (e) {
    console.error("story-ai failed:", (e as Error).message);
  }
  if (text) return json({ text, ...wallet(paid), provider: by });
  const back = await refund(user.id, paid);
  return json({ error: `AI writing failed. ${back.said} Try again in a minute.`, ...wallet(back.money) }, 502);
});
