// StoryVerse reviewer bot.
//
// Reviews a plan or a single chapter and returns STRUCTURED findings, so the
// writer can act on them rather than parse prose. Continuity is checked against
// the material supplied by the caller, not against its own memory.
//
// Called only by story-bot, with BOT_SCHEDULE_TOKEN. Not a browser endpoint.

import { env, json, generate } from "../_shared/ai.ts";

const REVIEW_SYSTEM =
  "You are a rigorous developmental editor and continuity checker. You return only valid JSON, "
  + "with no markdown fences and no commentary. You are honest: when the work is weak you say so "
  + "specifically and constructively, and you never invent praise. You judge the work in front of you, "
  + "and you flag continuity problems only when the supplied context shows them.";

function parseJson(text: string): Record<string, unknown> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("Reviewer did not return JSON.");
  return JSON.parse(candidate.slice(start, end + 1));
}

Deno.serve(async (req) => {
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const expected = env("BOT_SCHEDULE_TOKEN");
    if (!expected) return json({ error: "BOT_SCHEDULE_TOKEN is not configured." }, 503);
    if (token !== expected) return json({ error: "Not authorised." }, 401);

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }

    const kind = body.kind === "chapter" ? "chapter" : "plan";

    const prompt = kind === "plan"
      ? `Review this novel plan before any prose is written.

PLAN (JSON):
${JSON.stringify(body.plan, null, 2)}

Judge it on: whether the premise has a real dramatic question; whether the three chapters each escalate; `
        + `whether the protagonist has agency and a cost; whether the cast are distinct; whether the world rules are consistent; `
        + `and whether anything is generic filler.

Return ONLY this JSON:
{
  "score": <integer 0-100, where 70 or above means this is strong enough to write from>,
  "verdict": "approve" | "revise",
  "strengths": ["<specific>", "<specific>"],
  "problems": [{"issue": "<what is wrong>", "why": "<why it matters to the reader>", "fix": "<the change to make>"}],
  "continuity_risks": ["<facts likely to drift across chapters>"],
  "chapter_notes": [{"number": 1, "note": "<what this chapter must not get wrong>"}]
}`
      : `Review this chapter of a novel in progress.

CHAPTER ${body.number} OF 3
WHAT THE CHAPTER MUST ACHIEVE: ${body.goal}
CONTINUITY FACTS THAT MUST HOLD: ${body.continuity}
${body.prior ? "THE PREVIOUS CHAPTER TEXT (for continuity only):\n" + String(body.prior).slice(0, 6000) + "\n" : "This is the opening chapter.\n"}
CHAPTER TEXT TO REVIEW:
<chapter>
${String(body.text || "").slice(0, 24000)}
</chapter>

Judge it on: prose quality and sentence variety; whether the chapter achieves its stated goal; whether dialogue carries subtext and distinct voices; `
        + `pacing; whether the ending earns the next chapter; continuity of names, facts, chronology and tone against the previous chapter; `
        + `and whether it reads as generic AI filler.

Return ONLY this JSON:
{
  "score": <integer 0-100, where 70 or above means this is strong enough to keep>,
  "verdict": "approve" | "revise",
  "strengths": ["<specific>"],
  "problems": [{"issue": "<what is wrong>", "why": "<why it matters>", "fix": "<the change to make>"}],
  "continuity_issues": ["<a fact that contradicts earlier material, or an empty list>"],
  "outline_accuracy": "on track" | "drifting"
}`;

    const result = await generate(
      { system: REVIEW_SYSTEM, prompt, maxTokens: 2500, temperature: 0.4 },
      `story-review:${kind}`,
      120,
    );

    const parsed = parseJson(result.text);
    const score = Math.max(0, Math.min(100, Number(parsed.score || 0)));

    return json({
      findings: parsed,
      score,
      verdict: parsed.verdict === "approve" ? "approve" : "revise",
      provider: result.provider,
    });
  } catch (e) {
    console.error("story-review failed:", (e as Error).message);
    return json({ error: (e as Error).message }, 500);
  }
});
