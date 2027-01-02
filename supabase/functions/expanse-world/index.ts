import { admin, env, generate } from "../_shared/ai.ts";
import { WRITERS } from "../_shared/writers.ts";
import { ask, type Claim, read, ready, SYSTEM, type Words } from "../_shared/expanse-tale.ts";

// The AI that runs the Ninefold Expanse: world events and what the townspeople say about them. A player's app knocks when the
// world has gone quiet; the database decides whether it is time (expanse_event_claim), so knocking often makes nothing happen.
// Nothing from the player is read or sent. Only the free Groq bots are asked, so an event costs nothing. There is no timer.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });
const NOT_GROQ = WRITERS.filter((w) => w.service !== "groq").map((w) => w.id);

async function words(c: Claim): Promise<{ words: Words; ai: boolean }> {
  // Off switch: set EXPANSE_AI to "no" and the ready-made events carry on.
  if (env("EXPANSE_AI")?.toLowerCase() !== "no") for (let n = 0; n < 2; n++) {
    try {
      const r = await generate({ system: SYSTEM, prompt: ask(c), maxTokens: 700, temperature: 0.9, paid: "never", avoid: NOT_GROQ, budgetMs: 45000, attemptMs: 30000 }, "expanse-world", 20);
      return { words: read(r.text), ai: true };
    } catch (e) { console.warn("expanse-world: no words,", (e as Error).message); }
  }
  return { words: ready(c), ai: false };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Not here." }, 405);
  try {
    const { data: { user } } = await admin.auth.getUser((req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, ""));
    if (!user) return json({ error: "Log in first." }, 401);
    const { data: claim, error } = await admin.rpc("expanse_event_claim");
    if (error) throw new Error(error.message);
    if (!claim) return json({ made: false });
    const w = await words(claim as Claim);
    const { data: opened, error: shut } = await admin.rpc("expanse_event_open", { p_id: claim.id, p_words: w.words, p_ai: w.ai });
    if (shut) throw new Error(shut.message);
    return json({ made: !!opened });
  } catch (e) {
    console.error("expanse-world failed:", (e as Error).message);
    return json({ error: "The world is quiet just now." }, 500);
  }
});
