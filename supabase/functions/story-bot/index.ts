// StoryVerse automated writing bot. Writes three chapters per run, for one genre:
//   dark-fantasy  or  romance
//
// Writes into the same tables the Writing Studio uses, so the result appears in
// both the Studio and the Library with no extra wiring:
//   stories          - the book record
//   story_sections   - the plan (planner, characters, plot, world, continuity)
//   story_chapters   - the chapters
//
// What changed in this revision, and why:
//
//  1. PUBLISHING IS GATED. The previous version published unconditionally, so a
//     chapter whose review call threw was saved, marked unapproved, and shipped
//     anyway. Publishing now goes through sv_publish_story_if_approved(), which
//     reads chapter state and refuses. A batch that fails review is parked as
//     'blocked' with a reason, not published.
//
//  2. REVIEW FAILURE IS A STATE. A failed reviewer call sets review_error and
//     leaves reviewed_at null. The gate treats those as unpublished, which is
//     what makes "Gemini review is an approval requirement" true rather than
//     aspirational.
//
//  3. WORD COUNT IS VALIDATED. Chapters are measured on save and rewritten when
//     short, at most MAX_REWRITES times. Bounded, because an unbounded rewrite
//     loop is how a month's budget disappears on one chapter.
//
//  4. NOVELS CONTINUE. The bot finds an unfinished novel for its genre and adds
//     to it, instead of creating a new story every run. Reaching the planned
//     chapter count marks the novel finished and the next run starts a new one.
//
//  5. RETRIES ARE IDEMPOTENT. A batch key is derived from bot + run window and
//     is unique in the database, so a retried run reuses the batch rather than
//     writing a second set of chapters. Chapters already written for a novel are
//     never overwritten: an existing chapter number is skipped, not replaced.
//
// Called by pg_cron with BOT_SCHEDULE_TOKEN. Never by a browser.

import {
  admin,
  env,
  json,
  generate,
  countWords,
  BudgetExceeded,
  monthSpendCents,
  MONTHLY_BUDGET_CENTS,
} from "../_shared/ai.ts";

type BotId = "dark-fantasy" | "romance";

const BOTS: Record<BotId, { label: string; genre: string; brief: string }> = {
  "dark-fantasy": {
    label: "Dark Fantasy",
    genre: "Dark fantasy",
    brief:
      "Dark fantasy: a world with genuine menace, moral cost and consequence. Gothic or grim atmosphere, "
      + "a protagonist whose choices cost them something real, and hope that is earned rather than granted. "
      + "Avoid gore for its own sake and avoid nihilism; the darkness should mean something.",
  },
  romance: {
    label: "Romance",
    genre: "Romance",
    brief:
      "Romance: two people who want each other and cannot simply have each other. Real obstacles from "
      + "character and circumstance rather than misunderstanding alone. Emotional intimacy earned through "
      + "specific scenes, a genuine low point, and a resolution that feels deserved. Keep content suitable "
      + "for readers aged 13 and up: no explicit sexual content.",
  },
};

/** The bot that reviews the other bot's batches. */
const REVIEW_PARTNER: Record<BotId, BotId> = {
  "dark-fantasy": "romance",
  romance: "dark-fantasy",
};

const CHAPTERS_PER_BATCH = 3;
const MIN_WORDS = Number(env("BOT_MIN_CHAPTER_WORDS") || 1500);
const TARGET_WORDS = Number(env("BOT_TARGET_CHAPTER_WORDS") || 1800);
/** Bounded: short chapters get a second and third attempt, then the batch parks. */
const MAX_REWRITES = Number(env("BOT_MAX_REWRITES") || 2);
/** A novel ends after this many chapters, so the next run starts a fresh one. */
const NOVEL_LENGTH_CHAPTERS = Number(env("BOT_NOVEL_LENGTH_CHAPTERS") || 12);
/** A novel untouched for this long is abandoned rather than continued. */
const ABANDON_AFTER_HOURS = Number(env("BOT_ABANDON_AFTER_HOURS") || 72);

const WRITER_SYSTEM =
  "You are a prize-calibre novelist writing original long-form fiction for StoryVerse, a reading community. "
  + "You write vivid, well-paced prose with a distinct human voice, grounded sensory detail, subtext in dialogue, "
  + "and characters with agency. You never copy or retell an existing book, film, show or game, and you never use "
  + "real people. You never explain shared knowledge between characters or write interchangeable polished speeches. "
  + "Output only the requested prose, with no notes, headings or commentary.";

const PLANNER_SYSTEM =
  "You are a story architect. You return only valid JSON, with no markdown fences and no commentary. "
  + "Every field must be specific to the premise you are given rather than generic.";

const REVISION_SYSTEM =
  "You are a novelist revising your own chapter to an editor's notes. You return only the revised prose, "
  + "with no notes, headings or commentary. You preserve everything the editor did not ask you to change, "
  + "and you preserve continuity with the chapters before this one.";

// ---------------------------------------------------------------- helpers

type ReviewResult = {
  findings?: Record<string, unknown>;
  score?: number;
  verdict?: string;
  blocking?: unknown[];
  provider?: string;
  error?: string;
  provider_unavailable?: boolean;
};

async function callReview(payload: Record<string, unknown>): Promise<ReviewResult> {
  const url = `${env("SUPABASE_URL")}/functions/v1/story-review`;
  const r = await fetch(url, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${env("BOT_SCHEDULE_TOKEN") || ""}`,
    },
    body: JSON.stringify(payload),
  });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    // The reviewer distinguishes "the pinned provider was unavailable" from
    // "the review failed". Both mean unreviewed; neither may publish.
    const e = new Error(data?.error || `reviewer ${r.status}`);
    (e as Error & { providerUnavailable?: boolean }).providerUnavailable = Boolean(data?.provider_unavailable);
    throw e;
  }
  return data as ReviewResult;
}

/** Pull the first JSON object out of a reply that may carry stray prose or fences. */
function parseJson(text: string): Record<string, unknown> {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : text;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) throw new Error("Model did not return JSON.");
  return JSON.parse(candidate.slice(start, end + 1));
}

/**
 * Find the account the bots publish under.
 *
 * Probes rather than assumes: the admins table shape was never confirmed, so
 * this reads one row and picks whichever column holds a user id, and reports
 * clearly rather than crashing if it cannot find one.
 */
async function ownerAccount(): Promise<string> {
  const { data, error } = await admin.from("admins").select("*").limit(1).maybeSingle();
  if (error) {
    throw new Error("Could not read the admins table: " + error.message);
  }
  if (!data) {
    throw new Error("No row in public.admins, so there is no account to publish bot novels under.");
  }
  const row = data as Record<string, unknown>;
  const direct = ["user_id", "id", "uuid", "admin_id", "account_id"]
    .map((k) => row[k])
    .find((v) => typeof v === "string" && /^[0-9a-f-]{36}$/i.test(v));
  if (typeof direct === "string") return direct;
  throw new Error(
    "public.admins has no recognisable user id column. Columns found: " + Object.keys(row).join(", "),
  );
}

/**
 * The batch key: bot + the three-hour window this run belongs to. Two runs in
 * the same window produce the same key, so the second finds the first batch
 * instead of opening a new one. This is what makes a retry safe.
 */
function idempotencyKey(bot: BotId, at = new Date()): string {
  const windowMs = 3 * 60 * 60 * 1000;
  const windowIndex = Math.floor(at.getTime() / windowMs);
  return `${bot}:${windowIndex}`;
}

async function parkBatch(batchId: string, reason: string, extra: Record<string, unknown> = {}) {
  await admin
    .from("bot_batches")
    .update({
      status: "blocked",
      blocked_reason: reason,
      finished_at: new Date().toISOString(),
      ...extra,
    })
    .eq("batch_id", batchId);
}

// ------------------------------------------------------------------- run


function normalizeStoryPlan(raw: Record<string, unknown>, title: string): Record<string, unknown> {
  const chars = Array.isArray(raw.characters) ? raw.characters : [];
  const chapterPlan = Array.isArray(raw.chapters) ? raw.chapters as Record<string, unknown>[] : [];
  const castText = chars.map((c: any) => [c.name, c.role, c.want].filter(Boolean).join(" — ")).join("\n");
  const chapterText = chapterPlan.map((c: any, i: number) =>
    "Chapter " + (Number(c.number) || i + 1) + " — " + String(c.title || "Untitled") +
    (c.goal ? "\nGoal: " + String(c.goal) : "") +
    (c.beats ? "\nBeats: " + String(c.beats) : "")
  ).join("\n\n");
  return {
    ...raw,
    idea: String(raw.idea || raw.premise || raw.blurb || title),
    hero: String(raw.hero || raw.protagonist || "A determined protagonist with a clear goal."),
    conflict: String(raw.conflict || raw.hero || raw.premise || "A consequential obstacle threatens the protagonist's goal."),
    setting: String(raw.setting || raw.world || "A distinct setting with meaningful rules."),
    plot: String(raw.plot || raw.premise || raw.blurb || "A beginning, escalating middle, and earned resolution."),
    cast: String(raw.cast || castText || "The protagonist and supporting characters."),
    chapters: String(raw.chapter_ideas || raw.chapters_text || (typeof raw.chapters === "string" ? raw.chapters : "") || chapterText || "Chapter 1 — Opening; Chapter 2 — Complications; Chapter 3 — Resolution."),
    points: String(raw.points || raw.continuity || raw.plot_points || "Preserve established character, setting, and timeline continuity."),
    pov: String(raw.pov || "Third person limited"),
    tense: String(raw.tense || "Past tense"),
    audience: String(raw.audience || "Adult"),
    length: String(raw.length || raw.book_length || "Full-length novel"),
    chapterTitle: String(raw.chapterTitle || raw.chapter_heading || "Chapter 1"),
  };
}
function renderChaptersToBody(chapters: Array<{ chapter_index: number; title: string | null; content: string }>): string {
  return chapters.slice().sort((a, b) => Number(a.chapter_index) - Number(b.chapter_index))
    .map((c) => String(c.title || ("Chapter " + c.chapter_index)) + "\n\n" + String(c.content || "").trim())
    .filter((part) => part.trim().length > 0)
    .join("\n\n* * *\n\n");
}
async function sha256(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  let batchId: string | null = null;
  try {
    // ---------------------------------------------------------- auth
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const expected = env("BOT_SCHEDULE_TOKEN");
    if (!expected) {
      return json({ error: "BOT_SCHEDULE_TOKEN is not configured, so the bot endpoint is closed." }, 503);
    }
    if (token !== expected) return json({ error: "Not authorised." }, 401);

    // ------------------------------------------------- which bot, this run
    let body: Record<string, unknown> = {};
    try { body = await req.json(); } catch { /* empty body is fine */ }
    const requested = typeof body.bot === "string" ? (body.bot as string) : "";
    const bot: BotId = requested === "romance" ? "romance" : "dark-fantasy";
    const spec = BOTS[bot];
    const botDbId = bot === "romance" ? "contemporary_romance" : "dark_fantasy";

    // ---------------------------------------------------- budget guard
    const spent = await monthSpendCents();
    if (spent >= MONTHLY_BUDGET_CENTS) {
      return json({
        skipped: "budget",
        spent_cents: spent,
        budget_cents: MONTHLY_BUDGET_CENTS,
        note: "Monthly AI budget reached. Bots are paused until next month.",
      });
    }

    const owner = await ownerAccount();

    // ----------------------------------------------------------- batch
    // Idempotent: the key is unique, so a retried run lands on this same batch.
    const key = idempotencyKey(bot);
    let batch: { batch_id: string; status: string; chapters_written: number } | null = null;

    const { data: existingBatch } = await admin
      .from("bot_batches")
      .select("batch_id, status, chapters_written")
      .eq("idempotency_key", key)
      .maybeSingle();

    if (existingBatch) {
      if (["published", "approved", "reviewed", "written"].includes(existingBatch.status)) {
        return json({ bot, skipped: "already-ran", batch_id: existingBatch.batch_id, window_key: key });
      }
      batch = existingBatch;
      await admin
        .from("bot_batches")
        .update({ status: "running", error: null, blocked_reason: null })
        .eq("batch_id", batch.batch_id);
    } else {
      const { data: fresh, error: batchErr } = await admin
        .from("bot_batches")
        .insert({
          bot_id: bot,
          status: "running",
          chapters_planned: CHAPTERS_PER_BATCH,
          idempotency_key: key,
          run_window: new Date().toISOString(),
          review_state: "pending",
        })
        .select("batch_id, status, chapters_written")
        .single();
      if (batchErr) {
        // A unique-constraint violation here means a concurrent run won the race.
        // Re-read rather than failing: the other run owns this window.
        const { data: raced } = await admin
          .from("bot_batches")
          .select("batch_id, status, chapters_written")
          .eq("idempotency_key", key)
          .maybeSingle();
        if (raced) {
          return json({ bot, skipped: "race-lost", batch_id: raced.batch_id, window_key: key });
        }
        throw new Error("Could not open a batch record: " + batchErr.message);
      }
      batch = fresh;
    }

    batchId = batch.batch_id;

    // ------------------------------------------- continue an existing novel
    const cutoff = new Date(Date.now() - ABANDON_AFTER_HOURS * 3600 * 1000).toISOString();

    const { data: continuable } = await admin
      .from("novels")
      .select("novel_id, story_id, title, planned_chapters, updated_at")
      .eq("user_id", owner)
      .eq("bot_id", botDbId)
      .eq("genre", spec.genre)
      .eq("abandoned", false)
      .in("status", ["draft", "reviewing", "approved"])
      .gte("updated_at", cutoff)
      .order("updated_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    let novel = continuable;
    let storyId: number | bigint;
    let title: string;
    let plan: Record<string, unknown>;
    let cast: unknown[] = [];
    let continuity = "";

    if (novel) {
      // -------------------------------------------------- load the novel so far
      const { data: storyRow, error: storyReadErr } = await admin
        .from("stories")
        .select("id, title, story_plan")
        .eq("id", novel.story_id)
        .single();
      if (storyReadErr) throw new Error("Could not read the novel to continue: " + storyReadErr.message);

      storyId = storyRow.id;
      title = String(storyRow.title || novel.title || "Untitled");
      const storedPlan = (storyRow.story_plan as Record<string, unknown>) || {};
      const storedChapterPlan = Array.isArray(storedPlan.chapters)
        ? storedPlan.chapters as Record<string, unknown>[] : (Array.isArray(storedPlan.chapter_plan)
          ? storedPlan.chapter_plan as Record<string, unknown>[] : []);
      plan = {
        ...storedPlan,
        ...normalizeStoryPlan(storedPlan, title),
        chapter_plan: storedChapterPlan,
      };
      cast = Array.isArray(plan?.characters) ? (plan.characters as unknown[]) : [];
      continuity = String(plan?.continuity || plan?.points || "");

      // The plan's chapter list is the spine. If the plan is short or missing,
      // the writer is given the running summary instead and continues freely.
    } else {
      // ------------------------------------------------------------- new novel
      const { data: past } = await admin
        .from("stories")
        .select("title")
        .eq("ai_generated", true)
        .eq("genre", spec.genre)
        .order("created_at", { ascending: false })
        .limit(25);
      const usedTitles = (past || []).map((r) => r.title).filter(Boolean);

      const planPrompt = `Plan an original ${spec.brief}.

Return ONLY valid JSON matching this exact structure:
{
  "title": "A distinct working title under 90 characters",
  "genre": "${spec.genre}",
  "description": "One enticing sentence for the library listing",
  "story_plan": {
    "idea": "The central story idea",
    "hero": "The protagonist, their goal, and what they fear",
    "conflict": "The main opposing force and stakes",
    "setting": "Where and when the story happens",
    "plot": "Beginning, escalating middle, and earned ending",
    "cast": "Key characters and their roles",
    "chapters": "A concise chapter-by-chapter outline",
    "points": "Continuity facts and established plot points",
    "pov": "Third person limited",
    "tense": "Past tense",
    "audience": "Adult",
    "length": "Full-length novel",
    "chapterTitle": "Chapter 1",
    "characters": [{"name":"Full name","role":"Story role","want":"Character goal"}],
    "continuity": "Facts that must remain true"
  },
  "chapters": [
    {"number":1,"title":"Chapter title","goal":"Chapter goal","beats":"Three or four concrete beats"},
    {"number":2,"title":"Chapter title","goal":"Chapter goal","beats":"Three or four concrete beats"},
    {"number":3,"title":"Chapter title","goal":"Chapter goal","beats":"Three or four concrete beats"}
  ]
}

Every string field must be meaningful and non-empty. Give every character a fresh, fitting name. Avoid overused names such as Elara, Kael, Lyra, Aria, Seraphina, Elias, Finn, Luna, Zara, Mira, Jax and Sarah Chen.${usedTitles.length ? "\nDo not reuse any of these titles or their plots: " + usedTitles.join("; ") : ""}`;

      const planResult = await generate(
        { system: PLANNER_SYSTEM, prompt: planPrompt, maxTokens: 4000, temperature: 0.95 },
        "story-bot:plan",
        400,
      );
      const generatedPlan = parseJson(planResult.text);
      title = String(generatedPlan.title || "Untitled").slice(0, 190);
      const blurb = String(generatedPlan.description || generatedPlan.blurb || generatedPlan.premise || "").slice(0, 1900);
      const chapterPlan = Array.isArray(generatedPlan.chapters) ? (generatedPlan.chapters as Record<string, unknown>[]) : [];
      const nestedPlan = generatedPlan.story_plan && typeof generatedPlan.story_plan === "object"
        ? generatedPlan.story_plan as Record<string, unknown> : {};
      plan = {
        ...generatedPlan,
        ...normalizeStoryPlan({ ...generatedPlan, ...nestedPlan }, title),
        chapter_plan: chapterPlan,
        description: blurb,
        genre: String(generatedPlan.genre || spec.genre),
      };
      if (chapterPlan.length < CHAPTERS_PER_BATCH) {
        throw new Error(`Planner returned ${chapterPlan.length} chapters, expected ${CHAPTERS_PER_BATCH}.`);
      }

      const { data: story, error: storyErr } = await admin
        .from("stories")
        .insert({
          user_id: owner,
          author_id: `bot:${bot}`,
          title,
          genre: spec.genre,
          description: blurb,
          body: "",
          edited_body: "",
          published: false,
          ai_generated: true,
          story_plan: plan,
        })
        .select("id")
        .single();
      if (storyErr) throw new Error("Could not create the novel record: " + storyErr.message);

      storyId = story.id;
      cast = Array.isArray(plan.characters) ? (plan.characters as unknown[]) : [];
      continuity = String(plan.continuity || "");

      await admin.from("story_sections").upsert(
        [
          { story_id: storyId, section_type: "planner", content: { chapters: chapterPlan, beats: plan.premise } },
          { story_id: storyId, section_type: "characters", content: { cast: plan.characters || [] } },
          { story_id: storyId, section_type: "plot", content: { premise: plan.premise, goal: plan.hero } },
          { story_id: storyId, section_type: "world_building", content: { world: plan.world } },
          { story_id: storyId, section_type: "continuity", content: { facts: plan.continuity } },
          { story_id: storyId, section_type: "writing_rules", content: { audience: "13+", genre: spec.genre, pov: "third person limited" } },
        ],
        { onConflict: "story_id,section_type,section_key" },
      );

      const { data: newNovel, error: novelErr } = await admin
        .from("novels")
        .insert({
          bot_id: bot,
          story_id: storyId,
          user_id: owner,
          bot_id: botDbId,
          title,
          genre: spec.genre,
          status: "draft",
          planned_chapters: NOVEL_LENGTH_CHAPTERS,
          last_batch_id: batch.batch_id,
          last_written_at: new Date().toISOString(),
        })
        .select("novel_id, story_id, title, planned_chapters, updated_at")
        .single();
      if (novelErr) throw new Error("Could not create linked novel record: " + novelErr.message);
      novel = newNovel;

      // ------------------------------------------- review the plan (gated too)
      // A plan that Gemini will not approve is not written from. The batch parks
      // instead, so the next cycle can try a different premise.
      try {
        const r = await callReview({ kind: "plan", bot, plan });
        const verdict = String(r.verdict || "");
        const score = Number(r.score ?? 0);
        if (verdict !== "approve" || score < 70) {
          await parkBatch(batch.batch_id, `plan rejected by review (score ${score})`, {
            review_state: "blocked",
          });
          return json({ bot, batch_id: batch.batch_id, blocked: "plan-rejected", score });
        }
      } catch (e) {
        const msg = (e as Error).message;
        await parkBatch(batch.batch_id, `plan review unavailable: ${msg}`, { review_state: "blocked" });
        return json({ bot, batch_id: batch.batch_id, blocked: "plan-review-failed", error: msg }, 503);
      }
    }

    if (novel) {
      await admin.from("bot_batches").update({ novel_id: novel.novel_id }).eq("batch_id", batch.batch_id);
    }

    // ------------------------------------------------- existing chapters
    // Never overwrite. Whatever is already stored for this novel defines the
    // starting point, and its highest chapter number decides where this batch
    // begins.
    const { data: existingChapters, error: chapReadErr } = await admin
      .from("story_chapters")
      .select("chapter_number, title, body, word_count")
      .eq("story_id", storyId)
      .order("chapter_number");
    if (chapReadErr) throw new Error("Could not read existing chapters: " + chapReadErr.message);

    const already = new Set((existingChapters || []).map((c) => Number(c.chapter_number)));
    const startNumber = (existingChapters || []).reduce(
      (max, c) => Math.max(max, Number(c.chapter_number) || 0),
      0,
    ) + 1;

    const planChapters = Array.isArray(plan?.chapter_plan) ? (plan.chapter_plan as Record<string, unknown>[]) : (Array.isArray(plan?.chapters) ? (plan.chapters as Record<string, unknown>[]) : []);

    let priorText = (existingChapters || [])
      .slice(-2)
      .map((c) => String(c.body || ""))
      .join("\n\n");

    const written: {
      number: number;
      words: number;
      provider: string;
      approved: boolean;
      rewrites: number;
      reviewScore: number | null;
    }[] = [];
    const chapterIds: number[] = [];
    const reviewErrors: string[] = [];

    // --------------------------------------------------- write the chapters
    for (let i = 0; i < CHAPTERS_PER_BATCH; i++) {
      const number = startNumber + i;

      // Existing chapter: leave it exactly as it is. This is the guard against a
      // retried run writing over work that is already there.
      if (already.has(number)) {
        continue;
      }

      const planEntry = planChapters[i] || {};
      const chapterTitle = String(planEntry.title || `Chapter ${number}`);
      const goal = String(planEntry.goal || "");
      const beats = String(planEntry.beats || "");

      const chapterPrompt = `${spec.brief}\n\nNOVEL TITLE: ${title}\nPREMISE: ${plan?.premise || ""}\nSETTING: ${plan?.setting || ""}\nWORLD: ${plan?.world || ""}\nCONTINUITY FACTS (must stay true): ${continuity}\nCAST: ${JSON.stringify(cast)}\n\nWrite CHAPTER ${number}.\nCHAPTER TITLE: ${chapterTitle}\nWHAT THIS CHAPTER MUST ACHIEVE: ${goal}\nBEATS: ${beats}\n${priorText ? `\nTHE STORY SO FAR (continue from exactly where this ends; never recap it):\n${priorText.slice(-6000)}\n` : "\nThis is the opening chapter. Establish the world, the protagonist and the central tension.\n"}\nWrite approximately ${TARGET_WORDS} words of finished prose. A chapter below ${MIN_WORDS} words is not acceptable; develop the material rather than padding it. Keep it suitable for readers aged 13 and up: no explicit sexual content, no graphic gore, no slurs. Output only the chapter text, with no title, headings or commentary.`;

      let result = await generate(
        { system: WRITER_SYSTEM, prompt: chapterPrompt, maxTokens: 6000, temperature: 0.95 },
        `story-bot:chapter${i + 1}`,
        2000,
      );

      let words = countWords(result.text);
      let rewriteCount = 0;
      let chapterReview: Record<string, unknown> = {};
      let reviewScore: number | null = null;
      let approved = false;
      let reviewError: string | null = null;
      let reviewed = false;

      // -------------------------------------------- word count + review loop
      // Each pass: validate length, review, and revise if either says no.
      // Bounded by MAX_REWRITES so a chapter that will not converge parks
      // instead of consuming the month's budget.
      for (let attempt = 0; attempt <= MAX_REWRITES; attempt++) {
        reviewError = null;
        reviewed = false;

        try {
          const r = await callReview({
            kind: "chapter",
            bot,
            number,
            title: chapterTitle,
            goal,
            continuity,
            prior: priorText.slice(-3000),
            text: result.text,
            word_count: countWords(result.text),
          });
          chapterReview = r.findings || {};
          reviewScore = Number(r.score ?? 0);
          reviewed = true;
        } catch (e) {
          // Not reviewed. The chapter must not be published, whatever else
          // happens in this batch.
          reviewError = (e as Error).message;
          reviewErrors.push(`chapter ${number}: ${reviewError}`);
        }

        const lengthAdequate = words >= MIN_WORDS;
        const qualityOk = reviewed && reviewScore !== null && reviewScore >= 70 && String(chapterReview.verdict || "") === "approve";

        if (lengthAdequate && qualityOk) {
          approved = true;
          break;
        }
        if (attempt === MAX_REWRITES) break;

        // ------------------------------------------------------ revise once
        const notes: string[] = [];
        if (!lengthAdequate) {
          notes.push(
            `The chapter is ${words} words and must be at least ${MIN_WORDS}, aiming for ${TARGET_WORDS}. `
            + "Extend it with developed scenes, not padding. Do not summarise what is already written.",
          );
        }
        const problems = Array.isArray(chapterReview.problems)
          ? (chapterReview.problems as Record<string, unknown>[])
          : [];
        for (const p of problems.slice(0, 8)) {
          notes.push(`- ${String(p.issue || "")} (fix: ${String(p.fix || "")})`);
        }
        if (reviewError) {
          notes.push("An automated review of this chapter could not be completed; address any obvious weaknesses.");
        }

        const revisionPrompt = `Revise this chapter of a novel in progress.

CHAPTER ${number} OF THE NOVEL
CHAPTER TITLE: ${chapterTitle}
WHAT THIS CHAPTER MUST ACHIEVE: ${goal}
CONTINUITY FACTS (must stay true): ${continuity}
${priorText ? `\nTHE STORY SO FAR (for continuity; do not recap it):\n${priorText.slice(-4000)}\n` : ""}
CURRENT DRAFT (${words} words):
<chapter>
${result.text.slice(0, 24000)}
</chapter>

THE EDITOR'S NOTES TO ADDRESS:
${notes.join("\n")}

Return the complete revised chapter, aiming for ${TARGET_WORDS} words and at least ${MIN_WORDS}. `
          + "Preserve what the notes did not ask you to change. Output only the prose.";

        result = await generate(
          { system: REVISION_SYSTEM, prompt: revisionPrompt, maxTokens: 6000, temperature: 0.85 },
          `story-bot:chapter${i + 1}:rewrite${attempt + 1}`,
          2000,
        );
        words = countWords(result.text);
        rewriteCount++;
      }

      // --------------------------------------------------------- save it
      const { data: inserted, error: chErr } = await admin
        .from("story_chapters")
        .insert({
          story_id: storyId,
          chapter_number: number,
          title: chapterTitle,
          body: result.text,
          status: "complete",
          bot_id: bot,
          review: chapterReview,
          approved,
          reviewed_at: reviewed ? new Date().toISOString() : null,
          approved_at: approved ? new Date().toISOString() : null,
          review_score: reviewScore,
          review_error: reviewError,
          word_count: words,
          writer_bot: bot,
          reviewer_bots: reviewed ? ["gemini"] : [],
          rewrite_count: rewriteCount,
        })
        .select("id")
        .single();
      if (chErr) throw new Error(`Could not save chapter ${number}: ` + chErr.message);

      chapterIds.push(inserted.id);

      // First machine draft, preserved. Later edits append further versions via
      // the archive trigger rather than overwriting this one.
      await admin.from("story_chapter_versions").insert({
        chapter_id: inserted.id,
        version_number: 1,
        title: chapterTitle,
        body: result.text,
        reason: `bot-draft:${bot}`,
      });

      priorText += `\n\n${result.text}`;
      written.push({
        number,
        words,
        provider: result.provider,
        approved,
        rewrites: rewriteCount,
        reviewScore,
      });

      await admin
        .from("bot_batches")
        .update({ chapters_written: written.length })
        .eq("batch_id", batch.batch_id);
    }

    // ------------------------------------------------------ second-bot review
    // The OTHER genre's bot reads the batch for continuity, dialogue, pacing
    // and quality. This pass runs on the free provider chain, so it works even
    // when the Gemini budget is tight.
    const batchText = [priorText, ...written.map(() => "")].join("");
    const { data: batchChapters } = await admin
      .from("story_chapters")
      .select("chapter_number, body")
      .eq("story_id", storyId)
      .in("chapter_number", written.map((w) => w.number));
    const reviewBatchText = (batchChapters || [])
      .sort((a, b) => Number(a.chapter_number) - Number(b.chapter_number))
      .map((c) => String(c.body || ""))
      .join("\n\n");

    let continuityReview: Record<string, unknown> = {};
    let continuityBlocking: unknown[] = [];
    let continuityRan = false;
    const partner = REVIEW_PARTNER[bot];
    try {
      const r = await callReview({
        kind: "continuity",
        reviewer_bot: partner,
        bot,
        title,
        genre: spec.genre,
        cast,
        continuity,
        batch_text: reviewBatchText,
      });
      continuityReview = r.findings || {};
      continuityBlocking = Array.isArray(r.blocking) ? r.blocking : [];
      continuityRan = true;
    } catch (e) {
      reviewErrors.push(`continuity pass: ${(e as Error).message}`);
    }

    // ------------------------------------------------ creative director pass
    // Gemini checks the batch as a whole for plot holes, repetition, character
    // development and consistency, and returns approved improvements.
    let directorReview: Record<string, unknown> = {};
    let approvedImprovements: Record<string, unknown>[] = [];
    let directorRan = false;
    try {
      const r = await callReview({
        kind: "creative-director",
        bot,
        title,
        genre: spec.genre,
        plan,
        cast,
        batch_text: reviewBatchText,
      });
      directorReview = r.findings || {};
      approvedImprovements = Array.isArray(directorReview.approved_improvements)
        ? (directorReview.approved_improvements as Record<string, unknown>[])
        : [];
      directorRan = true;
    } catch (e) {
      reviewErrors.push(`creative director pass: ${(e as Error).message}`);
    }

    await admin
      .from("bot_batches")
      .update({
        review_state: directorRan && continuityRan ? "reviewed" : "partial",
        provider: written[0]?.provider || null,
        cost_cents_actual: (await monthSpendCents()) - spent,
      })
      .eq("batch_id", batch.batch_id);

    // ---------------------------------------------- apply approved improvements
    // The creative director's high-priority improvements are applied by the
    // writer, then re-reviewed. Anything that still fails parks the batch.
    let appliedImprovements = 0;
    if (directorRan && approvedImprovements.length) {
      const byChapter = new Map<number, Record<string, unknown>[]>();
      for (const imp of approvedImprovements) {
        const n = Number(imp.chapter || 0);
        if (!n) continue;
        if (!byChapter.has(n)) byChapter.set(n, []);
        byChapter.get(n)!.push(imp);
      }

      for (const [chapterNumber, improvements] of byChapter) {
        const target = written.find((w) => w.number === chapterNumber);
        if (!target) continue;

        const { data: row } = await admin
          .from("story_chapters")
          .select("id, body, title, approved")
          .eq("story_id", storyId)
          .eq("chapter_number", chapterNumber)
          .single();
        if (!row) continue;

        const changed = improvements.filter((i) => String(i.change || "").trim().length > 0);
        if (!changed.length) continue;

        const improvePrompt = `Apply the approved improvements to this chapter.

CHAPTER ${chapterNumber}: ${row.title}

CURRENT TEXT:
<chapter>
${String(row.body || "").slice(0, 24000)}
</chapter>

APPROVED IMPROVEMENTS (apply all of them):
${changed.map((i) => `- TARGET: ${String(i.target || "")}\n  CHANGE: ${String(i.change || "")}`).join("\n")}

Return the complete revised chapter with the improvements applied and everything else preserved. `
          + "Output only the prose.";

        const revised = await generate(
          { system: REVISION_SYSTEM, prompt: improvePrompt, maxTokens: 6000, temperature: 0.8 },
          `story-bot:chapter${chapterNumber}:director`,
          2000,
        );

        const newWords = countWords(revised.text);

        // Re-review after applying improvements. An improvement pass that broke
        // the chapter must not slip through on the strength of the first review.
        let reReview: Record<string, unknown> = {};
        let reScore: number | null = null;
        let reApproved = false;
        let reError: string | null = null;
        let reReviewed = false;
        try {
          const r = await callReview({
            kind: "chapter",
            bot,
            number: chapterNumber,
            title: row.title,
            goal: String((planChapters[chapterNumber - 1] || {}).goal || ""),
            continuity,
            prior: "",
            text: revised.text,
            word_count: newWords,
          });
          reReview = r.findings || {};
          reScore = Number(r.score ?? 0);
          reReviewed = true;
          reApproved = reScore >= 70 && String(reReview.verdict || "") === "approve" && newWords >= MIN_WORDS;
        } catch (e) {
          reError = (e as Error).message;
          reviewErrors.push(`chapter ${chapterNumber} re-review: ${reError}`);
        }

        // The update archives the prior body first, via the trigger, so the
        // version before improvements is never lost.
        await admin
          .from("story_chapters")
          .update({
            body: revised.text,
            word_count: newWords,
            review: reReview,
            approved: reApproved,
            reviewed_at: reReviewed ? new Date().toISOString() : null,
            approved_at: reApproved ? new Date().toISOString() : null,
            review_score: reScore,
            review_error: reError,
            reviewer_bots: reReviewed ? ["gemini", partner] : [partner],
          })
          .eq("id", row.id);

        if (reApproved) {
          appliedImprovements++;
          target.approved = true;
          target.words = newWords;
        } else {
          target.approved = false;
          if (reError) reviewErrors.push(`chapter ${chapterNumber}: improvements applied then re-review failed`);
        }
      }
    }

    // ------------------------------------------------ final gate + publish
    const approvedCount = written.filter((w) => w.approved).length;

    await admin
      .from("bot_batches")
      .update({
        chapters_approved: approvedCount,
        status: approvedCount === written.length && written.length > 0 ? "approved" : "partially_written",
      })
      .eq("batch_id", batch.batch_id);

    // The gate reads chapter state in the database rather than trusting this
    // function's own bookkeeping. If anything above was wrong, it refuses here.
    const { data: gateResult, error: gateErr } = await admin.rpc("sv_publish_story_if_approved", {
      p_story_id: storyId,
    });
    if (gateErr) throw new Error("Publish gate failed: " + gateErr.message);

    const published = Boolean((gateResult as Record<string, unknown>)?.published);

    if (!published) {
      const reasons = ((gateResult as Record<string, unknown>)?.gate as Record<string, unknown>)?.reasons || [];
      const reason = `not published: ${JSON.stringify(reasons)}${reviewErrors.length ? " | " + reviewErrors.join("; ") : ""}`;
      await parkBatch(batch.batch_id, reason.slice(0, 2000), {
        review_state: "blocked",
        blocked_reason: reason.slice(0, 2000),
      });
    } else {
      await admin
        .from("bot_batches")
        .update({ status: "published", review_state: "reviewed", blocked_reason: null })
        .eq("batch_id", batch.batch_id);
    }

    // --------------------------------------------------- canonical novel sync
    if (!novel?.novel_id) throw new Error("Chapter persistence stopped: no linked novel_id exists.");
    const { data: allLegacyChapters, error: allLegacyErr } = await admin
      .from("story_chapters")
      .select("chapter_number, title, body, word_count")
      .eq("story_id", storyId)
      .order("chapter_number", { ascending: true });
    if (allLegacyErr) throw new Error("Could not read completed story chapters: " + allLegacyErr.message);
    const canonicalChapters = [];
    for (const chapter of allLegacyChapters || []) {
      const content = String(chapter.body || "").trim();
      if (!content) continue;
      const chapterIndex = Number(chapter.chapter_number);
      canonicalChapters.push({
        novel_id: novel.novel_id,
        chapter_index: chapterIndex,
        title: String(chapter.title || ("Chapter " + chapterIndex)),
        content,
        word_count: Number(chapter.word_count) || content.split(/\s+/).filter(Boolean).length,
        content_hash: await sha256(content),
      });
    }
    if (!canonicalChapters.length) throw new Error("No non-empty chapters were available to sync.");
    const { error: canonicalWriteErr } = await admin
      .from("novel_chapters")
      .upsert(canonicalChapters, { onConflict: "novel_id,chapter_index" });
    if (canonicalWriteErr) throw new Error("Could not save canonical novel chapters: " + canonicalWriteErr.message);

    const { data: savedChapters, error: savedReadErr } = await admin
      .from("novel_chapters")
      .select("chapter_index, title, content")
      .eq("novel_id", novel.novel_id)
      .order("chapter_index", { ascending: true });
    if (savedReadErr) throw new Error("Could not verify canonical chapters: " + savedReadErr.message);
    const renderedBody = renderChaptersToBody(savedChapters || []);
    if (!renderedBody.trim()) throw new Error("Rendered manuscript was empty after chapter persistence.");

    const { data: existingStory, error: storySyncReadErr } = await admin
      .from("stories")
      .select("original_body")
      .eq("id", storyId)
      .single();
    if (storySyncReadErr) throw new Error("Could not read story before sync: " + storySyncReadErr.message);
    const { error: storySyncErr } = await admin
      .from("stories")
      .update({
        body: renderedBody,
        edited_body: renderedBody,
        original_body: String(existingStory.original_body || "").trim() ? existingStory.original_body : renderedBody,
        story_plan: normalizeStoryPlan(plan, title),
        updated_at: new Date().toISOString(),
      })
      .eq("id", storyId);
    if (storySyncErr) throw new Error("Could not update the story manuscript: " + storySyncErr.message);
    const { error: syncStateErr } = await admin
      .from("novel_story_sync_state")
      .upsert({
        novel_id: novel.novel_id,
        story_id: storyId,
        last_synced_body: renderedBody,
        synced_at: new Date().toISOString(),
      }, { onConflict: "novel_id" });
    if (syncStateErr) throw new Error("Could not update novel/story sync state: " + syncStateErr.message);

    // ------------------------------------------------- novel bookkeeping
    if (novel) {
      const totalChapters = startNumber - 1 + written.length;
      const finished = totalChapters >= NOVEL_LENGTH_CHAPTERS;
      await admin
        .from("novels")
        .update({
          last_batch_id: batch.batch_id,
          last_written_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
          status: published ? "published" : "reviewing",
          status_detail: published ? "published" : "awaiting review",
          abandoned: finished,
        })
        .eq("novel_id", novel.novel_id);
    }

    const spentAfter = await monthSpendCents();
    return json({
      bot,
      batch_id: batch.batch_id,
      window_key: key,
      novel_id: novel?.novel_id ?? null,
      continued: Boolean(continuable),
      chapters: written,
      chapters_approved: approvedCount,
      improvements_applied: appliedImprovements,
      continuity_review: continuityRan,
      creative_director: directorRan,
      published,
      review_errors: reviewErrors,
      month_spend_cents: spentAfter,
      month_budget_cents: MONTHLY_BUDGET_CENTS,
    });
  } catch (e) {
    const err = e as Error;
    console.error("story-bot failed:", err.message);

    // A failed run parks its batch with the reason, so a retry is possible and
    // the failure is visible. It never leaves a batch in 'running' forever.
    if (batchId) {
      try {
        const isBudget = err instanceof BudgetExceeded;
        await parkBatch(batchId, (isBudget ? "budget: " : "") + err.message);
      } catch (inner) {
        console.error("could not park batch:", (inner as Error).message);
      }
    }
    return json({ error: err.message, batch_id: batchId }, 500);
  }
});
