import { createClient } from "npm:@supabase/supabase-js@2";
import { googleAllowed } from "../_shared/google.ts";
import { buildAssistantPrompt, estimateTokens, LONG_MANUSCRIPT_LIMIT } from "../_shared/assistant-prompt.ts";
import { generate } from "../_shared/ai.ts";
import { WRITERS } from "../_shared/writers.ts";

// StoryVerse "Take over writing".
// Tries free AI services in order and only falls back to Gemini (billed) last.
// Add any of these Supabase secrets; services with no key are skipped:
//   GROQ_API_KEY        (console.groq.com)        optional GROQ_MODEL
//   OPENROUTER_API_KEY  (openrouter.ai)           optional OPENROUTER_MODEL
//   MISTRAL_API_KEY     (console.mistral.ai)      optional MISTRAL_MODEL
//   GEMINI_API_KEY      (aistudio.google.com)     optional AI_MODEL  <- last, only with GOOGLE_PAID_PLAN = yes
// Optional AI_ORDER, e.g. "groq,openrouter,mistral,gemini".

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
  constructor(message: string, readonly retryAt: number) { super(message); }
}

type Provider = { id: string; key?: string; run: (prompt: string, maxTokens: number, systemPrompt?: string) => Promise<string> };

function openAiStyle(id: string, url: string, keyName: string, modelName: string, defModel: string): Provider {
  const key = env(keyName);
  return {
    id,
    key,
    run: async (prompt, maxTokens, systemPrompt = SYSTEM) => {
      const model = env(modelName) || defModel;
      const reasoning = id === "openrouter" || /gpt-oss/i.test(model); // OpenRouter's free pick is often a thinking model.
      const body: Record<string, unknown> = {
        model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: prompt }],
        max_tokens: reasoning ? maxTokens + THINKING_TOKENS : maxTokens,
        temperature: 0.65,
      };
      if (id === "openrouter") body.reasoning = { effort: "low" };
      else if (reasoning) body.reasoning_effort = "low";
      const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${key}` };
      if (id === "openrouter") { headers["HTTP-Referer"] = "https://curtisweal-cmd.github.io/storyvs"; headers["X-Title"] = "StoryVerse"; }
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

function gemini(): Provider {
  const key = googleAllowed(env("GOOGLE_PAID_PLAN")) ? env("GEMINI_API_KEY") : undefined;
  return {
    id: "gemini",
    key,
    run: async (prompt, maxTokens, systemPrompt = SYSTEM) => {
      const model = env("AI_MODEL") || "gemini-3.8-flash";
      const r = await fetchWithTimeout(
        `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
        {
          method: "POST",
          headers: { "content-type": "application/json", "x-goog-api-key": key! },
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { maxOutputTokens: maxTokens, temperature: 0.9 },
          }),
        },
      );
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`gemini ${r.status}: ${data?.error?.message || "error"}`);
      const parts = data?.candidates?.[0]?.content?.parts || [];
      return parts.map((p: { text?: string }) => p.text || "").join("");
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
  const all: Record<string, Provider> = {
    groq: openAiStyle("groq", "https://api.groq.com/openai/v1/chat/completions", "GROQ_API_KEY", "GROQ_MODEL", "openai/gpt-oss-120b"),
    openrouter: openAiStyle("openrouter", "https://openrouter.ai/api/v1/chat/completions", "OPENROUTER_API_KEY", "OPENROUTER_MODEL", "openrouter/free"),
    mistral: openAiStyle("mistral", "https://api.mistral.ai/v1/chat/completions", "MISTRAL_API_KEY", "MISTRAL_MODEL", "mistral-small-latest"),
    gemini: gemini(),
  };
  const order = (env("AI_ORDER") || "groq,openrouter,mistral,gemini").split(",").map((s) => s.trim().toLowerCase());
  const list = order.filter((id) => id !== "gemini" && all[id]).map((id) => all[id]);
  list.push(all.gemini); // Gemini always last
  return list.filter((p) => p.key);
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
  const { prompt, editing, words } = built;

  // StoryVerse Plus members use their monthly allowance first; everyone else spends a wallet credit.
  let memberUse = false;
  let bal: number | null = null;
  const { data: plus, error: plusErr } = await admin.rpc("sv_spend_plus_credit", { p_user: user.id });
  if (plusErr) return json({ error: "Could not check your membership allowance. Try again." }, 500);
  if (plus?.member) {
    memberUse = true;
    if (!plus.allowed) return json({ error: "You've used your 100 Plus AI generations for this billing month. Your allowance resets with your next renewal.", credits: null, plusMember: true, plusRemaining: 0 }, 402);
    bal = Number(plus.remaining);
  } else {
    const { data, error: spendErr } = await admin.rpc("sv_spend_credit", { p_user: user.id });
    if (spendErr) return json({ error: "Could not check your credits. Try again." }, 500);
    bal = data;
    if (bal === null) return json({ error: "You're out of credits. Grab a pack in Profile to keep going.", credits: 0 }, 402);
  }

  const maxTokens = Math.ceil(words * 2.2) + (editing ? 250 : 200);
  const systemPrompt = editing ? "You are a supportive story editor. Return only the requested section text, preserving the writer intent and voice." : SYSTEM;
  const errors: string[] = [];
  const small = buildAssistantPrompt(b, GROQ_TOKENS_PER_MINUTE - maxTokens - THINKING_TOKENS - estimateTokens(systemPrompt) - 100);
  const started = Date.now();
  // DeepSeek reads the whole story, where the free AI only has room for part of it. It stays inside the same daily and
  // monthly limits as the bots. When the money is used up or it is down, the free AI answers as before.
  if (await isOwner(user.id)) {
    try {
      const whole = buildAssistantPrompt(b, Infinity, LONG_MANUSCRIPT_LIMIT);
      const result = await generate({
        system: systemPrompt, prompt: whole.ok ? whole.prompt : prompt, maxTokens, temperature: 0.7, gemini: "first", paidLead: "deepseek",
        avoid: ["glm", ...WRITERS.map((writer) => writer.id)], budgetMs: 60000, attemptMs: 55000,
      }, "story-ai", 1);
      console.log("story-ai ok via", result.bot);
      return json({ text: result.text, credits: memberUse ? null : bal, plusMember: memberUse, plusRemaining: memberUse ? bal : null, provider: result.bot });
    } catch (e) {
      console.warn("story-ai: DeepSeek did not answer:", (e as Error).message);
    }
  }
  // The free AI is often only busy for a few seconds. Go back to it once, when it said to, before giving up.
  const queue = list.map((p) => ({ p, startAt: 0 }));
  for (let job = queue.shift(); job; job = queue.shift()) {
    const { p, startAt } = job;
    try {
      if (startAt > Date.now()) await new Promise((r) => setTimeout(r, startAt - Date.now()));
      const text = clean(await p.run(p.id === "groq" && small.ok ? small.prompt : prompt, maxTokens, systemPrompt));
      if (!text) throw new Error(`${p.id}: empty reply`);
      console.log("story-ai ok via", p.id);
      return json({ text, credits: memberUse ? null : bal, plusMember: memberUse, plusRemaining: memberUse ? bal : null, provider: p.id });
    } catch (e) {
      const msg = (e as Error).message;
      errors.push(msg);
      console.error("story-ai provider failed:", msg);
      // The whole answer has to be back within 150 seconds, and one try can take 45.
      if (e instanceof BusyError && !startAt && e.retryAt - Date.now() < 35000 && e.retryAt - started < 95000) queue.push({ p, startAt: e.retryAt + 500 });
    }
  }

  console.error("story-ai all providers failed:", errors.join(" | "));
  const { data: back } = memberUse
    ? await admin.rpc("sv_refund_plus_credit", { p_user: user.id })
    : await admin.rpc("sv_refund_credit", { p_user: user.id });
  return json({ error: "AI writing failed, so your credit was given back. Try again in a minute.", credits: memberUse ? null : back, plusMember: memberUse, plusRemaining: memberUse ? Math.max(0, 100 - Number(back ?? 0)) : null }, 502);
});

