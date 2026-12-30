// The owner's decision on single chapters, wherever the bots had got to with the batch.
// A finished chapter can be approved, turned down or edited while its batch is paused, set aside or waiting for approval.
//
// The first approval or turn down ends the bots' work on that batch: what is left of it becomes an ordinary batch that
// waits for the owner, so no timer or worker picks it up again. An edit alone does not end it.
//
// Approved chapters go into the story through approve_story_bot_batch, on a small batch of their own. That is one database
// step: the story and the record of it are saved together or not at all. If this worker dies straight after, the next try
// finds that record and carries on from it, so a chapter is never added twice. Nothing here publishes or deletes.

import { mergeStoryPlan, plainText } from "./story-context.ts";
import { withoutEditMarks } from "./craft.ts";
import { botLabel } from "./writers.ts";

type Row = Record<string, unknown>;
type Chapter = { number: number; title: string; body: string };
type Decided = { number: number; title: string; body?: string; decision: "approved" | "turned_down"; at: string };
type Answer = { status: number; body: Row };
// deno-lint-ignore no-explicit-any
type Db = any;

/** The most chapters one tap can approve. */
export const MOST_AT_ONCE = 10;
const BOOK_CHAPTERS = 12;
/** What a book's record says once its last chapter is approved. */
export const FINISHED_BOOK = "Finished";
const SIDE = "approve:";
export const isApprovalRecord = (key: unknown) => String(key || "").startsWith(SIDE);

class No extends Error {
  status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}
const list = (value: unknown) => (Array.isArray(value) ? value : []) as Row[];
const object = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value : {}) as Row;
const count = (text: string) => (text.trim() ? text.trim().split(/\s+/).length : 0);
const chapters = (numbers: number[]) => numbers.length === 1 ? `Chapter ${numbers[0]}` : `Chapters ${numbers.slice(0, -1).join(", ")} and ${numbers[numbers.length - 1]}`;

/**
 * How many chapters a book has. A heading may stand on its own line, or run on after the last sentence as it does in
 * text that was pasted in. A chapter with a number lower than the one before it was numbered wrongly, and is the next one.
 */
export function lastChapterIn(body: string): number {
  const own = [...body.matchAll(/^[ \t#*—–-]*(?:Chapter\s+(\d+)|(\d+)\s*[—–-])/gim)];
  const runOn = [...body.matchAll(/[.!?…]["'”’)]*[ \t]+(?:[Cc]hapter|CHAPTER)[ \t]+(\d+)[ \t]*(?=$|[\p{Lu}“"])/gmu)];
  const found = [...own, ...runOn].map((match) => ({ at: match.index ?? 0, number: Number(match[1] || match[2]) || 0 }))
    .filter((heading) => heading.number > 0).sort((a, b) => a.at - b.at);
  return found.reduce((last, heading) => heading.number < last ? last + 1 : heading.number, 0);
}

/** A chapter as it goes into the story: its own title line and the bots' repair marks are taken out, because the heading is put on here. */
export function chapterText(chapter: { title?: unknown; body?: unknown }): { title: string; body: string } {
  const lines = withoutEditMarks(String(chapter.body || "")).trim().split("\n"), bare = (line: unknown) => String(line || "").replace(/[*#]/g, "").trim();
  let title = bare(chapter.title);
  const heading = bare(lines[0]).length < 120 && bare(lines[0]).match(/^chapter\s+\d+\s*(?:[:.–—-]\s*(.*))?$/i);
  if (heading && lines.slice(1).join("").trim()) {
    lines.shift();
    if (heading[1]) title ||= heading[1];
    else if (lines[0]?.trim() && bare(lines[0]).length < 80 && !lines[1]?.trim() && lines.slice(1).join("").trim()) title = bare(lines.shift()) || title;
  }
  return { title, body: lines.join("\n").trim() };
}

/** Whole copies of the story, one for each added chapter. The database takes three at most, so the last three are kept. */
function versionsOf(body: string, title: string, plan: Row, added: Chapter[]): { title: string; body: string }[] {
  const template = String(plan.chapterHeading || "Chapter 1");
  let whole = body;
  return added.map((chapter) => {
    const text = chapterText(chapter), name = /\d+/.test(template) ? template.replace(/\d+/, String(chapter.number)) : `Chapter ${chapter.number}`;
    const heading = text.title ? `${name} — ${text.title}` : name;
    whole = (whole ? whole + "\n\n" : "") + heading + "\n\n" + text.body;
    return { title: `${title} · ${heading}`, body: whole };
  }).slice(-3);
}

/** One shape for a batch the bots stopped part way and for one that already waits for the owner. */
function open(row: Row, owner: string) {
  const state = object(row.working_state), held = state.stage === "awaiting_approval" || state.stage === "decided";
  const own = (chapter: Row): Chapter => ({ number: Number(chapter.number), title: String(chapter.title || ""), body: String(chapter.body || "") });
  if (held) {
    const decided = list(state.decided) as unknown as Decided[], left = list(state.chapters).map(own);
    // Turned down as a whole batch: the same as every chapter turned down one by one.
    if (row.review_state === "owner_rejected" && left.length) {
      return { state: { ...state, stage: "awaiting_approval" } as Row, left: [], decided: [...decided, ...left.map((c) => ({ ...c, decision: "turned_down" as const, at: String(row.finished_at || "") }))] };
    }
    return { state: { ...state, stage: "awaiting_approval" } as Row, left, decided };
  }
  const written = list(state.written), context = object(state.context), plan = object(state.plan);
  const draft = String(state.draft || state.best_draft || "").trim(), story = state.story_id ?? null, before = String(state.existing_body || "");
  return {
    left: written.map(own), decided: [] as Decided[],
    state: {
      stage: "awaiting_approval", owner_pick: state.owner_pick ?? null, story_id: story, user_id: owner,
      title: String(state.title || "Untitled novel"), genre: String(context.genre || "Other"),
      description: String(state.description || context.description || ""),
      story_plan: mergeStoryPlan(plan, {
        ...context, premise: String(plan.premise || context.description || ""), world: plainText(plan.world),
        continuity: plainText(state.continuity), chapterOutline: list(state.plan_chapters), characterList: list(state.cast),
      }),
      expected_body: before,
      ...(object(state.owner_pick).finish === true && Number(state.end_number) > 0 ? { planned_chapters: Number(state.end_number), ends_book: true } : { planned_chapters: BOOK_CHAPTERS }),
      chapter_writers: Object.fromEntries(written.map((c) => [Number(c.number), String(c.provider || "unknown")])),
      review_summary: {
        needs_attention: ["You decided on these chapters before the bots' last check of the whole batch."],
        chapters: written.map((c) => ({ number: Number(c.number), title: c.title, score: c.reviewScore ?? null, writer: botLabel(c.provider), checker: botLabel(c.checker) })),
      },
      // The unfinished part stays with the batch, so it can still be read.
      unfinished_draft: draft ? { number: Number(state.start_number || lastChapterIn(before) + 1) + written.length, body: draft } : null,
    } as Row,
  };
}
type Open = ReturnType<typeof open>;

/** What the batch's record says after a decision. */
function closed(now: Open, story: { id: number | null; body: string }): Row {
  const left = [...now.left].sort((a, b) => a.number - b.number), decided = now.decided.sort((a, b) => a.number - b.number);
  const approved = decided.filter((d) => d.decision === "approved"), state = now.state, title = String(state.title || "Untitled novel");
  const working_state = {
    ...state, stage: left.length ? "awaiting_approval" : "decided", story_id: story.id, chapters: left, decided,
    expected_body: left.length ? story.body : "", versions: left.length ? versionsOf(story.body, title, object(state.story_plan), left) : [],
    finished: left.length > 0 && left[left.length - 1].number >= Number(state.planned_chapters || BOOK_CHAPTERS),
  };
  return {
    working_state, locked_until: null, error: null, chapters_approved: approved.length,
    ...(left.length ? { status: "reviewed", review_state: "awaiting_approval", blocked_reason: null, chapters_written: left.length, start_chapter: left[0].number, end_chapter: left[left.length - 1].number }
      : approved.length ? { status: "approved", review_state: "owner_approved", blocked_reason: null, finished_at: new Date().toISOString() }
      : { status: "blocked", review_state: "owner_rejected", blocked_reason: "Rejected by owner", finished_at: new Date().toISOString() }),
  };
}

async function read(query: Promise<{ data: Row | Row[] | null; error: { message: string } | null }>, what: string) {
  const { data, error } = await query;
  if (error) throw new Error(`Could not ${what}: ${error.message}`);
  return data;
}
const readStory = async (db: Db, id: unknown, owner: string) => await read(
  db.from("stories").select("id,title,genre,description,body,story_plan,published").eq("id", Number(id)).eq("user_id", owner).maybeSingle(), "read the story") as Row | null;

/** Chapters that did go in, although an earlier try never got to say so. */
async function settle(db: Db, row: Row, now: Open) {
  const records = await read(db.from("bot_batches").select("batch_id,novel_id,working_state").eq("status", "approved")
    .like("idempotency_key", `${SIDE}${row.batch_id}:%`), "read the earlier approvals") as Row[];
  for (const record of records || []) {
    const numbers = Object.keys(object(object(record.working_state).chapter_writers)).map(Number);
    const missed = [...now.left, ...now.decided.filter((d) => d.decision === "turned_down")].filter((c) => numbers.includes(c.number));
    if (!missed.length) continue;
    const novel = await read(db.from("novels").select("story_id").eq("novel_id", record.novel_id).maybeSingle(), "read the book's record") as Row | null;
    if (!novel?.story_id) continue;
    markApproved(now, missed.map((c) => c.number));
    now.state.story_id = Number(novel.story_id);
  }
}
function markApproved(now: Open, numbers: number[]) {
  const at = new Date().toISOString(), all = [...now.left, ...now.decided].filter((c) => numbers.includes(c.number));
  now.left = now.left.filter((c) => !numbers.includes(c.number));
  now.decided = [...now.decided.filter((d) => !numbers.includes(d.number)), ...all.map((c) => ({ number: c.number, title: chapterText(c).title, decision: "approved" as const, at }))];
}

/** A bot can't have two books with one name, so a second "Ember" becomes "Ember (2)", a third "Ember (3)". */
export async function freeTitle(db: Db, bot: unknown, title: string): Promise<string> {
  const rows = await read(db.from("novels").select("title").eq("bot_id", bot), "check the names of the bot's books") as Row[] | null;
  const used = new Set((rows || []).map((r) => String(r.title)));
  let name = title;
  for (let n = 2; used.has(name); n++) name = `${title} (${n})`;
  return name;
}

/** Adds the chapters to the story, in order, in one database step. */
async function addToStory(db: Db, row: Row, now: Open, owner: string, adding: Chapter[]): Promise<{ id: number; body: string }> {
  const state = now.state, first = adding[0].number, last = adding[adding.length - 1].number;
  let story: Row | null = null;
  if (state.story_id !== null && state.story_id !== undefined) {
    story = await readStory(db, state.story_id, owner);
    if (!story) throw new No("The story these chapters belong to was deleted, so there is nowhere to add them. Their words stay here to read.");
    if (story.published === true) throw new No("This story is published, so nothing can be added to it. Take it off the public Library first, then approve.");
    if (lastChapterIn(String(story.body || "")) >= first) throw new No(`Your story already has a chapter ${first} or a later one, so this one no longer fits. Its words stay here to read.`);
  }
  const body = String(story?.body || ""), title = String(story?.title || state.title), changed = !!story && body !== String(state.expected_body || "");
  const plan = object(state.story_plan), writers = object(state.chapter_writers);
  // A story keeps the name, genre and blurb it has now. If it was changed since the bot read it, it keeps its plan too.
  const record = {
    bot_id: row.bot_id, status: "reviewed", review_state: "awaiting_approval", blocked_reason: null, error: null, locked_until: null,
    start_chapter: first, end_chapter: last, chapters_planned: adding.length, chapters_written: adding.length,
    // Just before the batch it came from, so that one stays the bot's newest.
    started_at: new Date(Date.parse(String(row.started_at)) - 1000).toISOString(),
    idempotency_key: `${SIDE}${row.batch_id}:${first}`,
    working_state: {
      stage: "awaiting_approval", story_id: story ? Number(story.id) : null, user_id: owner, title,
      genre: String(story?.genre || state.genre || "Other"), description: String(story?.description ?? state.description ?? ""),
      story_plan: changed ? object(story?.story_plan) : plan, versions: versionsOf(body, title, plan, adding), expected_body: body,
      chapter_writers: Object.fromEntries(adding.map((c) => [c.number, writers[c.number] || "unknown"])),
      planned_chapters: Number(state.planned_chapters || BOOK_CHAPTERS), finished: last >= Number(state.planned_chapters || BOOK_CHAPTERS),
    },
  };
  if (!story) {
    record.working_state.title = await freeTitle(db, row.bot_id, title);
    if (record.working_state.title !== title) record.working_state.versions = versionsOf(body, record.working_state.title, plan, adding);
  }
  // A try that failed earlier left its record behind. It is used again.
  const old = await read(db.from("bot_batches").select("batch_id").eq("idempotency_key", record.idempotency_key).maybeSingle(), "read the approval record") as Row | null;
  const saved = await read(old ? db.from("bot_batches").update(record).eq("batch_id", old.batch_id).neq("status", "approved").select("batch_id").maybeSingle()
    : db.from("bot_batches").insert(record).select("batch_id").single(), "open the approval record") as Row | null;
  if (!saved) throw new No("This chapter was just decided somewhere else. Refresh and look again.");
  const { data: storyId, error } = await db.rpc("approve_story_bot_batch", { p_batch_id: saved.batch_id });
  if (error) {
    console.error("approve_story_bot_batch:", error.message);
    // Nothing was added. The record is closed, so it does not look like a batch that waits for the owner.
    await db.from("bot_batches").update({ status: "skipped", review_state: "blocked", blocked_reason: "Approval did not go through.", working_state: {} }).eq("batch_id", saved.batch_id).eq("status", "reviewed");
    if (/manuscript changed/.test(error.message)) throw new No("The story changed while this was being added. Nothing was added. Try again.");
    if (/different bot/.test(error.message)) throw new No("This story belongs to the other bot, so this chapter could not be added.");
    if (/novels_bot_title_uniq/.test(error.message)) throw new No("There is already a bot book with this name. Rename that one in your Library first, then approve.");
    throw new Error("The chapter was not added: " + error.message);
  }
  const after = await readStory(db, storyId, owner);
  // The story's own name from here on, so the next chapters use it.
  now.state = { ...state, title: record.working_state.title, ...(changed ? { story_plan: object(story?.story_plan) } : {}) };
  return { id: Number(storyId), body: String(after?.body || "") };
}

/** Approve, turn down or edit chapters. `body.chapters` holds each number with the exact words the owner was shown. */
export async function decideChapters(db: Db, owner: string, body: Row): Promise<Answer> {
  const id = String(body.batch_id || ""), decision = String(body.decision || "");
  const asked = list(body.chapters).map((c) => ({ number: Number(c.number), was: String(c.was ?? "").trim(), text: String(c.body ?? "").trim() })).sort((a, b) => a.number - b.number);
  if (!/^[0-9a-f-]{36}$/i.test(id) || !["approve", "turn_down", "edit"].includes(decision)) return { status: 400, body: { error: "That could not be understood. Refresh and try again." } };
  if (!asked.length || asked.length > MOST_AT_ONCE || (decision === "edit" && asked.length > 1) || asked.some((c, i) => !Number.isInteger(c.number) || c.number === asked[i - 1]?.number)) {
    return { status: 400, body: { error: `Pick 1 to ${MOST_AT_ONCE} chapters.` } };
  }
  let locked = false;
  try {
    const claim = await db.rpc("claim_story_bot_batch", { p_batch_id: id, p_lock_seconds: 60 });
    if (claim.error) throw new Error("Could not hold the batch: " + claim.error.message);
    if (claim.data !== true) throw new No("The bots are working on this right now. Pause them, give it a minute or two, then try again.");
    locked = true;
    const row = await read(db.from("bot_batches").select("batch_id,bot_id,status,review_state,started_at,finished_at,idempotency_key,working_state").eq("batch_id", id).maybeSingle(), "read the batch") as Row | null;
    if (!row || isApprovalRecord(row.idempotency_key)) throw new No("These chapters are no longer here.", 404);
    const state = object(row.working_state);
    if (state.user_id && state.user_id !== owner) throw new No("Only the story owner can decide this.", 403);
    if (row.status === "running") throw new No("The bots are still working on this. Pause them first, then try again.");
    if (!["blocked", "skipped", "reviewed", "approved"].includes(String(row.status))) throw new No("These chapters can't be decided any more. Refresh and look again.");
    const now = open(row, owner), wasWaiting = row.status === "reviewed";
    await settle(db, row, now);

    const done = new Set(now.decided.filter((d) => d.decision === "approved").map((d) => d.number));
    const draft = object(now.state.unfinished_draft);
    const picked: Chapter[] = [];
    for (const { number, was } of asked) {
      if (done.has(number)) { if (decision === "approve") continue; throw new No(`Chapter ${number} is already in your story. Change it there.`); }
      const chapter = now.left.find((c) => c.number === number) || now.decided.find((d) => d.number === number) as Chapter | undefined;
      if (!chapter) throw new No(Number(draft.number) === number ? `Chapter ${number} is not finished, so it can't be approved yet. The bot stopped part way through it.` : `Chapter ${number} is no longer here. Refresh and look again.`);
      if (String(chapter.body || "").trim() !== was) throw new No(`Chapter ${number} changed after you opened it. Refresh, then read it again.`);
      picked.push({ number, title: chapter.title, body: String(chapter.body || "") });
    }

    if (decision === "edit") {
      const text = asked[0].text, number = asked[0].number;
      if (!text) throw new No("The chapter is empty, so it was not saved.");
      if (text.length > 100000) throw new No("That chapter is too long to save.");
      const swap = <T extends { number: number }>(c: T) => (Number(c.number) === number ? { ...c, body: text } : c);
      const held = state.stage === "awaiting_approval" || state.stage === "decided";
      let change: Row;
      if (held) {
        now.left = now.left.map(swap); now.decided = now.decided.map(swap);
        change = { working_state: closed(now, { id: now.state.story_id as number | null, body: String(state.expected_body || "") }).working_state };
        if (row.review_state === "owner_rejected") (change.working_state as Row).decided = now.decided;
      } else change = { working_state: { ...state, written: list(state.written).map((c) => Number(c.number) === number ? { ...c, body: text, words: count(text) } : c) } };
      await read(db.from("bot_batches").update({ ...change, locked_until: null }).eq("batch_id", id).eq("status", row.status).select("batch_id").single(), "save your change");
      return { status: 200, body: { success: true, decision, chapters: [number] } };
    }

    let story: { id: number | null; body: string } = { id: (now.state.story_id ?? null) as number | null, body: "" };
    if (decision === "approve") {
      const most = Math.max(...asked.map((c) => c.number)), skipped = now.left.find((c) => c.number < most && !picked.some((p) => p.number === c.number));
      if (picked.length && skipped) throw new No(`Decide on chapter ${skipped.number} first, so your story stays in order.`);
      if (picked.some((c) => !chapterText(c).body)) throw new No("That chapter is empty, so it was not added.");
      if (picked.length) {
        story = await addToStory(db, row, now, owner, picked);
        now.state.story_id = story.id;
        markApproved(now, picked.map((c) => c.number));
        if (state.ends_book === true || now.state.ends_book === true) {
          // The app shows this book as finished only when its last chapter is in. A miss here loses a label, not a chapter.
          const over = Math.max(...picked.map((c) => c.number)) >= Number(now.state.planned_chapters);
          const mark = over ? await db.from("novels").update({ status_detail: FINISHED_BOOK }).eq("story_id", story.id).eq("user_id", owner).eq("abandoned", true) : null;
          if (mark?.error) console.warn("The book could not be marked as finished:", mark.error.message);
        }
      }
    } else {
      const at = new Date().toISOString(), numbers = picked.map((c) => c.number);
      now.left = now.left.filter((c) => !numbers.includes(c.number));
      now.decided = [...now.decided.filter((d) => !numbers.includes(d.number)), ...picked.map((c) => ({ ...c, decision: "turned_down" as const, at }))];
    }
    if (!story.body && now.state.story_id !== null && now.state.story_id !== undefined) {
      const current = await readStory(db, now.state.story_id, owner);
      story = { id: Number(now.state.story_id), body: String(current?.body || "") };
    }
    await read(db.from("bot_batches").update(closed(now, story)).eq("batch_id", id).select("batch_id").single(), "save your decision");
    locked = false;
    return {
      status: 200, body: {
        success: true, decision, story_id: story.id, story_title: now.state.title, chapters: asked.map((c) => c.number), left: now.left.length,
        // Said only when it is true: the bots had more to do on this batch.
        ended_batch: !wasWaiting && state.stage !== "decided" && state.stage !== "awaiting_approval",
        message: decision === "approve" ? `${chapters(asked.map((c) => c.number))} added to ${now.state.title}. Not published.` : `${chapters(asked.map((c) => c.number))} turned down. The words are kept.`,
      },
    };
  } catch (error) {
    if (error instanceof No) return { status: error.status, body: { error: error.message } };
    console.error("decide:", (error as Error).message);
    return { status: 500, body: { error: "That did not go through. Nothing is lost. Try again in a minute." } };
  } finally {
    if (locked) await db.from("bot_batches").update({ locked_until: null }).eq("batch_id", id);
  }
}
