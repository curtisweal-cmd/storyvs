import { createClient } from "npm:@supabase/supabase-js@2";
import { withRules } from "../_shared/writing-rules.ts";
import { buildPromptContext, mergeStoryPlan, normalizeStoryContext, randomizeMissingContext } from "../_shared/story-context.ts";

// StoryVerse series bot: adds the next chapter to every active series in story_series,
// appending it to the same story so readers get one continuous book.
// Runs once a day from a database schedule; each series gets at most one chapter every 20 hours.
// Uses the same free-first AI keys as story-bot (GROQ, OPENROUTER, MISTRAL, then GEMINI last).

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

// Hard release lock: keep autonomous manuscript writing disabled until all safeguards are proven.
const AUTONOMOUS_WRITES_RELEASED = false;

const SYSTEM = withRules("You are StoryVerse's dedicated series author: a bestselling writer of fantasy level-up (LitRPG / progression fantasy) audio serials, the kind listeners binge chapter after chapter. You write gripping, emotional, funny chapters with vivid action, sharp dialogue and a cliffhanger at the end. You keep characters, names, levels, skills, powers and past events perfectly consistent.");

async function fetchWithTimeout(url: string, init: RequestInit, ms = 90000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try { return await fetch(url, { ...init, signal: c.signal }); } finally { clearTimeout(t); }
}

async function openAiStyle(id: string, url: string, key: string, model: string, prompt: string) {
  const reasoning = /gpt-oss/i.test(model);
  const body: Record<string, unknown> = {
    model,
    messages: [{ role: "system", content: SYSTEM }, { role: "user", content: prompt }],
    max_tokens: reasoning ? 6500 : 5000,
    temperature: 0.95,
  };
  if (reasoning) body.reasoning_effort = "low";
  const headers: Record<string, string> = { "content-type": "application/json", authorization: `Bearer ${key}` };
  if (id === "openrouter") { headers["HTTP-Referer"] = "https://curtisweal-cmd.github.io/storyvs"; headers["X-Title"] = "StoryVerse"; }
  const r = await fetchWithTimeout(url, { method: "POST", headers, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${id} ${r.status}: ${data?.error?.message || "error"}`);
  return String(data?.choices?.[0]?.message?.content || "");
}

async function gemini(key: string, prompt: string) {
  const model = env("AI_MODEL") || "gemini-3.8-flash";
  const r = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: 5000, temperature: 0.95 },
      }),
    },
  );
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`gemini ${r.status}: ${data?.error?.message || "error"}`);
  return (data?.candidates?.[0]?.content?.parts || []).map((p: { text?: string }) => p.text || "").join("");
}

async function write(prompt: string) {
  const tries: [string, () => Promise<string>][] = [];
  const groq = env("GROQ_API_KEY"), or = env("OPENROUTER_API_KEY"), mis = env("MISTRAL_API_KEY"), gem = env("GEMINI_API_KEY");
  if (groq) tries.push(["groq", () => openAiStyle("groq", "https://api.groq.com/openai/v1/chat/completions", groq, env("GROQ_MODEL") || "openai/gpt-oss-120b", prompt)]);
  if (or) tries.push(["openrouter", () => openAiStyle("openrouter", "https://openrouter.ai/api/v1/chat/completions", or, env("OPENROUTER_MODEL") || "openrouter/free", prompt)]);
  if (mis) tries.push(["mistral", () => openAiStyle("mistral", "https://api.mistral.ai/v1/chat/completions", mis, env("MISTRAL_MODEL") || "mistral-small-latest", prompt)]);
  if (gem) tries.push(["gemini", () => gemini(gem, prompt)]);
  const errors: string[] = [];
  for (const [id, run] of tries) {
    try {
      const text = (await run()).replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
      const p = parse(text);
      if (p.chapter.length > 1500 && p.summary.length > 100) return { ...p, provider: id };
      errors.push(`${id}: wrong shape or too short`);
    } catch (e) { errors.push((e as Error).message); }
  }
  throw new Error("All AI services failed: " + errors.join(" | "));
}

function parse(text: string) {
  const parts = text.split(/^\s*={3,}\s*$/m);
  const chapter = (parts[0] || "").replace(/^\s*CHAPTER:\s*/i, "").trim();
  const summary = (parts.slice(1).join("\n") || "").replace(/^\s*SUMMARY:\s*/i, "").trim().slice(0, 6000);
  return { chapter, summary };
}

// Each series has its own style and core. Anything not listed uses DEFAULT.
const LEVELUP = "Style: a fantasy level-up serial (system / progression fantasy), like the most popular binge-worthy audio fantasy serials. No dice rolls. Use game-like system messages on their own line in square brackets, for example [Level Up! Curtis has reached Level 25], [New Skill Unlocked: Lightning Rod II] or [Quest Accepted: The Drake Lair], and track levels, classes, skills, stats, quests and loot. The hero is an underdog everyone underestimates who keeps getting stronger. Mix epic fights, rivals, villains, secrets, humour and romance. Lots of spoken dialogue in double quotes. VOICE TAGS (required): every paragraph that contains dialogue must START with the speaker's short name in curly braces, like {Demi} \"Morning,\" she said. One speaker per paragraph; use {Crowd} for a crowd. Never tag narration-only paragraphs or [system] lines. Make it realistic and believable inside its world: real motives and feelings, power-ups earned through effort or cost, consistent rules, smart villains, no convenient coincidences, small grounded everyday details. End on a strong cliffhanger.";
const DND = "Style: a D&D-style fantasy level-up serial (LitRPG / progression fantasy), like the most popular audio fantasy serials. It should feel like a great Dungeons & Dragons campaign: classes and abilities, a growing adventuring party, taverns, quests, dungeons, monsters, treasure and XP, with dramatic dice-roll moments shown like [Roll: d20 = 18 + 4 = 22, Success!]. Use game-like system messages on their own line in square brackets, for example [Level Up! Demi has reached Level 45] or [New Skill Unlocked: Elevate II], and track levels, skills, ranks, quests and loot. Mix epic fights, rival powers, villains, secrets and romance with humour. Lots of spoken dialogue in double quotes, with each speaker clearly named so the chapter can be read aloud in different voices. End on a strong cliffhanger.";
const SERIES: Record<number, { style: string; core: string }> = {
  5: { style: LEVELUP, core: "Curtis and Demi are always the two main characters and are deeply in love. Curtis loves Demi for who she is; his secret Elevate power can lift her level and grows stronger as their love grows; she is the only one he can fully elevate. Let them both keep levelling up over time." },
  6: { style: LEVELUP, core: "Curtis (the Roofer class, secretly far stronger than anyone knows, with roofing-based skills and his hammer Old Faithful) and Demi (the kind, fierce, perfect baker with the hidden Hearthkeeper class) are always the two main characters and are deeply in love. Their bond makes them both stronger. Keep the roofing flavour in his skills and fights. Let them both keep levelling up over time." },
};
const DEFAULT = { style: LEVELUP, core: "Keep the main characters at the centre of the story and let them keep levelling up over time." };

async function nextChapter(s: { story_id: number; summary: string; chapters: number }) {
  const { data: story, error } = await admin.from("stories")
    .select("id,user_id,title,genre,description,body,story_plan")
    .eq("id", s.story_id).single();
  if (error || !story) throw new Error("Story not found");
  const { data: latestVersion, error: versionError } = await admin.from("story_versions")
    .select("title,body,created_at,story_plan")
    .eq("story_id", s.story_id).eq("user_id", story.user_id)
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .limit(1).maybeSingle();
  if (versionError) throw new Error("Could not read the latest series snapshot: " + versionError.message);
  const manuscript = String(latestVersion?.body || story.body || "");
  const n = s.chapters + 1;
  const savedPlan = (latestVersion?.story_plan || story.story_plan || {}) as Record<string, unknown>;
  const context = randomizeMissingContext(normalizeStoryContext({
    ...savedPlan,
    title: String(story.title || ""),
    genre: String(story.genre || "Fantasy"),
    description: String(story.description || savedPlan.description || ""),
    characters: savedPlan.characters || savedPlan.cast || savedPlan.characterList,
    chapterIdeas: savedPlan.chapterIdeas || savedPlan.chapterOutline || savedPlan.chapters,
    plotPoints: savedPlan.plotPoints || savedPlan.points || savedPlan.continuity,
    bookLength: savedPlan.bookLength ?? savedPlan.length,
    chapterHeading: savedPlan.chapterHeading ?? savedPlan.chapterTitle,
  }));
  const storyContextText = buildPromptContext(context);
  const cfg = SERIES[s.story_id] || DEFAULT;
  const lastPart = manuscript.slice(-6000);
  const prompt = `${storyContextText}\n\nYou are writing Chapter ${n} of the ongoing ${String(story.genre || "fantasy").toLowerCase()} story "${story.title}".

Story so far (summary of every chapter):
${s.summary}

The end of the most recent chapter:
<previous>
${lastPart}
</previous>

Write Chapter ${n}, about 2,000 words. Continue directly from where the story left off.
${cfg.style}
Keep every name, power, place and past event consistent. Introduce a new problem, danger or mystery, raise the stakes, and give the chapter a satisfying beat while leaving a hook for the next one.
The core of this story: ${cfg.core}
Suitable for readers aged 13 and up: no sexual content, no graphic gore, no slurs. Do not copy any existing book, film, show or game.

Reply in exactly this format and nothing else:
CHAPTER:
<the chapter in plain paragraphs separated by blank lines, no heading>
===
SUMMARY:
<an updated summary of the WHOLE story so far including this chapter, under 400 words, listing key characters, levels, powers and open threads>`;

  const { chapter, summary, provider } = await write(prompt);
  const wordCount = chapter.trim().split(/\s+/).filter(Boolean).length;
  if (!chapter.trim()) throw new Error("Series writer returned an empty chapter.");
  if (wordCount < 1800) throw new Error(`Series chapter too short: ${wordCount} words; minimum 1800.`);
  const heading = String(context.chapterHeading || "Chapter 1").replace(/\d+/, String(n));
  const body = `${manuscript.trimEnd()}\n\n${heading} — Chapter ${n}\n\n${chapter}`;
  const now = new Date().toISOString();
  const { error: e1 } = await admin.rpc("append_story_with_versions", {
    p_story_id: s.story_id,
    p_title: story.title,
    p_genre: story.genre || "Fantasy",
    p_description: story.description || context.description,
    p_user_id: story.user_id,
    p_story_plan: mergeStoryPlan(savedPlan, context as unknown as Record<string, unknown>),
    p_versions: [{ title: `${story.title} · ${heading}`, body }],
  });
  if (e1) throw new Error("Atomic series save failed: " + e1.message);
  const { error: e2 } = await admin.from("story_series").update({ summary, chapters: n, last_run: now }).eq("story_id", s.story_id);
  if (e2) throw e2;
  return { story_id: s.story_id, chapter: n, provider };
}

Deno.serve(async (req) => {
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const expected = env("BOT_SCHEDULE_TOKEN");
    if (!expected) return json({ error: "BOT_SCHEDULE_TOKEN is not configured." }, 503);
    if (token !== expected) return json({ error: "Not authorised." }, 401);
    if (!AUTONOMOUS_WRITES_RELEASED || env("BOT_AUTONOMOUS_WRITES_ENABLED") !== "true") {
      return json({ error: "Autonomous manuscript writing is disabled until StoryVerse safeguards are verified.", code: "AUTONOMOUS_WRITES_DISABLED" }, 423);
    }
    const since = new Date(Date.now() - 20 * 3600 * 1000).toISOString();
    const { data: list, error } = await admin.from("story_series").select("story_id,summary,chapters,last_run").eq("active", true);
    if (error) throw error;
    const due = (list || []).filter((s: { last_run: string | null }) => !s.last_run || s.last_run < since);
    const results = [];
    for (const s of due) {
      try { results.push(await nextChapter(s)); }
      catch (e) { console.error("story-series failed for", s.story_id, (e as Error).message); results.push({ story_id: s.story_id, error: (e as Error).message }); }
    }
    return json({ ran: results.length, results });
  } catch (e) {
    console.error("story-series failed:", (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
