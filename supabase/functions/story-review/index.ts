// Storyvs reviewer. Four passes, one endpoint.
//
//   kind = "plan"              A paid writer reads the plan before prose exists.
//   kind = "chapter"           A free bot that did not write the chapter checks it.
//   kind = "continuity"        A free bot that did not write the batch reads it as a reader would.
//   kind = "creative-director" A paid writer checks plot holes and repetition, and returns improvements to apply.
//
// Who checks (D-03): chapter and continuity go to the free bots first, with the paid writers as the backup.
// Plan and creative-director go to the paid writers first, with a free bot as the backup. "avoid" names the bots that
// wrote the work, and they are never asked. The answer always says which bot did the check.
//
// Every pass returns STRUCTURED findings. A pass that cannot produce a verdict
// returns an error rather than an approval, and the caller treats that as
// "not reviewed", never as "reviewed and fine".
//
// Called only by story-bot, with BOT_SCHEDULE_TOKEN. Not a browser endpoint.

import { BotsPaused, env, json, generate, workerTimeLeftMs, type Rest } from "../_shared/ai.ts";
import { CHAPTER_MARKS, CHAPTER_TARGET, faultPenalty, MARKING_SCALE, planFaults, proseFaults, scoreFromMarks } from "../_shared/craft.ts";
import { withRules } from "../_shared/writing-rules.ts";

// Every review is also a check against the shared 20 core writing rules.
const RULES_CHECK = " Also check the work against the 20 StoryVerse core writing rules below and the author's Bot Wheel "
  + "instructions in the story context; name any rule that is broken by its number in your findings.";

type Kind = "plan" | "chapter" | "continuity" | "creative-director";

const PAID_FIRST: Kind[] = ["plan", "creative-director"];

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
  const outline = (body.plan as Record<string, unknown> | null)?.chapterOutline;
  const count = Array.isArray(outline) ? outline.length : 0;
  return `${contextBlock(body)}Review this novel plan before any prose is written.${count ? `\n\nIt outlines ${count === 1 ? "one chapter" : `${count} chapters`} on purpose, because the book is planned a few chapters at a time. Do not mark it down or ask for changes because later chapters are missing. Judge whether these chapters are strong and ${body.ends_book === true ? "bring the whole book to a proper end: they are its last ones, so the main conflict must be settled and no thread that matters left open" : "leave the book somewhere to go"}.` : ""}\n\nPLAN (JSON):\n${JSON.stringify(body.plan, null, 2)}\n\nJudge it on: whether the premise has a real dramatic question; whether the chapters each escalate; `
    + `whether the protagonist has agency and a cost; whether the cast are distinct; whether the world rules are consistent; `
    + `and whether anything is generic filler.\n\nReturn ONLY this JSON:\n{\n  "score": <integer 0-100, where 70 or above means this is strong enough to write from>,\n  "verdict": "approve" | "revise",\n  "strengths": ["<specific>", "<specific>"],\n  "problems": [{"issue": "<what is wrong>", "why": "<why it matters to the reader>", "fix": "<the change to make>"}],\n  "continuity_risks": ["<facts likely to drift across chapters>"],\n  "chapter_notes": [{"number": 1, "note": "<what this chapter must not get wrong>"}]\n}`;
}

function chapterPrompt(body: Record<string, unknown>): string {
  return `${contextBlock(body)}Review this chapter of a novel in progress.\n\nCHAPTER ${body.number}${body.position ? ` (${body.position} OF ${body.of} IN THIS BATCH)` : ""}\nWHAT THE CHAPTER MUST ACHIEVE: ${body.goal}\nCONTINUITY FACTS THAT MUST HOLD: ${body.continuity}\nWORD COUNT AS SUBMITTED: ${body.word_count ?? "unknown"} (target about ${body.target_words || 2800} words, at least ${body.min_words || 2200})\n${body.prior ? "THE PREVIOUS CHAPTER TEXT (for continuity only):\n" + String(body.prior).slice(0, 14000) + "\n" : "This is the opening chapter.\n"}\nCHAPTER TEXT TO REVIEW:\n<chapter>\n${String(body.text || "").slice(0, 40000)}\n</chapter>\n\nMark each of these areas:\n${Object.entries(CHAPTER_MARKS).map(([area, about]) => `- ${area}: ${about}`).join("\n")}\n\n${MARKING_SCALE}\n\nIf the word count is below ${body.min_words || 2200} the chapter is not ready unless the material is genuinely complete at that `
    + `length, and you should say which. Return ONLY this JSON:\n{\n  "marks": {${Object.keys(CHAPTER_MARKS).map((area) => `"${area}": {"mark": <0-10>, "quote": "<under 25 words from the chapter>"}`).join(", ")}},\n  "strengths": ["<specific>"],\n  "problems": [{"issue": "<what is wrong>", "why": "<why it matters>", "fix": "<the change to make>"}],\n  "continuity_issues": ["<a fact that contradicts earlier material, or an empty list>"],\n  "length_adequate": true | false,\n  "outline_accuracy": "on track" | "drifting",\n  "blocking": ["<a contradiction or broken promise so serious the chapter cannot be kept, or an empty list>"]\n}`;
}

function continuityPrompt(body: Record<string, unknown>): string {
  return `${contextBlock(body)}Read this batch of ${body.of || 3} chapters as a reader of ${body.genre || "this genre"}, then assess it.\n\nNOVEL: ${body.title}\nCAST: ${JSON.stringify(body.cast || [])}\nCONTINUITY FACTS THAT MUST HOLD: ${body.continuity}\n\nTHE CHAPTERS:\n${String(body.batch_text || "").slice(0, 260000)}\n\nAssess, specifically:\n- CONTINUITY: names, ages, places, objects, chronology, injuries, time of day, who knows what and when.\n- DIALOGUE: do the characters sound like different people? does it carry subtext or only information?\n- PACING: where does attention drop? is any scene doing work twice?\n- QUALITY: the weakest passage in the batch, quoted, and why it is weak.\n\nReturn ONLY this JSON:\n{\n  "score": <integer 0-100>,\n  "verdict": "approve" | "revise",\n  "continuity_issues": [{"where": "<chapter and moment>", "problem": "<what contradicts what>", "fix": "<the smallest edit that resolves it>"}],\n  "dialogue_issues": [{"where": "<chapter and moment>", "problem": "<what is wrong>", "fix": "<the change to make>"}],\n  "pacing_issues": [{"where": "<chapter and moment>", "problem": "<what drags or rushes>", "fix": "<the change to make>"}],\n  "weakest_passage": {"chapter": <number>, "quote": "<under 40 words>", "why": "<why it is weak>"},\n  "blocking": ["<issue serious enough that the batch must not publish as-is>"]\n}`;
}

function directorPrompt(body: Record<string, unknown>): string {
  return `${contextBlock(body)}Review this completed batch as creative director before it goes to readers.\n\nNOVEL: ${body.title}\nGENRE: ${body.genre}\nSTATED PLAN: ${JSON.stringify(body.plan || {})}\nCAST AND THEIR ARCS: ${JSON.stringify(body.cast || [])}\n\nTHE BATCH:\n${String(body.batch_text || "").slice(0, 260000)}\n\nLook for the failures that survive line editing:\n- PLOT HOLES: events that do not follow, setups with no payoff, payoffs with no setup, characters acting on knowledge they never gained.\n- REPETITION: images, sentence shapes, emotional beats, or scene structures that recur across the chapters.\n- CHARACTER DEVELOPMENT: who changes, who does not, and whether the change is earned.\n- CONSISTENCY: fact, tone, tense, point of view, and world rules against the stated plan.\n\nReturn ONLY this JSON:\n{\n  "score": <integer 0-100>,\n  "verdict": "approve" | "revise",\n  "plot_holes": [{"where": "<chapter and moment>", "problem": "<what does not hold>", "fix": "<the change to make>"}],\n  "repetition": [{"what_repeats": "<image, beat or phrasing>", "where": "<chapters>", "fix": "<the change to make>"}],\n  "character_development": [{"character": "<name>", "problem": "<what is missing or unearned>", "fix": "<the change to make>"}],\n  "consistency_issues": [{"where": "<chapter and moment>", "problem": "<what is inconsistent>", "fix": "<the change to make>"}],\n  "approved_improvements": [\n    {"chapter": <number>, "target": "<the passage or element to change>", "change": "<the specific improvement>", "priority": "high" | "medium"}\n  ],\n  "blocking": ["<issue serious enough that the batch must not publish as-is>"]\n}`;
}

/** The longest question every long-reading bot takes is 60,000 tokens, counted as 4 letters each. A little is kept free. */
const LONGEST = 58000 * 4;
const shorter = (text: string, most: number) => {
  if (text.length <= most) return text;
  const mark = "\n[part left out to save room]\n", half = Math.max(0, Math.floor((most - mark.length) / 2));
  return text.slice(0, half) + mark + text.slice(text.length - half);
};
/**
 * A long batch with its whole plan is more than any bot takes. When the paid writers wrote it they may not check it, so
 * nobody was left and the batch could never finish. The notes give way first. The chapters are cut only when that is not
 * enough, each by the same share, so the checker still sees how every one begins and ends.
 */
function fitted(body: Record<string, unknown>, promptFor: (from: Record<string, unknown>) => string, systemLength: number): string {
  const fits = (text: string) => text.length + systemLength <= LONGEST;
  let from = body, prompt = promptFor(from);
  if (fits(prompt)) return prompt;
  if (from.plan) from = { ...from, plan: shorter(JSON.stringify(from.plan), 8000) };
  prompt = promptFor(from);
  if (fits(prompt)) return prompt;
  from = { ...from, story_context: shorter(String(from.story_context || ""), 12000) };
  prompt = promptFor(from);
  if (fits(prompt) || !from.batch_text) return prompt;
  const text = String(from.batch_text).slice(0, 260000), room = Math.max(0, text.length - (prompt.length + systemLength - LONGEST) - 2000);
  const chapters = text.split(/\n{2,}(?=chapter\b[^\n]{0,80} — )/i);
  return promptFor({ ...from, batch_text: chapters.map((one) => shorter(one, Math.floor(one.length * room / text.length))).join("\n\n") });
}

Deno.serve(async (req) => {
  let rest: Rest = {};
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const expected = env("BOT_SCHEDULE_TOKEN");
    if (!expected) return json({ error: "BOT_SCHEDULE_TOKEN is not configured." }, 503);
    if (token !== expected) return json({ error: "Not authorised." }, 401);

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "Bad request." }, 400); }

    // Health probe: answers whether an AI is usable right now,
    // without spending a batch to find out. Run this before a controlled test.
    if (body.kind === "probe") {
      try {
        const r = await generate(
          {
            system: "You reply with a single word.",
            prompt: "Reply with the word ready.",
            maxTokens: 24,
            temperature: 0,
            paid: "first",
          },
          "story-review:probe",
          1,
        );
        return json({ probe: "ok", provider: r.provider, model: r.model, attempts: r.attempts });
      } catch (e) {
        return json({ probe: "failed", error: (e as Error).message }, 503);
      }
    }

    if (body.rest && typeof body.rest === "object") rest = body.rest as Rest;
    const raw = String(body.kind || "");
    const kind: Kind =
      raw === "chapter" || raw === "continuity" || raw === "creative-director" ? raw : "plan";

    const promptFor = (from: Record<string, unknown>) =>
      kind === "plan" ? planPrompt(from)
      : kind === "chapter" ? chapterPrompt(from)
      : kind === "continuity" ? continuityPrompt(from)
      : directorPrompt(from);

    const system =
      kind === "continuity" ? READER_SYSTEM
      : kind === "creative-director" ? DIRECTOR_SYSTEM
      : REVIEW_SYSTEM;

    const prompt = fitted(body, promptFor, system.length);

    const deadline = Date.now() + Math.min(105000, Math.max(15000, Number(body.budget_ms) || 105000), workerTimeLeftMs());
    // Live writing says whether paid AI may help, and its spending has a daily limit of its own.
    const live = body.live && typeof body.live === "object" ? body.live as Record<string, unknown> : null;
    const liveCents = Math.max(0, Math.min(100, Number(live?.paid_cents) || 0));
    const avoid = Array.isArray(body.avoid) ? body.avoid.map(String) : [];
    let problem: Error = new Error("Reviewer did not return JSON.");
    // A reply that is not a usable verdict goes to another bot.
    for (let round = 0; round < 3 && deadline - Date.now() > 9000; round++) {
      const result = await generate(
        {
          system,
          prompt,
          forTest: body.for_test === true,
          // Notes on a long batch need more room, or the reply is cut off and cannot be read.
          maxTokens: kind === "plan" ? 2500 : String(body.batch_text || "").length > 90000 ? 6000 : 3500,
          temperature: 0.4,
          paid: live ? (liveCents ? "backup" : "never") : PAID_FIRST.includes(kind) || body.paid_check === true ? "first" : "backup",
          // A limit of 0 would also turn away the free bots on Cloudflare, which count against the usual limits.
          ...(live ? { ...(liveCents ? { paidDayCents: liveCents } : {}), last: String(live.last || ""), lead: String(live.lead || "") } : {}),
          avoid,
          // A book by the free bots waits for the paid check instead of going without it.
          ...(body.paid_check === true ? { waitForPaid: true } : {}),
          rest,
          budgetMs: deadline - Date.now(),
          attemptMs: 65000,
        },
        live ? `story-bot-live:check-${kind}` : `story-review:${kind}`,
        120,
      );
      try {
        const parsed = parseJson(result.text);
        const blocking = Array.isArray(parsed.blocking) ? parsed.blocking.filter((item) => !/^\W*(?:none|nothing|n\/a|an? empty list)?\W*$/i.test(String(item || ""))) : [];
        let score = Number(parsed.score ?? NaN);
        let verdict = parsed.verdict === "approve" ? "approve" : "revise";
        if (kind === "chapter") {
          // The total comes from the separate marks, less a little for habits counted in code.
          const total = scoreFromMarks(parsed.marks);
          if (total === null) throw new Error("Reviewer gave no score.");
          const habits = proseFaults(String(body.text || ""));
          score = Math.max(0, total - faultPenalty(habits));
          verdict = score >= CHAPTER_TARGET && !blocking.length ? "approve" : "revise";
          const problems = Array.isArray(parsed.problems) ? parsed.problems : [];
          parsed.problems = [...habits.map((note) => ({ issue: note, why: "Readers notice these habits.", fix: "Rewrite those lines so the habit is gone, in plain words that fit this person and place." })), ...problems];
          Object.assign(parsed, { score, verdict });
        }
        if (kind === "plan") {
          const stock = planFaults(body.plan, String(body.story_context || "").split("AUTHOR'S DIRECTION")[1] || "");
          if (stock.length) {
            verdict = "revise";
            parsed.problems = [...stock.map((issue) => ({ issue, why: "The reader has met these people before.", fix: "Rename them everywhere in the plan." })), ...(Array.isArray(parsed.problems) ? parsed.problems : [])];
            Object.assign(parsed, { verdict });
          }
        }
        if (!Number.isFinite(score)) throw new Error("Reviewer gave no score.");
        return json({
          kind,
          findings: parsed,
          score: Math.max(0, Math.min(100, score)),
          verdict,
          blocking,
          bot: result.bot,
          provider: result.provider,
          model: result.model,
          attempts: result.attempts,
          rest,
        });
      } catch (e) {
        problem = e as Error;
        console.warn(`story-review: ${result.bot} gave no usable verdict:`, problem.message);
        avoid.push(result.bot);
      }
    }
    throw problem;
  } catch (e) {
    const err = e as Error;
    console.error("story-review failed:", err.message);
    return json(
      {
        error: err.message,
        kind: "review_failed",
        paused_until: e instanceof BotsPaused ? e.resumeAt : null,
        rest,
      },
      500,
    );
  }
});
