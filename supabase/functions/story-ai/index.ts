import { createClient } from "npm:@supabase/supabase-js@2";

// StoryVerse "Take over writing" — runs on Google Gemini.
// Needs a Supabase secret named GEMINI_API_KEY (free key from aistudio.google.com).
// Optional secret AI_MODEL to pick a different Gemini model.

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
const MODEL = env("AI_MODEL") || "gemini-3.8-flash";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: u } = await admin.auth.getUser(token);
  const user = u?.user;
  if (!user) return json({ error: "Log in to use AI writing." }, 401);

  const key = env("GEMINI_API_KEY");
  if (!key) return json({ error: "AI writing isn't switched on yet. Check back soon." }, 503);

  let b: Record<string, unknown>;
  try { b = await req.json(); } catch { return json({ error: "Bad request." }, 400); }
  const words = [150, 350, 700].includes(Number(b.words)) ? Number(b.words) : 350;
  const title = String(b.title || "Untitled").slice(0, 200);
  const genre = String(b.genre || "Other").slice(0, 60);
  const desc = String(b.description || "").slice(0, 1500);
  const story = String(b.story || "");
  const soFar = story.length > 12000 ? "…" + story.slice(-12000) : story;

  let memberUse = false;
  let bal: number | null = null;
  const { data: plus, error: plusErr } = await admin.rpc("sv_spend_plus_credit", { p_user: user.id });
  if (plusErr) return json({ error: "Could not check your membership allowance. Try again." }, 500);
  if (plus?.member) {
    memberUse = true;
    if (!plus.allowed) return json({ error: "You've used your 100 Plus AI generations for this billing month. Your allowance resets with your next renewal.", credits: null, plusMember: true, plusRemaining: 0 }, 402);
    bal = Number(plus.remaining);
  } else {
    const { data, error } = await admin.rpc("sv_spend_credit", { p_user: user.id });
    if (error) return json({ error: "Could not check your credits. Try again." }, 500);
    bal = data;
    if (bal === null) return json({ error: "You're out of credits. Grab a pack in Profile to keep going.", credits: 0 }, 402);
  }

  const prompt = `Story title: ${title}\nGenre: ${genre}\n${desc ? "What it is about: " + desc + "\n" : ""}\n` +
    (soFar.trim()
      ? `Here is the story so far:\n<story>\n${soFar}\n</story>\n\nContinue the story from exactly where it stops. If it stops mid-sentence, finish that sentence first. Write about ${words} words.`
      : `The author hasn't started yet. Write the opening of this story, about ${words} words.`) +
    `\nMatch the author's voice, tense, point of view, pacing and vocabulary so it reads like they wrote it. Output only the new story text — no title, headings, notes or quotation marks around it.`;

  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(MODEL)}:generateContent`,
      {
        method: "POST",
        headers: { "content-type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({
          systemInstruction: {
            parts: [{ text: "You are a skilled co-writer helping an author keep their story going while they take a break. You write only story prose." }],
          },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: Math.ceil(words * 2.2) + 200, temperature: 0.9 },
        }),
      },
    );
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || "AI error " + r.status);
    const parts = data?.candidates?.[0]?.content?.parts || [];
    const text = parts.map((p: { text?: string }) => p.text || "").join("").trim();
    if (!text) throw new Error("The AI sent back nothing (" + (data?.candidates?.[0]?.finishReason || data?.promptFeedback?.blockReason || "empty") + ").");
    return json({ text, credits: memberUse ? null : bal, plusMember: memberUse, plusRemaining: memberUse ? bal : null });
  } catch (e) {
    console.error("story-ai failed:", (e as Error).message);
    const { data: back } = memberUse
      ? await admin.rpc("sv_refund_plus_credit", { p_user: user.id })
      : await admin.rpc("sv_refund_credit", { p_user: user.id });
    return json({ error: "AI writing failed, so your credit was given back. Try again in a minute.", credits: memberUse ? null : back, plusMember: memberUse, plusRemaining: memberUse ? Math.max(0, 100 - Number(back ?? 0)) : null }, 502);
  }
});
