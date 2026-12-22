import { createClient } from "npm:@supabase/supabase-js@2";
import { buildPromptContext, DEFAULT_FORMAT, normalizeStoryContext, randomizeMissingContext, type StoryContext } from "../_shared/story-context.ts";

// StoryVerse "Take over writing".
// Tries free AI services in order and only falls back to Gemini (billed) last.
// Add any of these Supabase secrets; services with no key are skipped:
//   GROQ_API_KEY        (console.groq.com)        optional GROQ_MODEL
//   OPENROUTER_API_KEY  (openrouter.ai)           optional OPENROUTER_MODEL
//   MISTRAL_API_KEY     (console.mistral.ai)      optional MISTRAL_MODEL
//   GEMINI_API_KEY      (aistudio.google.com)     optional AI_MODEL  <- last
// Optional AI_ORDER, e.g. "groq,openrouter,mistral,gemini".

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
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
const TEACHER_SYSTEM = "You are StoryVerse Writing School: an excellent, patient novelist teaching another writer. Your job is to build skill and confidence, not flatter or take over. Be honest, specific and kind. Diagnose the actual draft rather than giving generic advice. Explain the craft principle, why it matters to the reader, show a short before-and-after example using the author's material, and give one manageable exercise. Teach story structure, character desire and contradiction, stakes, scene goals, conflict, pacing, point of view, voice, dialogue, subtext, setting, sensory detail, emotional turns, continuity and revision. Do not dump a long checklist. Prioritise the single change with the biggest impact. Never rewrite the whole draft unless asked. Structure answers as WHAT WORKS, WHAT TO IMPROVE, WHY IT MATTERS, EXAMPLE, YOUR TURN. Do not pretend weak writing is strong; make feedback useful and respectful.";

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
        max_tokens: reasoning ? maxTokens + 1500 : maxTokens,
        temperature: 0.78,
      };
      if (reasoning) body.reasoning_effort = "low";
      const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${key}` };
      if (id === "openrouter") { headers["HTTP-Referer"] = "https://curtisweal-cmd.github.io/storyvs"; headers["X-Title"] = "StoryVerse"; }
      const r = await fetchWithTimeout(url, { method: "POST", headers, body: JSON.stringify(body) });
      const data = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(`${id} ${r.status}: ${data?.error?.message || JSON.stringify(data).slice(0, 200)}`);
      return String(data?.choices?.[0]?.message?.content || "");
    },
  };
}

function gemini(): Provider {
  const key = env("GEMINI_API_KEY");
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
  const words = [150, 350, 700].includes(Number(b.words)) ? Number(b.words) : 350;
  const teaching = b.mode === "teach";
  const assisting = b.mode === "assist";
  const section = String(b.section || "writing section").slice(0, 80);
  const action = String(b.action || "help").slice(0, 40);
  const content = String(b.content || "").slice(0, 6000);
  const question = String(b.question || "").slice(0, 2000);
  if (teaching && !question.trim()) return json({ error: "Tell your writing teacher what you want to learn." }, 400);
  const story = String(b.story || "");
  const rawPlan = b.plan && typeof b.plan === "object" ? b.plan as Record<string, unknown> : {};
  const suppliedContext = b.storyContext && typeof b.storyContext === "object"
    ? b.storyContext as Record<string, unknown>
    : {};
  const isNewBook = !story.trim() && (b.mode === "write" || b.autoGenerated === true || b.isNewStory === true);
  const contextInput = normalizeStoryContext({
    ...rawPlan,
    ...suppliedContext,
    title: suppliedContext.title ?? b.title ?? rawPlan.title,
    genre: suppliedContext.genre ?? b.genre ?? rawPlan.genre,
    description: suppliedContext.description ?? b.description ?? rawPlan.description,
  });
  const context = (isNewBook
    ? randomizeMissingContext(contextInput)
    : { ...DEFAULT_FORMAT, ...contextInput }) as StoryContext;
  const title = String(context.title || b.title || "Untitled").slice(0, 200);
  const genre = String(context.genre || b.genre || "Other").slice(0, 60);
  const desc = String(context.description || b.description || "").slice(0, 1500);
  const plan = { ...rawPlan, ...context };
  const soFar = story.length > 12000 ? "…" + story.slice(-12000) : story;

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

  const planText = buildPromptContext(context);
  const continuing = assisting && action === "continue";
  const targetedSection = assisting && !continuing && section.toLowerCase() !== "entire manuscript";
  const prompt = targetedSection
    ? "Edit ONLY the requested story section.\\nSECTION: " + section + "\\nACTION: " + action + "\\nCURRENT SECTION CONTENT:\\n<section>\\n" + content + "\\n</section>\\nSTORY TITLE: " + title + "\\nGENRE: " + genre + "\\nDESCRIPTION: " + desc + "\\nAUTHOR PLAN (context; preserve all choices):\\n" + planText + "\\nFULL MANUSCRIPT FOR CONTINUITY ONLY:\\n<manuscript>\\n" + soFar + "\\n</manuscript>\\nReturn ONLY the replacement content for the requested section, not the full manuscript. Preserve established facts, character names, relationships, chronology, point of view and tone. Do not alter unrelated sections. If the section is empty, create useful content grounded in the supplied story. No commentary, labels or markdown fences."
    : continuing
    ? "Continue the author's manuscript. Use the current chapter text as the exact starting point and write only the next passage; never rewrite, repeat, summarize or replace existing text.\\nTITLE: " + title + "\\nGENRE: " + genre + "\\nDESCRIPTION: " + desc + "\\nAUTHOR PLAN:\\n" + planText + "\\nCURRENT CHAPTER ENDING:\\n<chapter>\\n" + content + "\\n</chapter>\\nFULL STORY CONTEXT FOR CONTINUITY:\\n" + soFar.slice(-10000) + "\\nContinue from the final moment, preserving established character voices, point of view, tense, chronology, setting, plot facts and emotional tone. Advance the scene with purposeful action, believable dialogue and meaningful consequences. Avoid generic filler, recap, repeated lines and sudden unearned twists. Write about " + words + " words. Output only new prose."
    : assisting
    ? "Work on only this part of the manuscript: " + section + ". Requested operation: " + action + ".\\nMANUSCRIPT SECTION:\\n<section>\\n" + content + "\\n</section>\\nBOOK CONTEXT: " + title + " | " + genre + "\\nAUTHOR PLAN:\\n" + planText + "\\nFULLER CONTEXT (for continuity only):\\n" + soFar.slice(-8000) + "\\nReturn a polished replacement for this section only. Keep the author's intent, voice, point of view and tense. Repair awkward phrasing, repetition, weak transitions and logic gaps where possible. Do not invent new plot facts. No commentary, headings or quotation marks."
    : teaching
    ? "The author wants to learn: " + question + "\\nStory title: " + title + "\\nGenre: " + genre + "\\n" +
      (soFar.trim() ? "Their draft (for feedback only):\\n<story>\\n" + soFar.slice(-6000) + "\\n</story>\\n" : "No draft was shared. Teach the requested skill from the beginning.\\n") +
      "Teach the skill. Do not continue or replace the story. Follow the WHAT WORKS, WHAT TO IMPROVE, WHY IT MATTERS, EXAMPLE and YOUR TURN structure. Keep it practical and supportive."
    : "Story title: " + title + "\\nGenre: " + genre + "\\n" + (desc ? "What it is about: " + desc + "\\n" : "") + (planText ? "AUTHOR STORY PLAN (follow this closely; preserve the author choices):\\n" + planText + "\\n" : "") + "\\n" +
      (soFar.trim()
        ? "Here is the story so far:\\n<story>\\n" + soFar + "\\n</story>\\n\\nContinue the story from exactly where it stops. If it stops mid-sentence, finish that sentence first. Write about " + words + " words."
        : "The author has not started yet. Write the opening of this story, about " + words + " words.") +
      "\\nWrite a complete, well-shaped scene rather than padding the word count. Give the scene a clear immediate goal, meaningful action, natural dialogue where appropriate, emotional subtext and a satisfying beat or transition. Use varied paragraph lengths and let important moments breathe. Every paragraph must move the scene forward or deepen character. Match the author's voice, tense, point of view, pacing and vocabulary. Stay close to the requested length; quality and coherence matter more than hitting an exact count. Output only the new story text — no title, headings, notes or quotation marks around it.";
  const maxTokens = teaching ? 1400 : assisting ? Math.ceil(words * 2.2) + 250 : Math.ceil(words * 2.2) + 200;
  const systemPrompt = teaching ? TEACHER_SYSTEM : assisting ? "You are a supportive story editor. Return only the requested section text, preserving the writer intent and voice." : SYSTEM;
  const errors: string[] = [];
  for (const p of list) {
    try {
      const text = clean(await p.run(prompt, maxTokens, systemPrompt));
      if (!text) throw new Error(`${p.id}: empty reply`);
      const outputWords = text.split(/\s+/).filter(Boolean).length;
      const minimumWords = teaching
        ? 10
        : continuing || !assisting
          ? Math.max(40, Math.floor(words * 0.5))
          : content.trim()
            ? Math.max(1, Math.floor(content.split(/\s+/).filter(Boolean).length * 0.5))
            : 20;
      if (outputWords < minimumWords) {
        throw new Error(`${p.id}: response too short (${outputWords} words; minimum ${minimumWords}).`);
      }
      console.log("story-ai ok via", p.id);
      return json({ text, story_context: context, credits: memberUse ? null : bal, plusMember: memberUse, plusRemaining: memberUse ? bal : null, provider: p.id });
    } catch (e) {
      const msg = (e as Error).message;
      errors.push(msg);
      console.error("story-ai provider failed:", msg);
    }
  }

  console.error("story-ai all providers failed:", errors.join(" | "));
  const { data: back } = memberUse
    ? await admin.rpc("sv_refund_plus_credit", { p_user: user.id })
    : await admin.rpc("sv_refund_credit", { p_user: user.id });
  return json({ error: "AI writing failed, so your credit was given back. Try again in a minute.", credits: memberUse ? null : back, plusMember: memberUse, plusRemaining: memberUse ? Math.max(0, 100 - Number(back ?? 0)) : null }, 502);
});

