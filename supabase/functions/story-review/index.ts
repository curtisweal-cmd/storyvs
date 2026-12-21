// StoryVerse reviewer. Three distinct passes, one endpoint.
//
//   kind = "plan"             Gemini reviews the plan before prose exists.
//   kind = "chapter"          Gemini developmental review of one chapter.
//   kind = "continuity"       The other genre's bot checks continuity, dialogue,
//                             pacing and quality across the batch.
//   kind = "creative-director" Gemini checks plot holes, repetition, character
//                             development and consistency, and returns approved
//                             improvements for the writer to apply.
//
// Why four passes and not one: each has a different brief and a different input,
// and collapsing them would let a single opinion stand in for the whole review
// stage. The creative director sees the batch as a whole, which no per-chapter
// pass can, and the continuity pass is the only one written from a reader's
// position rather than an editor's.
//
// Every pass returns STRUCTURED findings. A pass that cannot produce a verdict
// returns an error rather than an approval, and the caller treats that as
// "not reviewed", never as "reviewed and fine".
//
// Called only by story-bot, with BOT_SCHEDULE_TOKEN. Not a browser endpoint.

import { env, json, generate, ProviderUnavailable } from "../_shared/ai.ts";

type Kind = "plan" | "chapter" | "continuity" | "creative-director";

// The review passes that MUST run on Gemini. If Gemini is unavailable these
// fail loudly instead of quietly running on a free model, so the approval the
// pipeline records is the approval it claims to be.
const GEMINI_KINDS: Kind[] = ["plan", "chapter", "creative-director"];

const REVIEW_SYSTEM =
  "You are a rigorous developmental editor and continuity checker. You return only valid JSON, "
  + "with no markdown fences and no commentary. You are honest: when the work is weak you say so "
  + "specifically and constructively, and you never invent praise. You judge the work in front of you, "
  + "and you flag continuity problems only when the supplied context shows them.";

const READER_SYSTEM =
  "You are a demanding reader of the genre you are given, and you have read the whole batch. You return "
  + "only valid JSON, with no markdown fences and no commentary. You care about whether a person would "
  + "keep reading: whether the voices are distinct, whether the pacing drags, whether the dialogue does "
  + "work. You are specific. You never invent praise, and you never pad a list to look thorough.";

const DIRECTOR_SYSTEM =
  "You are a creative director reviewing a completed batch before it goes to readers. You return only "
  + "valid JSON, with no markdown fences and no commentary. You look for the failures that survive "
  + "line-level editing: plot holes, repetition across chapters, characters who do not change, and "
  + "inconsistencies of fact or tone. Every improvement you propose must be a concrete, applicable edit. "
  + "You do not propose rewrites of the whole work, and you do not invent problems to seem useful.";

function parseJson(text: string): Record<string, unknown> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("Reviewer did not return JSON.");
  return JSON.parse(candidate.slice(start, end + 1));
}

function planPrompt(body: Record<string, unknown>): string {
  return `Review this novel plan before any prose is written.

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
}`;
}

function chapterPrompt(body: Record<string, unknown>): string {
  return `Review this chapter of a novel in progress.

CHAPTER ${body.number} OF 3
WHAT THE CHAPTER MUST ACHIEVE: ${body.goal}
CONTINUITY FACTS THAT MUST HOLD: ${body.continuity}
WORD COUNT AS SUBMITTED: ${body.word_count ?? "unknown"} (target 1500-1800 words)
${body.prior ? "THE PREVIOUS CHAPTER TEXT (for continuity only):\n" + String(body.prior).slice(0, 6000) + "\n" : "This is the opening chapter.\n"}
CHAPTER TEXT TO REVIEW:
<chapter>
${String(body.text || "").slice(0, 24000)}
</chapter>

Judge it on: prose quality and sentence variety; whether the chapter achieves its stated goal; whether dialogue carries subtext and distinct voices; `
    + `pacing; whether the ending earns the next chapter; continuity of names, facts, chronology and tone against the previous chapter; `
    + `whether the length is adequate for the material; and whether it reads as generic AI filler.

If the word count is below 1500 the chapter is not ready unless the material is genuinely complete at that `
    + `length, and you should say which. Return ONLY this JSON:
{
  "score": <integer 0-100, where 70 or above means this is strong enough to keep>,
  "verdict": "approve" | "revise",
  "strengths": ["<specific>"],
  "problems": [{"issue": "<what is wrong>", "why": "<why it matters>", "fix": "<the change to make>"}],
  "continuity_issues": ["<a fact that contradicts earlier material, or an empty list>"],
  "length_adequate": true | false,
  "outline_accuracy": "on track" | "drifting"
}`;
}

function continuityPrompt(body: Record<string, unknown>): string {
  return `Read this batch of three chapters as a reader of ${body.genre || "this genre"}, then assess it.

NOVEL: ${body.title}
CAST: ${JSON.stringify(body.cast || [])}
CONTINUITY FACTS THAT MUST HOLD: ${body.continuity}

THE THREE CHAPTERS:
${String(body.batch_text || "").slice(0, 60000)}

Assess, specifically:
- CONTINUITY: names, ages, places, objects, chronology, injuries, time of day, who knows what and when.
- DIALOGUE: do the characters sound like different people? does it carry subtext or only information?
- PACING: where does attention drop? is any scene doing work twice?
- QUALITY: the weakest passage in the batch, quoted, and why it is weak.

Return ONLY this JSON:
{
  "score": <integer 0-100>,
  "verdict": "approve" | "revise",
  "continuity_issues": [{"where": "<chapter and moment>", "problem": "<what contradicts what>", "fix": "<the smallest edit that resolves it>"}],
  "dialogue_issues": [{"where": "<chapter and moment>", "problem": "<what is wrong>", "fix": "<the change to make>"}],
  "pacing_issues": [{"where": "<chapter and moment>", "problem": "<what drags or rushes>", "fix": "<the change to make>"}],
  "weakest_passage": {"chapter": <number>, "quote": "<under 40 words>", "why": "<why it is weak>"},
  "blocking": ["<issue serious enough that the batch must not publish as-is>"]
}`;
}

function directorPrompt(body: Record<string, unknown>): string {
  return `Review this completed batch as creative director before it goes to readers.

NOVEL: ${body.title}
GENRE: ${body.genre}
STATED PLAN: ${JSON.stringify(body.plan || {})}
CAST AND THEIR ARCS: ${JSON.stringify(body.cast || [])}

THE BATCH:
${String(body.batch_text || "").slice(0, 60000)}

Look for the failures that survive line editing:
- PLOT HOLES: events that do not follow, setups with no payoff, payoffs with no setup, characters acting on knowledge they never gained.
- REPETITION: images, sentence shapes, emotional beats, or scene structures that recur across the three chapters.
- CHARACTER DEVELOPMENT: who changes, who does not, and whether the change is earned.
- CONSISTENCY: fact, tone, tense, point of view, and world rules against the stated plan.

Return ONLY this JSON:
{
  "score": <integer 0-100>,
  "verdict": "approve" | "revise",
  "plot_holes": [{"where": "<chapter and moment>", "problem": "<what does not hold>", "fix": "<the change to make>"}],
  "repetition": [{"what_repeats": "<image, beat or phrasing>", "where": "<chapters>", "fix": "<the change to make>"}],
  "character_development": [{"character": "<name>", "problem": "<what is missing or unearned>", "fix": "<the change to make>"}],
  "consistency_issues": [{"where": "<chapter and moment>", "problem": "<what is inconsistent>", "fix": "<the change to make>"}],
  "approved_improvements": [
    {"chapter": <number>, "target": "<the passage or element to change>", "change": "<the specific improvement>", "priority": "high" | "medium"}
  ],
  "blocking": ["<issue serious enough that the batch must not publish as-is>"]
}`;
}

Deno.serve(async (req) => {
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const expected = env("BOT_SCHEDULE_TOKEN");
    if (!expected) return json({ error: "BOT_SCHEDULE_TOKEN is not configured." }, 503);
    if (token !== expected) return json({ error: "Not authorised." }, 401);

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }

    const raw = String(body.kind || "");
    const kind: Kind =
      raw === "chapter" || raw === "continuity" || raw === "creative-director" ? raw : "plan";

    const prompt =
      kind === "plan" ? planPrompt(body)
      : kind === "chapter" ? chapterPrompt(body)
      : kind === "continuity" ? continuityPrompt(body)
      : directorPrompt(body);

    const system =
      kind === "continuity" ? READER_SYSTEM
      : kind === "creative-director" ? DIRECTOR_SYSTEM
      : REVIEW_SYSTEM;

    const isGemini = GEMINI_KINDS.includes(kind);

    const result = await generate(
      {
        system,
        prompt,
        maxTokens: kind === "plan" || kind === "chapter" ? 2500 : 3500,
        temperature: 0.4,
        // Gemini passes are pinned: a review recorded as Gemini's must have run
        // on Gemini, so these never fall back to a free provider.
        requireProvider: isGemini ? "gemini" : undefined,
      },
      `story-review:${kind}`,
      120,
    );

    const parsed = parseJson(result.text);
    const score = Math.max(0, Math.min(100, Number(parsed.score || 0)));

    return json({
      kind,
      findings: parsed,
      score,
      verdict: parsed.verdict === "approve" ? "approve" : "revise",
      blocking: Array.isArray(parsed.blocking) ? parsed.blocking : [],
      provider: result.provider,
      model: result.model,
      required_provider: isGemini ? "gemini" : null,
    });
  } catch (e) {
    const err = e as Error;
    // A pinned provider that is unavailable is reported distinctly, so the bot
    // can tell "Gemini is down" from "the reviewer produced nothing usable".
    const unavailable = err instanceof ProviderUnavailable;
    console.error("story-review failed:", err.message);
    return json(
      {
        error: err.message,
        kind: unavailable ? "provider_unavailable" : "review_failed",
        provider_unavailable: unavailable,
      },
      unavailable ? 503 : 500,
    );
  }
});
