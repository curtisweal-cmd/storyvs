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
import { withRules } from "../_shared/writing-rules.ts";

// Every review is also a check against the shared 20 core writing rules.
const RULES_CHECK = " Also check the work against the 20 StoryVerse core writing rules below and the author's Bot Wheel "
  + "instructions in the story context; name any rule that is broken by its number in your findings.";

type Kind = "plan" | "chapter" | "continuity" | "creative-director";

// The review passes that MUST run on Gemini. If Gemini is unavailable these
// fail loudly instead of quietly running on a free model, so the approval the
// pipeline records is the approval it claims to be.
//
// A transient 503 is retried with backoff inside generate(), so this pin only
// fails the pass when Gemini is genuinely down rather than briefly busy.
const GEMINI_KINDS: Kind[] = ["plan", "chapter", "continuity", "creative-director"];

const REVIEW_SYSTEM = withRules(
  "You are a rigorous developmental editor and continuity checker. You return only valid JSON, "
  + "with no markdown fences and no commentary. You are honest: when the work is weak you say so "
  + "specifically and constructively, and you never invent praise. You judge the work in front of you, "
  + "and you flag continuity problems only when the supplied context shows them." + RULES_CHECK);

const READER_SYSTEM = withRules(
  "You are a demanding reader of the genre you are given, and you have read the whole batch. You return "
  + "only valid JSON, with no markdown fences and no commentary. You care about whether a person would "
  + "keep reading: whether the voices are distinct, whether the pacing drags, whether the dialogue does "
  + "work. You are specific. You never invent praise, and you never pad a list to look thorough." + RULES_CHECK);

const DIRECTOR_SYSTEM = withRules(
  "You are a creative director reviewing a completed batch before it goes to readers. You return only "
  + "valid JSON, with no markdown fences and no commentary. You look for the failures that survive "
  + "line-level editing: plot holes, repetition across chapters, characters who do not change, and "
  + "inconsistencies of fact or tone. Every improvement you propose must be a concrete, applicable edit. "
  + "You do not propose rewrites of the whole work, and you do not invent problems to seem useful." + RULES_CHECK);

function parseJson(text: string): Record<string, unknown> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("Reviewer did not return JSON.");
  return JSON.parse(candidate.slice(start, end + 1));
}

function contextBlock(body: Record<string, unknown>): string {
  const context = String(body.story_context || "").trim();
  return context ? `CANONICAL STORY CONTEXT — judge all work against these requirements:\n${context}\n\n` : "";
}

function planPrompt(body: Record<string, unknown>): string {
  return `${contextBlock(body)}Review this novel plan before any prose is written.\n\nPLAN (JSON):\n${JSON.stringify(body.plan, null, 2)}\n\nJudge it on: whether the premise has a real dramatic question; whether the three chapters each escalate; `
    + `whether the protagonist has agency and a cost; whether the cast are distinct; whether the world rules are consistent; `
    + `and whether anything is generic filler.\n\nReturn ONLY this JSON:\n{\n  "score": <integer 0-100, where 70 or above means this is strong enough to write from>,\n  "verdict": "approve" | "revise",\n  "strengths": ["<specific>", "<specific>"],\n  "problems": [{"issue": "<what is wrong>", "why": "<why it matters to the reader>", "fix": "<the change to make>"}],\n  "continuity_risks": ["<facts likely to drift across chapters>"],\n  "chapter_notes": [{"number": 1, "note": "<what this chapter must not get wrong>"}]\n}`;
}

function chapterPrompt(body: Record<string, unknown>): string {
  return `${contextBlock(body)}Review this chapter of a novel in progress.\n\nCHAPTER ${body.number} OF 3\nWHAT THE CHAPTER MUST ACHIEVE: ${body.goal}\nCONTINUITY FACTS THAT MUST HOLD: ${body.continuity}\nWORD COUNT AS SUBMITTED: ${body.word_count ?? "unknown"} (target 1800-2000 words)\n${body.prior ? "THE PREVIOUS CHAPTER TEXT (for continuity only):\n" + String(body.prior).slice(0, 6000) + "\n" : "This is the opening chapter.\n"}\nCHAPTER TEXT TO REVIEW:\n<chapter>\n${String(body.text || "").slice(0, 24000)}\n</chapter>\n\nJudge it on: prose quality and sentence variety; whether the chapter achieves its stated goal; whether dialogue carries subtext and distinct voices; `
    + `pacing; whether the ending earns the next chapter; continuity of names, facts, chronology and tone against the previous chapter; `
    + `whether the length is adequate for the material; and whether it reads as generic AI filler.\n\nIf the word count is below 1800 the chapter is not ready unless the material is genuinely complete at that `
    + `length, and you should say which. Return ONLY this JSON:\n{\n  "score": <integer 0-100, where 70 or above means this is strong enough to keep>,\n  "verdict": "approve" | "revise",\n  "strengths": ["<specific>"],\n  "problems": [{"issue": "<what is wrong>", "why": "<why it matters>", "fix": "<the change to make>"}],\n  "continuity_issues": ["<a fact that contradicts earlier material, or an empty list>"],\n  "length_adequate": true | false,\n  "outline_accuracy": "on track" | "drifting"\n}`;
}

function continuityPrompt(body: Record<string, unknown>): string {
  return `${contextBlock(body)}Read this batch of three chapters as a reader of ${body.genre || "this genre"}, then assess it.\n\nNOVEL: ${body.title}\nCAST: ${JSON.stringify(body.cast || [])}\nCONTINUITY FACTS THAT MUST HOLD: ${body.continuity}\n\nTHE THREE CHAPTERS:\n${String(body.batch_text || "").slice(0, 60000)}\n\nAssess, specifically:\n- CONTINUITY: names, ages, places, objects, chronology, injuries, time of day, who knows what and when.\n- DIALOGUE: do the characters sound like different people? does it carry subtext or only information?\n- PACING: where does attention drop? is any scene doing work twice?\n- QUALITY: the weakest passage in the batch, quoted, and why it is weak.\n\nReturn ONLY this JSON:\n{\n  "score": <integer 0-100>,\n  "verdict": "approve" | "revise",\n  "continuity_issues": [{"where": "<chapter and moment>", "problem": "<what contradicts what>", "fix": "<the smallest edit that resolves it>"}],\n  "dialogue_issues": [{"where": "<chapter and moment>", "problem": "<what is wrong>", "fix": "<the change to make>"}],\n  "pacing_issues": [{"where": "<chapter and moment>", "problem": "<what drags or rushes>", "fix": "<the change to make>"}],\n  "weakest_passage": {"chapter": <number>, "quote": "<under 40 words>", "why": "<why it is weak>"},\n  "blocking": ["<issue serious enough that the batch must not publish as-is>"]\n}`;
}

function directorPrompt(body: Record<string, unknown>): string {
  return `${contextBlock(body)}Review this completed batch as creative director before it goes to readers.\n\nNOVEL: ${body.title}\nGENRE: ${body.genre}\nSTATED PLAN: ${JSON.stringify(body.plan || {})}\nCAST AND THEIR ARCS: ${JSON.stringify(body.cast || [])}\n\nTHE BATCH:\n${String(body.batch_text || "").slice(0, 60000)}\n\nLook for the failures that survive line editing:\n- PLOT HOLES: events that do not follow, setups with no payoff, payoffs with no setup, characters acting on knowledge they never gained.\n- REPETITION: images, sentence shapes, emotional beats, or scene structures that recur across the three chapters.\n- CHARACTER DEVELOPMENT: who changes, who does not, and whether the change is earned.\n- CONSISTENCY: fact, tone, tense, point of view, and world rules against the stated plan.\n\nReturn ONLY this JSON:\n{\n  "score": <integer 0-100>,\n  "verdict": "approve" | "revise",\n  "plot_holes": [{"where": "<chapter and moment>", "problem": "<what does not hold>", "fix": "<the change to make>"}],\n  "repetition": [{"what_repeats": "<image, beat or phrasing>", "where": "<chapters>", "fix": "<the change to make>"}],\n  "character_development": [{"character": "<name>", "problem": "<what is missing or unearned>", "fix": "<the change to make>"}],\n  "consistency_issues": [{"where": "<chapter and moment>", "problem": "<what is inconsistent>", "fix": "<the change to make>"}],\n  "approved_improvements": [\n    {"chapter": <number>, "target": "<the passage or element to change>", "change": "<the specific improvement>", "priority": "high" | "medium"}\n  ],\n  "blocking": ["<issue serious enough that the batch must not publish as-is>"]\n}`;
}

Deno.serve(async (req) => {
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const expected = env("BOT_SCHEDULE_TOKEN");
    if (!expected) return json({ error: "BOT_SCHEDULE_TOKEN is not configured." }, 503);
    if (token !== expected) return json({ error: "Not authorised." }, 401);

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }

    // Health probe: answers whether the pinned provider is usable right now,
    // without spending a batch to find out. Run this before a controlled test.
    if (body.kind === "probe") {
      try {
        const r = await generate(
          {
            system: "You reply with a single word.",
            prompt: "Reply with the word ready.",
            maxTokens: 24,
            temperature: 0,
            requireProvider: "gemini",
          },
          "story-review:probe",
          1,
        );
        return json({ probe: "ok", provider: r.provider, model: r.model, attempts: r.attempts });
      } catch (e) {
        const err = e as Error & { attempts?: number; lastStatus?: number | null };
        const unavailable = err instanceof ProviderUnavailable;
        return json(
          {
            probe: "failed",
            error: err.message,
            attempts: err.attempts ?? null,
            status: err.lastStatus ?? null,
            kind: unavailable ? "provider_unavailable" : "review_failed",
            provider_unavailable: unavailable,
          },
          unavailable ? 503 : 500,
        );
      }
    }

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
        // on Gemini, so these never fall back to a free provider. Transient
        // failures are retried inside generate() before this gives up.
        requireProvider: isGemini ? "gemini" : undefined,
        budgetMs: Math.min(105000, Math.max(15000, Number(body.budget_ms) || 105000)),
        attemptMs: 50000,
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
      attempts: result.attempts,
      required_provider: isGemini ? "gemini" : null,
    });
  } catch (e) {
    const err = e as Error & { attempts?: number; lastStatus?: number | null };
    // A pinned provider that is unavailable is reported distinctly, so the bot
    // can tell "Gemini is down" from "the reviewer produced nothing usable".
    const unavailable = err instanceof ProviderUnavailable;
    console.error("story-review failed:", err.message);
    return json(
      {
        error: err.message,
        kind: unavailable ? "provider_unavailable" : "review_failed",
        provider_unavailable: unavailable,
        attempts: err.attempts ?? null,
        status: err.lastStatus ?? null,
      },
      unavailable ? 503 : 500,
    );
  }
});
