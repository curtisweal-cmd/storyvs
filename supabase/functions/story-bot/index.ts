// StoryVerse automated writing bot.
//
// Writes one novel with THREE chapters per run, for one genre:
//   dark-fantasy  or  romance
//
// Writes into the same tables the Writing Studio uses, so the result appears in
// both the Studio and the Library with no extra wiring:
//   stories          - the book record
//   story_sections   - the plan (planner, characters, plot, world, continuity)
//   story_chapters   - the three chapters
//
// The old 20-hour self-limit is gone: the schedule decides cadence, and a guard
// that contradicted it meant three of every four runs did nothing.
//
// Called by pg_cron with BOT_SCHEDULE_TOKEN. Never by a browser.

import { admin, env, json, generate, BudgetExceeded, monthSpendCents, MONTHLY_BUDGET_CENTS } from "../_shared/ai.ts";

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

const WRITER_SYSTEM =
  "You are a prize-calibre novelist writing original long-form fiction for StoryVerse, a reading community. "
  + "You write vivid, well-paced prose with a distinct human voice, grounded sensory detail, subtext in dialogue, "
  + "and characters with agency. You never copy or retell an existing book, film, show or game, and you never use "
  + "real people. You never explain shared knowledge between characters or write interchangeable polished speeches. "
  + "Output only the requested prose, with no notes, headings or commentary.";

const PLANNER_SYSTEM =
  "You are a story architect. You return only valid JSON, with no markdown fences and no commentary. "
  + "Every field must be specific to the premise you are given rather than generic.";

const REVIEW_SYSTEM =
  "You are a rigorous developmental editor. You return only valid JSON, with no markdown fences and no commentary. "
  + "You are honest: if the work is weak, you say so specifically and constructively. You never invent praise.";

async function callReview(payload: Record<string, unknown>) {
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
  if (!r.ok) throw new Error(`reviewer ${r.status}: ${data?.error || "error"}`);
  return data as { findings?: Record<string, unknown>; score?: number; verdict?: string; error?: string };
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
 * The previous version assumed an `admins` table with `user_id` and `added_at`.
 * That shape was never verified against the hosted project, so this probes
 * instead: it reads one row and picks whichever column holds a user id, and
 * reports clearly rather than crashing if it cannot find one.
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

Deno.serve(async (req) => {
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
    const { data: batch, error: batchErr } = await admin
      .from("bot_batches")
      .insert({ bot_id: bot, status: "running", chapters_planned: 3 })
      .select("batch_id")
      .single();
    if (batchErr) throw new Error("Could not open a batch record: " + batchErr.message);

    // Avoid repeating recent premises for this bot.
    const { data: past } = await admin
      .from("stories")
      .select("title")
      .eq("ai_generated", true)
      .eq("genre", spec.genre)
      .order("created_at", { ascending: false })
      .limit(25);
    const usedTitles = (past || []).map((r) => r.title).filter(Boolean);

    // ----------------------------------------------------------- plan
    const planPrompt = `Plan an original ${spec.brief}

Return ONLY this JSON shape:
{
  "title": "<working title, under 90 characters>",
  "blurb": "<one enticing sentence for the library listing>",
  "premise": "<what happens, in two or three sentences>",
  "setting": "<where and when, with one concrete detail that matters>",
  "hero": "<who they are, what they want, what stands in the way>",
  "characters": [{"name": "<full name>", "role": "<their function in the story>", "want": "<what they want>"}],
  "chapters": [
    {"number": 1, "title": "<chapter title>", "goal": "<what this chapter must achieve>", "beats": "<three or four beats, comma separated>"},
    {"number": 2, "title": "<chapter title>", "goal": "<what this chapter must achieve>", "beats": "<three or four beats, comma separated>"},
    {"number": 3, "title": "<chapter title>", "goal": "<what this chapter must achieve>", "beats": "<three or four beats, comma separated>"}
  ],
  "world": "<the rules of this world or the social world of the romance, in three or four sentences>",
  "continuity": "<facts that must stay true across all three chapters>"
}

Give every character a fresh, fitting name. Avoid overused names such as Elara, Kael, Lyra, Aria, Seraphina, Elias, Finn, Luna, Zara, Mira, Jax and Sarah Chen.${usedTitles.length ? "\nDo not reuse any of these titles or their plots: " + usedTitles.join("; ") : ""}`;

    const planResult = await generate(
      { system: PLANNER_SYSTEM, prompt: planPrompt, maxTokens: 4000, temperature: 0.95 },
      "story-bot:plan",
      400,
    );
    const plan = parseJson(planResult.text);

    const title = String(plan.title || "Untitled").slice(0, 190);
    const blurb = String(plan.blurb || "").slice(0, 1900);
    const chapterPlan = Array.isArray(plan.chapters) ? (plan.chapters as Record<string, unknown>[]) : [];
    if (chapterPlan.length < 3) {
      throw new Error(`Planner returned ${chapterPlan.length} chapters, expected 3.`);
    }

    // ------------------------------------------------------- story row
    const { data: story, error: storyErr } = await admin
      .from("stories")
      .insert({
        user_id: owner,
        author: `${spec.label} Bot`,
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

    const storyId = story.id;

    // ----------------------------------------------------- plan sections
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

    const { data: novel, error: novelErr } = await admin
      .from("novels")
      .insert({ story_id: storyId, user_id: owner, title, genre: spec.genre, status: "draft" })
      .select("novel_id")
      .single();
    if (novelErr) console.warn("novel record failed:", novelErr.message);

    if (novel?.novel_id) {
      await admin.from("bot_batches").update({ novel_id: novel.novel_id }).eq("batch_id", batch.batch_id);
    }

    // ---------------------------------------------------- review the plan
    let planReview: Record<string, unknown> = {};
    try {
      const r = await callReview({ kind: "plan", bot, plan });
      planReview = r.findings || {};
    } catch (e) {
      console.warn("plan review failed:", (e as Error).message);
    }

    // --------------------------------------------------------- chapters
    const written: { number: number; chars: number; provider: string; approved: boolean }[] = [];
    let priorText = "";

    for (let i = 0; i < 3; i++) {
      const c = chapterPlan[i] || {};
      const number = i + 1;

      const chapterPrompt = `${spec.brief}

NOVEL TITLE: ${title}
PREMISE: ${plan.premise}
SETTING: ${plan.setting}
WORLD: ${plan.world}
CONTINUITY FACTS (must stay true): ${plan.continuity}
CAST: ${JSON.stringify(plan.characters || [])}

Write CHAPTER ${number} of 3.
CHAPTER TITLE: ${c.title || `Chapter ${number}`}
WHAT THIS CHAPTER MUST ACHIEVE: ${c.goal || ""}
BEATS: ${c.beats || ""}
${priorText ? `\nTHE STORY SO FAR (continue from exactly where this ends; never recap it):\n${priorText.slice(-6000)}\n` : "\nThis is the opening chapter. Establish the world, the protagonist and the central tension.\n"}
Write approximately 1,800 words of finished prose. Keep it suitable for readers aged 13 and up: no explicit sexual content, no graphic gore, no slurs. Output only the chapter text, with no title, headings or commentary.`;

      const result = await generate(
        { system: WRITER_SYSTEM, prompt: chapterPrompt, maxTokens: 6000, temperature: 0.95 },
        `story-bot:chapter${number}`,
        2000,
      );

      // ------------------------------------------------- review chapter
      let review: Record<string, unknown> = {};
      let approved = false;
      try {
        const r = await callReview({
          kind: "chapter",
          bot,
          number,
          goal: c.goal || "",
          continuity: plan.continuity || "",
          prior: priorText.slice(-3000),
          text: result.text,
        });
        review = r.findings || {};
        // The reviewer approves its own output against a threshold. A human can
        // override afterwards; nothing here is unrecoverable, because the prior
        // text stays in story_chapter_versions.
        approved = Number(r.score ?? 0) >= 70 && String(r.verdict || "") === "approve";
      } catch (e) {
        console.warn(`chapter ${number} review failed:`, (e as Error).message);
      }

      const { data: inserted, error: chErr } = await admin
        .from("story_chapters")
        .insert({
          story_id: storyId,
          chapter_number: number,
          title: String(c.title || `Chapter ${number}`),
          body: result.text,
          status: "complete",
          bot_id: bot,
          review,
          approved,
        })
        .select("id")
        .single();
      if (chErr) throw new Error(`Could not save chapter ${number}: ` + chErr.message);

      // Preserve the first machine draft so nothing is unrecoverable.
      await admin.from("story_chapter_versions").insert({
        chapter_id: inserted.id,
        version_number: 1,
        title: String(c.title || `Chapter ${number}`),
        body: result.text,
        reason: `bot-draft:${bot}`,
      });

      priorText += `\n\n${result.text}`;
      written.push({ number, chars: result.text.length, provider: result.provider, approved });
    }

    // -------------------------------------------------- publish + finish
    const { data: full } = await admin
      .from("story_chapters")
      .select("body")
      .eq("story_id", storyId)
      .order("chapter_number");
    const assembled = (full || []).map((r) => r.body).join("\n\n");
    await admin
      .from("stories")
      .update({ published: true, body: assembled, edited_body: assembled })
      .eq("id", storyId);

    if (novel?.novel_id) {
      await admin.from("novels").update({ status: "published", updated_at: new Date().toISOString() }).eq("novel_id", novel.novel_id);
    }

    await admin
      .from("bot_batches")
      .update({
        status: "written",
        chapters_written: written.length,
        provider: written[0]?.provider || null,
        finished_at: new Date().toISOString(),
      })
      .eq("batch_id", batch.batch_id);

    const spentAfter = await monthSpendCents();
    return json({
      bot,
      batch_id: batch.batch_id,
      story_id: storyId,
      title,
      chapters: written,
      plan_review: planReview,
      spent_cents: spentAfter,
      budget_cents: MONTHLY_BUDGET_CENTS,
    });
  } catch (e) {
    const err = e as Error;
    if (err instanceof BudgetExceeded) {
      return json({ skipped: "budget", note: err.message }, 200);
    }
    console.error("story-bot failed:", err.message);
    return json({ error: err.message }, 500);
  }
});
