import { createClient } from "npm:@supabase/supabase-js@2";

// StoryVerse story bot: writes one new AI story and publishes it to the library.
// Runs once a day from a database schedule. It refuses to post more than one story
// every 20 hours, so calling it more often does nothing.
// Uses the same free-first AI keys as story-ai (GROQ_API_KEY, OPENROUTER_API_KEY,
// MISTRAL_API_KEY, then GEMINI_API_KEY last).

const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
  auth: { persistSession: false },
});
function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

const GENRES = ["Fantasy", "Mystery", "Science fiction", "Adventure", "Horror", "Romance"];
const SYSTEM = "You are a talented fiction writer creating original short stories for StoryVerse, a reading community. You write vivid, well-paced, complete stories with a real ending.";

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
    max_tokens: reasoning ? 6000 : 4500,
    temperature: 1,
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
        generationConfig: { maxOutputTokens: 4500, temperature: 1 },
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
      if (text.length > 1500) return { text, provider: id };
      errors.push(`${id}: too short`);
    } catch (e) { errors.push((e as Error).message); }
  }
  throw new Error("All AI services failed: " + errors.join(" | "));
}

function parse(text: string) {
  const title = (text.match(/^\s*TITLE:\s*(.+)$/im)?.[1] || "").replace(/^["'*\s]+|["'*\s]+$/g, "").slice(0, 120);
  const blurb = (text.match(/^\s*BLURB:\s*(.+)$/im)?.[1] || "").replace(/^["'*\s]+|["'*\s]+$/g, "").slice(0, 300);
  const split = text.split(/^\s*-{3,}\s*$/m);
  const body = (split.length > 1 ? split.slice(1).join("\n") : "").trim();
  const names = (text.match(/^\s*NAMES:\s*(.+)$/im)?.[1] || "").split(",").map((n) => n.replace(/[*"]/g, "").trim()).filter((n) => n && n.length < 40).slice(0, 25);
  return { title, blurb, body, names };
}

Deno.serve(async () => {
  try {
    // One story every 20 hours at most.
    const since = new Date(Date.now() - 20 * 3600 * 1000).toISOString();
    const { data: recent } = await admin.from("stories").select("id").eq("ai_generated", true).gte("created_at", since).limit(1);
    if (recent?.length) return json({ skipped: "A bot story was already posted in the last 20 hours." });

    // The bot's stories belong to the first StoryVerse admin.
    const { data: owner } = await admin.from("admins").select("user_id").order("added_at").limit(1).maybeSingle();
    if (!owner?.user_id) return json({ error: "No admin account to post the story under." }, 500);

    const { data: past } = await admin.from("stories").select("title,character_names").eq("ai_generated", true).order("created_at", { ascending: false }).limit(200);
    const usedTitles = (past || []).slice(0, 30).map((r) => r.title).filter(Boolean);
    // Every story gets its own cast: never reuse a name from an earlier bot story.
    const usedNames = [...new Set((past || []).flatMap((r) => r.character_names || []))].slice(0, 400);
    const genre = GENRES[Math.floor(Date.now() / 86400000) % GENRES.length];

    const prompt = `Write a brand-new, original ${genre.toLowerCase()} short story of about 1,500 words.
It must be suitable for readers aged 13 and up: no sexual content, no graphic gore, no slurs.
Give it memorable characters, a clear setting, rising tension and a satisfying ending.
Do not copy or retell any existing book, film, show or game, and use no real people.
${usedTitles.length ? "Do not reuse any of these titles or their plots: " + usedTitles.join("; ") + "\n" : ""}Give every character a fresh, fitting name. Avoid overused names such as Elara, Kael, Lyra, Aria, Seraphina, Elias, Finn, Luna, Zara, Mira, Jax and Sarah Chen.
${usedNames.length ? "These names are already taken by earlier StoryVerse stories, so do not use any of them (first or last names): " + usedNames.join(", ") + "\n" : ""}
Reply in exactly this format and nothing else:
TITLE: <the story's title>
BLURB: <one enticing sentence for the library listing>
NAMES: <every named character and named place, comma-separated>
---
<the full story, in plain paragraphs separated by blank lines, no headings>`;

    const { text, provider } = await write(prompt);
    const { title, blurb, body, names } = parse(text);
    const clash = names.find((n) => usedNames.some((u) => u.toLowerCase().split(/\s+/).some((w) => w.length > 2 && n.toLowerCase().split(/\s+/).includes(w))));
    if (clash) console.warn("story-bot: reused a name:", clash);
    if (!title || body.length < 1500) throw new Error(`Story came back in the wrong shape (via ${provider}).`);

    const { data: row, error } = await admin.from("stories").insert({
      user_id: owner.user_id,
      author: "StoryVerse AI",
      title,
      genre,
      description: blurb || null,
      body,
      published: true,
      ai_generated: true,
      character_names: names,
    }).select("id,title").single();
    if (error) throw error;
    console.log("story-bot posted", row.id, "via", provider);
    return json({ posted: row, provider });
  } catch (e) {
    console.error("story-bot failed:", (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
