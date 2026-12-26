// Live writing: two bots take turns writing one private story, a chapter each, while its author reads, edits, pauses and stops.
//
// The browser calls this with the author's sign-in. The timer calls it with BOT_SCHEDULE_TOKEN and one run id, and each call does
// one step: one AI job, saved before the run is let go. Every write goes through a database function that checks the lease, the
// chapter's version and whether the author has it open, so a late or doubled step can never write over anyone.
// Nothing is ever published from here. BOT_LIVE_ENABLED must be "true" before anything starts or moves.
import {
  admin, BotsPaused, countWords, droppedBots, env, generate, hasKey, json as plainJson, workerTimeLeftMs, type Rest,
} from "../_shared/ai.ts";
import { applyEdits, CHAPTER_TARGET, CRAFT_GUIDE, EDIT_FORMAT, PLAN_GUIDE, withoutTitle } from "../_shared/craft.ts";
import { botLabel, FIRST_WRITER, LAST_WRITERS, team } from "../_shared/writers.ts";
import { getConfig } from "../_shared/config/chapterLengthConfig.ts";
import chapterLengthConfig from "../_shared/config/chapter-length.config.json" with { type: "json" };
import { buildPromptContext, DEFAULT_FORMAT, normalizeStoryContext, plainText, type StoryContext } from "../_shared/story-context.ts";
import { cleanWheelSettings, wheelGuidanceBlock, withRules, type WheelSettings } from "../_shared/writing-rules.ts";
import { splitStory } from "./split.ts";

type Row = Record<string, unknown>;
type Run = {
  run_id: string; story_id: number; user_id: string; title: string; status: string; status_reason: string | null;
  writer_a: string; writer_b: string; planned_chapters: number; words: number; wheel: WheelSettings | null; facts: Row;
  paid_daily_cents: number; step: Step | null; rest: Rest; lease: string; busy_count: number; written: number; turn: number;
  replan: boolean; owner_edit_seq: number; next_step_at: string;
};
type Section = {
  id: number; position: number; number: number | null; title: string; gap: string; raw: string; version: number; state: string;
  held_at: string | null; owner_touched: boolean; counted: boolean; fix_asked: boolean; goal: string; beats: string; writer_bots: string[];
  checker_bot: string | null; score: number | null; flags: Row; summary: string | null; summary_version: number | null; change_note: string | null;
};
/** The work on its way, kept with the run so the next step can carry on with it. */
type Step = {
  stage: "check" | "repair" | "plan" | "plan_check"; seq: number;
  section_id?: number; version?: number; raw?: string; base?: string; writers?: string[]; repairs?: number; notes?: string; why?: string;
  best?: { raw: string; score: number; checker: string; writers: string[]; why: string } | null;
  plan?: Row; planner?: string; tries?: number;
};

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200): Response => {
  const response = plainJson(body, status);
  for (const [name, value] of Object.entries(cors)) response.headers.set(name, value);
  return response;
};

const LENGTH = getConfig(chapterLengthConfig).bot_production;
if (!LENGTH?.target_words || !LENGTH.accept_min || !LENGTH.accept_max) throw new Error("chapter-length config is missing bot_production values.");
const { target_words: DEFAULT_WORDS, accept_min: MIN_WORDS, accept_max: MAX_WORDS } = LENGTH;
const WRITER_MAX_TOKENS = Math.max(8000, Math.ceil(MAX_WORDS * 1.6));
const PROSE_TIME = { budgetMs: 135000, attemptMs: 105000 };
const REPAIRS = 1, PLAN_TRIES = 3, PLAN_PASS = 70, PLAN_AHEAD = 5, MAX_FAILED = 20, MAX_MARKED = 3;
/** Everyone shares the same free AI, so other writers ask for shorter runs and take turns. */
const OWNER_MAX_CHAPTERS = 100, GUEST_MAX_CHAPTERS = 10, GUEST_RUNS_AT_ONCE = Number(env("BOT_LIVE_GUEST_RUNS") || 3);
const OWNER_DAY_CENTS = 100;

const BRIEF = "Every scene has real stakes and choices that cost something. No explicit sexual content and no gore for its own sake.";
const WRITER_SYSTEM = withRules("You are a novelist writing original long-form fiction for StoryVerse. Your books are loved for their people, "
  + "their humour and their plain, exact sentences. Never copy or retell an existing work. Output only finished prose, "
  + "with no title, notes or commentary.\n\n" + CRAFT_GUIDE);
const EDIT_SYSTEM = withRules("You are a novelist fixing a chapter to an editor's notes, passage by passage. Return only the edits, in the format you are given.\n\n" + CRAFT_GUIDE);
const PLANNER_SYSTEM = withRules("You are a story architect. Return only valid JSON, with no markdown fences or commentary. "
  + "Every field must be specific to the premise rather than generic.\n\n" + PLAN_GUIDE);
const RECORD_SYSTEM = "You keep the record of a novel for its writers. You state only what the chapters say. You return only one valid JSON object, with no markdown fences or commentary.";

// ---------------------------------------------------------------- who may do what
const switchedOn = () => env("BOT_LIVE_ENABLED") === "true";
const forEveryone = () => env("BOT_LIVE_AUDIENCE") === "everyone";
/** The owner is the one admins row. With none or two, nobody is the owner. */
async function ownerId(): Promise<string | null> {
  const { data, error } = await admin.from("admins").select("user_id").limit(2);
  if (error) throw new Error("Could not read the admins table: " + error.message);
  return data?.length === 1 ? String(data[0].user_id) : null;
}
async function mayUse(user: string): Promise<{ allowed: boolean; owner: boolean }> {
  const owner = user === await ownerId();
  return { owner, allowed: owner || forEveryone() };
}
/** Something the person can read and act on. Everything else is a fault, logged here and not shown. */
class Told extends Error {}
class NotReady extends Told {
  constructor() { super("Live writing is not set up yet. The database update has to be run first."); }
}
type Failure = { message: string; code?: string };
const missing = (e: Failure) => ["42P01", "PGRST205", "PGRST202"].includes(String(e.code));
function check(error: Failure | null): void {
  if (!error) return;
  if (missing(error)) throw new NotReady();
  // P0001 is a message the database functions wrote for the person.
  if (error.code === "P0001") throw new Told(error.message);
  throw new Error(error.message);
}
// deno-lint-ignore no-explicit-any
async function rpc(name: string, args: Row): Promise<any> {
  const { data, error } = await admin.rpc(name, args);
  check(error);
  return data;
}

// ---------------------------------------------------------------- the author's side
const text = (value: unknown, max: number) => String(value ?? "").trim().slice(0, max);
const whole = (value: unknown, low: number, high: number, other: number) => {
  const n = Math.round(Number(value));
  return Number.isFinite(n) && n >= low && n <= high ? n : other;
};

async function writersNow() {
  const all = team(await droppedBots()).filter(hasKey);
  const good = all.filter((w) => !LAST_WRITERS.includes(w.id));
  const first = good.find((w) => w.id === FIRST_WRITER) || good[0] || all[0];
  // The second writer comes from another service where it can, so one service being out does not stop both.
  const second = good.find((w) => w !== first && w.service !== first?.service) || all.find((w) => w !== first);
  return { all, first, second };
}

async function access(user: string) {
  const { allowed, owner } = await mayUse(user);
  const { error } = await admin.from("bot_runs").select("run_id").limit(1);
  if (error && !missing(error)) check(error);
  const { all, first, second } = await writersNow();
  return {
    allowed, owner, on: switchedOn(), ready: !error, everyone: forEveryone(),
    writers: all.map((w) => ({ id: w.id, name: w.name })), first: first?.id || null, second: second?.id || null,
    paid_ready: false, paid_day_cents: OWNER_DAY_CENTS,
    max_chapters: owner ? OWNER_MAX_CHAPTERS : GUEST_MAX_CHAPTERS, words: { usual: DEFAULT_WORDS, min: MIN_WORDS, max: MAX_WORDS },
  };
}

/** The author's own unpublished stories, without their words. */
async function books(user: string) {
  const { data, error } = await admin.from("stories").select("id,title,genre,body").eq("user_id", user).eq("published", false)
    .order("updated_at", { ascending: false }).limit(200);
  check(error);
  return { books: (data || []).map((s: Row) => ({ story_id: Number(s.id), title: String(s.title || "Untitled"), genre: String(s.genre || ""), words: countWords(String(s.body || "")) })) };
}

async function start(user: string, body: Row) {
  if (!switchedOn()) throw new Told("Live writing is switched off.");
  const { allowed, owner } = await mayUse(user);
  if (!allowed) throw new Told("Live writing is not open to everyone yet.");
  if (!owner) {
    const { count, error } = await admin.from("bot_runs").select("run_id", { count: "exact", head: true }).in("status", ["on", "waiting"]);
    check(error);
    if ((count || 0) >= GUEST_RUNS_AT_ONCE) throw new Told("The bots are busy with other writers. Try again later.");
  }
  const { all, first, second } = await writersNow();
  if (all.length < 3) throw new Told("Live writing needs three working bots: two to write and one to check. Their keys are missing.");
  const a = all.find((w) => w.id === body.writer_a) || first!;
  const b = all.find((w) => w.id === body.writer_b && w !== a) || (second !== a ? second : all.find((w) => w !== a))!;
  const storyId = Number(body.story_id) > 0 ? Number(body.story_id) : null;
  let expected = "", pieces: ReturnType<typeof splitStory> = [];
  if (storyId !== null) {
    const { data, error } = await admin.from("stories").select("body").eq("id", storyId).eq("user_id", user).maybeSingle();
    check(error);
    if (!data) throw new Told("That story is no longer there. Pick another one.");
    expected = String(data.body || "");
    pieces = splitStory(expected);
  }
  const { data: who } = await admin.from("profiles").select("name").eq("id", user).maybeSingle();
  const run_id = await rpc("bot_live_start", {
    p_user: user, p_story: storyId, p_expected: expected, p_sections: pieces,
    p_run: {
      title: text(body.title, 200) || "New book", genre: text(body.genre, 40) || "Fantasy", author: who?.name || null,
      writer_a: a.id, writer_b: b.id, planned_chapters: whole(body.chapters, 1, owner ? OWNER_MAX_CHAPTERS : GUEST_MAX_CHAPTERS, 3),
      words: whole(body.words, MIN_WORDS, MAX_WORDS, DEFAULT_WORDS), wheel: cleanWheelSettings(body.wheel),
      facts: { new_book: storyId === null, keep_title: !!text(body.title, 200) },
      // Paid AI only for the owner, and only when they ask for it.
      paid_daily_cents: owner && body.paid === true ? OWNER_DAY_CENTS : 0,
    },
  });
  return { run_id };
}

const isIds = (value: unknown): value is Record<string, number> => !!value && typeof value === "object";
/** Everything the page shows. Words are sent only for chapters the page does not have in this version. */
async function state(user: string, body: Row) {
  const { data: run, error } = await admin.from("bot_runs").select("*").eq("user_id", user).order("created_at", { ascending: false }).limit(1).maybeSingle();
  check(error);
  if (!run) return { run: null, sections: [] };
  const known = isIds(body.known) ? body.known : {};
  const step = run.step as Step | null;
  const list = await sectionsOf(run.run_id);
  const { data: story } = await admin.from("stories").select("published").eq("id", run.story_id ?? 0).maybeSingle();
  return {
    on: switchedOn(),
    run: {
      run_id: run.run_id, story_id: run.story_id, title: run.title, status: run.status, reason: run.status_reason, published: story?.published === true,
      writers: [botLabel(run.writer_a), botLabel(run.writer_b)], next_writer: botLabel(run.turn % 2 ? run.writer_b : run.writer_a),
      written: run.written, planned: run.planned_chapters, words: run.words, paid: run.paid_daily_cents > 0,
      working: !!run.lease_until && Date.parse(run.lease_until) > Date.now(), next_step_at: run.next_step_at, tries: run.busy_count,
      now: run.status === "ended" ? "" : nowDoing(step, list),
    },
    sections: list.map((s) => ({
      id: s.id, number: s.number, title: s.title, state: s.state, held: !!s.held_at, version: s.version, words: countWords(s.raw),
      by_you: s.owner_touched, writers: s.writer_bots.map(botLabel), checker: s.checker_bot ? botLabel(s.checker_bot) : null, score: s.score, flags: s.flags,
      fix_asked: s.fix_asked, change_note: s.change_note, can_edit: s.raw !== "" || step?.section_id === s.id,
      ...(known[String(s.id)] !== s.version ? { raw: s.raw } : {}),
    })),
  };
}
function nowDoing(step: Step | null, list: Section[]): string {
  if (step?.stage === "plan" || step?.stage === "plan_check") return "Planning the next chapters";
  const s = list.find((item) => item.id === step?.section_id);
  if (step && s) return `${step.stage === "repair" ? "Improving" : "Checking"} chapter ${s.number ?? ""}`.trim();
  const next = list.find((item) => item.state !== "done");
  return next ? `Writing chapter ${next.number}` : "Reading the story so far";
}

async function versions(user: string, body: Row) {
  const id = Number(body.section_id);
  const { data: s, error } = await admin.from("bot_sections").select("id,run_id").eq("id", id).maybeSingle();
  check(error);
  const { data: run } = s ? await admin.from("bot_runs").select("user_id").eq("run_id", s.run_id).maybeSingle() : { data: null };
  if (run?.user_id !== user) throw new Told("That chapter is no longer there.");
  if (body.version !== undefined) {
    const { data } = await admin.from("bot_section_versions").select("raw").eq("section_id", id).eq("version", Number(body.version)).maybeSingle();
    return { raw: data?.raw ?? null };
  }
  const { data } = await admin.from("bot_section_versions").select("version,editor,created_at,raw").eq("section_id", id).order("version", { ascending: false }).limit(30);
  return { versions: (data || []).map((v: Row) => ({ version: v.version, editor: v.editor, created_at: v.created_at, words: countWords(String(v.raw)) })) };
}

async function userAction(user: string, body: Row) {
  const section = Number(body.section_id), run = String(body.run_id || "");
  switch (body.action) {
    case "access": return await access(user);
    case "books": return await books(user);
    case "start": return await start(user, body);
    case "state": return await state(user, body);
    case "versions": return await versions(user, body);
    case "open": {
      const s = await rpc("owner_open_section", { p_user: user, p_section: section });
      return { id: s.id, version: s.version, raw: s.raw };
    }
    case "save": {
      if (typeof body.raw !== "string" || body.raw.length > 400000) throw new Told("That chapter is too long to save here.");
      const got = await rpc("owner_save_section", { p_user: user, p_section: section, p_expected_version: Number(body.version), p_raw: body.raw });
      return Array.isArray(got) ? got[0] : got;
    }
    case "release": return { status: await rpc("owner_release_section", { p_user: user, p_section: section, p_finished: body.finished === true }) };
    case "fix_later": return { chapters: await rpc("owner_fix_later", { p_user: user, p_run: run }) };
    case "carry_on":
      if (!switchedOn()) throw new Told("Live writing is switched off.");
      if (!(await mayUse(user)).allowed) throw new Told("Live writing is not open to everyone yet."); // falls through
    case "pause":
    case "stop": return { status: await rpc("bot_live_control", { p_user: user, p_run: run, p_action: body.action }) };
    default: throw new Told("Unknown action.");
  }
}

// ---------------------------------------------------------------- one step
const SECTION_COLUMNS = "id,position,number,title,gap,raw,version,state,held_at,owner_touched,counted,fix_asked,goal,beats,writer_bots,checker_bot,score,flags,summary,summary_version,change_note";
async function sectionsOf(run: string): Promise<Section[]> {
  const { data, error } = await admin.from("bot_sections").select(SECTION_COLUMNS).eq("run_id", run).order("position", { ascending: true }).limit(1000);
  check(error);
  return (data || []) as Section[];
}
const nameOf = (s: Section) => s.number === null ? "The opening" : `Chapter ${s.number}`;
const headingOf = (s: Section) => `Chapter ${s.number}${s.title ? ` — ${s.title}` : ""}`;
/** The chapter without its own heading line. */
const bodyOf = (raw: string) => raw.replace(/^[\s#*]*chapter\s[^\n]{0,110}\n+/i, "");
const shorten = (value: string, max: number) => value.length <= max ? value : value.slice(0, max).replace(/\s+\S*$/, "") + "…";

function parseJson(reply: string): Row {
  const from = reply.indexOf("{"), to = reply.lastIndexOf("}");
  if (from < 0 || to <= from) throw new Error("The bot did not return JSON.");
  return JSON.parse(reply.slice(from, to + 1));
}

type Ctx = { run: Run; list: Section[]; story: Row; rest: Rest; paid: number };
const paidArgs = (c: Ctx) => c.paid ? { paid: "backup" as const, paidDayCents: c.paid } : { paid: "never" as const };

/** What every writer, planner and checker is told about the book. */
function bookText(c: Ctx, boxes = 500): string {
  const known = Object.fromEntries(Object.entries(normalizeStoryContext((c.story.story_plan || {}) as Row)).filter(([, v]) => v !== undefined));
  const ctx = {
    ...DEFAULT_FORMAT, characters: "", chapterIdeas: "", plotPoints: "", ...known,
    title: String(c.story.title || ""), genre: String(c.story.genre || ""), description: String(c.story.description || ""),
  } as StoryContext;
  for (const key of ["characters", "chapterIdeas", "plotPoints", "plotOutline"] as const) ctx[key] = shorten(String(ctx[key] || ""), 1800);
  if (!ctx.characters) ctx.characters = String(c.run.facts.people || "");
  return [buildPromptContext(ctx, boxes), wheelGuidanceBlock(c.run.wheel)].filter(Boolean).join("\n\n");
}
const factsText = (c: Ctx) => String(c.run.facts.continuity || "");
/** One line for each chapter before this one. When it grows long, the older lines are cut short first. */
function storySoFar(c: Ctx, before: number, max = 4000): string {
  const lines = c.list.filter((s) => s.position < before && s.raw).map((s) => ({ name: nameOf(s) + (s.title ? ` (${s.title})` : ""), summary: s.summary || "", note: s.change_note }));
  const show = (keep: number) => lines.map((l, i) => `${l.name}: ${i < lines.length - keep ? shorten(l.summary, 110) : l.summary}${l.note ? ` [The author changed this: ${shorten(l.note, 160)}]` : ""}`).join("\n");
  const full = show(lines.length);
  return full.length <= max ? full : show(4).slice(-max);
}
const previousOf = (c: Ctx, s: Section) => c.list.filter((item) => item.position < s.position && item.raw).pop();

type Change = Partial<{ step: Step | null; facts: Row; title: string; replan: boolean; busy_count: number; status: string; status_reason: string; next_step_at: string }>;
async function letGo(c: { run: Run; rest: Rest }, change: Change = {}) {
  const rest = Object.fromEntries(Object.entries(c.rest).filter(([, until]) => Number(until) > Date.now()));
  await rpc("bot_live_step", { p_run: c.run.run_id, p_lease: c.run.lease, p_change: { ...change, rest } });
}
/** A worker is stopped at 150 seconds. One that is too old for this job leaves it for the next tick. */
const enoughTime = (ms: number) => workerTimeLeftMs() >= ms;

/** Does the next job of a run. Whatever it returns or throws, nothing half done is left in the story. */
async function doStep(c: Ctx): Promise<void> {
  const { run, list } = c;
  let step = run.step;
  if (step?.section_id) {
    const s = list.find((item) => item.id === step!.section_id);
    if (!s || s.held_at || s.version !== step.version) step = null;
  }

  // 1. Chapters nobody has read into the record yet, and chapters the author changed since.
  const unread = list.filter((s) => s.raw && s.state === "done" && !s.held_at && s.summary_version !== s.version);
  if (unread.length) {
    if (!enoughTime(60000)) return await letGo(c, { busy_count: run.busy_count });
    return await readIn(c, unread);
  }
  // The author saved something while this draft was on its way, so it is checked again against the story as it is now.
  if (step && step.seq !== run.owner_edit_seq) step = step.section_id ? { ...step, seq: run.owner_edit_seq, stage: "check", best: null, repairs: 0 } : null;

  if (step?.stage === "check") return enoughTime(60000) ? await checkDraft(c, step) : await letGo(c, { step, busy_count: run.busy_count });
  if (step?.stage === "repair") return enoughTime(80000) ? await repairDraft(c, step) : await letGo(c, { step, busy_count: run.busy_count });

  // 2. Chapters handed back to the bots, and later chapters the author asked them to fix.
  const back = list.find((s) => !s.held_at && ((s.state === "writing") || (s.state === "done" && s.fix_asked && !s.owner_touched)));
  // 3. The outline of the next chapters.
  const planned = list.filter((s) => s.state === "planned" && !s.held_at);
  if (!back && (run.replan || !planned.length || step?.stage === "plan" || step?.stage === "plan_check")) {
    if (!enoughTime(60000)) return await letGo(c, { step, busy_count: run.busy_count });
    return step?.stage === "plan_check" ? await checkPlan(c, step) : await makePlan(c, step);
  }
  // 4. The next chapter, once the one before it is not open in the author's hands.
  const next = back || planned[0], before = next && previousOf(c, next);
  if (before?.held_at) {
    return await letGo(c, { step: null, status: "waiting", status_reason: `Waiting for you to finish ${nameOf(before).toLowerCase()}.`, next_step_at: new Date(Date.now() + 120000).toISOString() });
  }
  if (!enoughTime(95000)) return await letGo(c, { step: null, busy_count: run.busy_count });
  return next.state === "done" ? await fixChapter(c, next) : await writeChapter(c, next);
}

/** Reads finished chapters into the record: what happened, and the facts that must hold. */
async function readIn(c: Ctx, unread: Section[]) {
  const changed = unread.find((s) => s.summary_version !== null);
  const group: Section[] = [];
  let size = 0;
  for (const s of changed ? [changed] : unread) {
    if (group.length && (group.length >= 4 || size + s.raw.length > 45000)) break;
    group.push(s); size += Math.min(s.raw.length, 30000);
  }
  const show = (raw: string) => raw.length <= 30000 ? raw : raw.slice(0, 18000) + "\n[…]\n" + raw.slice(-11000);
  let edit = "", byAuthor = false;
  if (changed) {
    const { data } = await admin.from("bot_section_versions").select("raw,editor,version").eq("section_id", changed.id).in("version", [changed.summary_version!, changed.version]);
    const old = String(data?.find((v: Row) => v.version === changed.summary_version)?.raw || "");
    byAuthor = data?.find((v: Row) => v.version === changed.version)?.editor === "owner";
    const lines = (raw: string) => raw.split(/\n+/).map((l) => l.trim()).filter(Boolean);
    const was = new Set(lines(old)), is = new Set(lines(changed.raw));
    edit = byAuthor ? `\n\nThe author has just rewritten parts of ${nameOf(changed)}.\nTAKEN OUT:\n${shorten([...was].filter((l) => !is.has(l)).join("\n"), 6000) || "(nothing)"}\nPUT IN:\n${shorten([...is].filter((l) => !was.has(l)).join("\n"), 6000) || "(nothing)"}\n\nLATER CHAPTERS:\n${c.list.filter((s) => s.position > changed.position && s.raw).map((s) => `${nameOf(s)}: ${shorten(s.summary || "", 300)}`).join("\n").slice(0, 6000) || "(none)"}\nPLANNED NEXT:\n${c.list.filter((s) => s.state === "planned").map((s) => `${nameOf(s)}: ${s.goal}`).join("\n").slice(0, 2000) || "(none)"}` : "";
  }
  const reply = await generate({
    system: RECORD_SYSTEM,
    prompt: `NOVEL: ${c.story.title}\nTHE RECORD SO FAR:\n${factsText(c) || "(nothing yet)"}\nPEOPLE SO FAR:\n${c.run.facts.people || "(nobody yet)"}\n\nREAD:\n${group.map((s) => `<chapter position="${s.position}">\n${show(s.raw)}\n</chapter>`).join("\n")}${edit}\n\nReturn ONLY this JSON:\n{"summaries": [{"position": <the chapter's position>, "summary": "<what happens, in 40 to 80 words, with names, the turn and how it ends>"}], "continuity": "<the record brought up to date, under 300 words: where everyone is, injuries, objects and who holds them, secrets and who knows them, promises and open threads, day and time>", "people": "<everyone who matters, one line each, under 250 words: name, who they are, what they want, how they speak>"${edit ? `, "change": "<what the author changed in the story, in one or two sentences>", "affects": [<numbers of the later chapters that now contradict it, or none>], "replan": <true if the planned chapters no longer fit>` : ""}}`,
    maxTokens: 2500, temperature: 0.2, rest: c.rest, lead: "flint", budgetMs: 100000, attemptMs: 50000, ...paidArgs(c),
  }, "story-bot-live:record", 60);
  const got = parseJson(reply.text);
  const summaries = Array.isArray(got.summaries) ? got.summaries as Row[] : [];
  let saved = 0;
  for (const s of group) {
    const summary = text(summaries.find((item) => Number(item.position) === s.position)?.summary ?? (group.length === 1 ? summaries[0]?.summary : ""), 900);
    if (!summary) continue;
    const affects = edit && Array.isArray(got.affects) ? got.affects.map(Number).filter(Number.isInteger) : [];
    if (await rpc("bot_live_summary", {
      p_run: c.run.run_id, p_lease: c.run.lease, p_section: s.id, p_version: s.version, p_summary: summary,
      p_change: edit ? text(got.change, 400) || null : null, p_affects: affects, p_replan: !!edit && got.replan === true,
    })) saved++;
  }
  if (!saved) throw new Error("The bot returned no summary.");
  // Reading an older chapter again after a small fix must not turn the record back to that point.
  const moves = !!edit || group.some((s) => s.summary_version === null);
  const facts = { ...c.run.facts, ...(moves && got.people ? { people: text(plainText(got.people), 2200) } : {}), ...(moves ? { continuity: text(plainText(got.continuity), 2600) || factsText(c) } : {}) };
  await letGo(c, { facts });
}

const objectList = (value: unknown) => (Array.isArray(value) ? value : []) as Row[];
async function makePlan(c: Ctx, step: Step | null) {
  const { run, list } = c;
  const begun = list.filter((s) => s.state !== "planned");
  const isNew = run.facts.new_book === true && !begun.length;
  // A chapter the author has open and has not finished is one of the chapters still to come.
  const left = run.planned_chapters - run.written - begun.filter((s) => !s.counted).length, count = Math.min(PLAN_AHEAD, left);
  if (left < 1) return await letGo(c, { step: null, status: "waiting", status_reason: "Waiting for you to finish the last chapter.", next_step_at: new Date(Date.now() + 120000).toISOString() });
  const last = [...list].reverse().find((s) => s.raw);
  const from = Math.max(0, ...begun.map((s) => s.number ?? 1)) + 1;
  const chapters = `"chapters": [${count} object${count > 1 ? "s" : ""}, chapter ${from}${count > 1 ? ` to ${from + count - 1}` : ""}, each {"number", "title", "goal", "beats": [4 to 7 short scenes in order]}]`;
  const ending = left <= PLAN_AHEAD
    ? (isNew || run.facts.new_book ? "The last of these chapters ends the whole book: pay off what was promised." : "The last of these chapters ends on a real turn. Do not end the book unless the author's plan does.")
    : `About ${left - count} more chapters come after these, so do not end the story yet.`;
  const reply = await generate({
    system: PLANNER_SYSTEM,
    prompt: `${bookText(c, 900)}\n\n${isNew ? `Plan an original ${c.story.genre} novel of ${run.planned_chapters} chapters. ${BRIEF}` : `Read what has happened and plan the next ${count > 1 ? count + " chapters" : "chapter"} only.\nTHE STORY SO FAR:\n${storySoFar(c, Infinity, 9000)}\nFACTS THAT MUST HOLD:\n${factsText(c)}\nPEOPLE:\n${run.facts.people || ""}\nHOW THE LAST CHAPTER ENDS:\n${(last?.raw || "").slice(-3500)}\nDo not change the established title, people, point of view or tense, and do not repeat earlier scenes.`}\n${ending}\n${step?.notes ? `\nAn editor turned down the last plan. Fix every point:\n${step.notes}\n\nTHE LAST PLAN:\n${JSON.stringify(step.plan).slice(0, 8000)}\n` : ""}\nReturn ONLY JSON with ${isNew ? `"title", "blurb" (under 60 words), "premise" (under 150 words), "setting", "hero", "conflict", "characters": [everyone who matters, each {"name", "role", "wants", "fears", "speech"}], "ending_plan", ` : ""}${chapters}, "continuity" (one text under 200 words: who is where, injuries, objects, secrets, open threads).`,
    maxTokens: isNew ? 4200 : 3200, temperature: 0.8, rest: c.rest, lead: run.turn % 2 ? run.writer_b : run.writer_a, budgetMs: 110000, attemptMs: 65000, ...paidArgs(c),
  }, "story-bot-live:plan", 250);
  const plan = parseJson(reply.text);
  if (objectList(plan.chapters).length < count) throw new Error(`The planner returned ${objectList(plan.chapters).length} chapters; expected ${count}.`);
  plan.chapters = objectList(plan.chapters).slice(0, count).map((ch, i) => ({
    number: from + i, title: text(ch.title, 90).replace(/\s*\n\s*/g, " ").replace(/^chapter\s+\w+\s*[:.—–-]\s*/i, ""), goal: text(plainText(ch.goal), 700), beats: text(plainText(ch.beats), 2200),
  }));
  await letGo(c, { step: { stage: "plan_check", seq: run.owner_edit_seq, plan, planner: reply.bot, tries: step?.tries || 0 } });
}

type Review = { score?: number; verdict?: string; blocking?: unknown[]; findings?: Row; bot?: string };
/** Someone who did not write it. The run's other writer is asked only when nobody else can. */
async function askChecker(c: Ctx, payload: Row, avoid: string[]): Promise<Review> {
  const response = await fetch(`${env("SUPABASE_URL")}/functions/v1/story-review`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${env("BOT_SCHEDULE_TOKEN") || ""}` },
    body: JSON.stringify({
      ...payload, avoid, rest: c.rest, budget_ms: Math.max(15000, workerTimeLeftMs() - 15000),
      live: { paid_cents: c.paid, last: [c.run.writer_a, c.run.writer_b].find((id) => !avoid.includes(id)) || "" },
    }),
    signal: AbortSignal.timeout(Math.max(20000, Math.min(125000, workerTimeLeftMs() - 6000))),
  });
  const data = await response.json().catch(() => ({}));
  Object.assign(c.rest, data?.rest || {});
  if (!response.ok) {
    if (data?.paused_until) throw new BotsPaused(Number(data.paused_until));
    throw new Error(data?.error || `The checker answered ${response.status}.`);
  }
  if (!data.bot || avoid.includes(data.bot)) throw new Error("The check did not come from another bot.");
  return data;
}
const notesOf = (review: Review) => [
  ...(review.blocking || []).map((item) => "- " + plainText(item)),
  ...objectList(review.findings?.problems).slice(0, 12).map((p) => `- ${plainText(p.issue)} Fix: ${plainText(p.fix)}`),
].join("\n").slice(0, 5000);
const passed = (review: Review, mark: number) => review.verdict === "approve" && Number(review.score || 0) >= mark && !(review.blocking || []).length;

async function checkPlan(c: Ctx, step: Step) {
  const plan = step.plan || {};
  const review = await askChecker(c, { kind: "plan", plan, story_context: `${bookText(c)}\n\nTHE STORY SO FAR:\n${storySoFar(c, Infinity, 5000) || "This is a new book."}\n\nThis plan covers only the next ${objectList(plan.chapters).length} chapters.` }, [step.planner || ""].filter(Boolean));
  if (!passed(review, PLAN_PASS)) {
    const tries = (step.tries || 0) + 1;
    if (tries >= PLAN_TRIES) {
      return await letGo(c, { step: null, status: "paused", status_reason: "The bots could not make a good enough plan for the next chapters in three tries. Tap Carry on to let them try again." });
    }
    return await letGo(c, { step: { ...step, stage: "plan", tries, notes: notesOf(review) || "Make it more specific." } });
  }
  const firstPlan = c.run.facts.new_book === true && c.list.every((s) => s.state === "planned");
  const people = objectList(plan.characters).map((p) => plainText(p).replace(/\n/g, "; ")).join("\n");
  const answer = await rpc("bot_live_plan", {
    p_run: c.run.run_id, p_lease: c.run.lease, p_seq: step.seq, p_chapters: plan.chapters,
    p_facts: { ...c.run.facts, continuity: text(plainText(plan.continuity), 2600) || factsText(c), ...(firstPlan ? { people: text(people, 2200) } : {}) },
    p_title: firstPlan && !c.run.facts.keep_title ? text(plan.title, 200) || null : null,
    p_story_plan: firstPlan ? {
      ...((c.story.story_plan || {}) as Row), idea: plainText(plan.premise), setting: plainText(plan.setting), mainCharacter: plainText(plan.hero),
      conflict: plainText(plan.conflict), characters: people, endingPlan: plainText(plan.ending_plan),
    } : null,
  });
  if (answer !== "ok") await letGo(c, { step: null });
}

const lengthAsk = (words: number) => `about ${words} words of finished prose, at least ${Math.max(MIN_WORDS, Math.round(words * 0.85))} and never more than ${Math.min(MAX_WORDS, Math.round(words * 1.2))}`;
async function writeChapter(c: Ctx, s: Section) {
  const { run } = c;
  const before = previousOf(c, s), later = c.list.filter((item) => item.position > s.position && item.state === "planned").map((item) => `Chapter ${item.number}: ${item.title}`);
  const begun = s.raw, done = countWords(bodyOf(begun)), wanted = Math.max(500, run.words - done);
  const task = begun
    ? `The chapter below is begun and not finished. Carry straight on from its last words and bring it to a good end. Never repeat, change or sum up what is already there.\n<begun>\n${begun.length > 9000 ? begun.slice(0, 2500) + "\n[…]\n" + begun.slice(-6000) : begun}\n</begun>\n\nWrite ${wanted > 1500 ? `about ${wanted}` : `${Math.round(wanted * 0.7)} to ${Math.round(wanted * 1.3)}`} more words. Output only the new prose that comes after the last word above.`
    : `Write ${lengthAsk(run.words)}. Share the words out between the beats before you start, so the last beat gets its full scene inside that length. Never pad. Output only the chapter prose.`;
  const reply = await generate({
    system: WRITER_SYSTEM,
    prompt: `${shorten(bookText(c, 300), 6500)}\n\n${BRIEF}\n\nTHE STORY SO FAR:\n${storySoFar(c, s.position, 3000) || "Nothing yet."}\n\nFACTS THAT MUST HOLD:\n${factsText(c)}\nPEOPLE:\n${run.facts.people || ""}\n\n${before && !begun ? `HOW THE LAST CHAPTER ENDS. Go on from here, and do not repeat it:\n${before.raw.slice(-2500)}` : begun ? "" : "This is the opening chapter. Establish the main person, the place and the central tension."}\n\nWRITE NOW: ${headingOf(s)}\nWHAT IT MUST ACHIEVE: ${s.goal || "Move the central conflict on and force a real choice."}\nITS SCENES, IN ORDER:\n${s.beats || "(choose them yourself)"}${later.length ? `\nCOMING LATER, not in this chapter: ${later.join("; ")}` : ""}\n\n${task}`,
    maxTokens: WRITER_MAX_TOKENS, temperature: 0.9, rest: c.rest, lead: run.turn % 2 ? run.writer_b : run.writer_a, ...PROSE_TIME, ...paidArgs(c),
  }, `story-bot-live:write`, begun ? 600 : 2000);
  const prose = withoutTitle(reply.text, s.title).trim();
  // A chapter the author or a bot began keeps every letter it had. A line that broke off is carried on, not started again.
  const raw = begun ? begun + (/\n\s*$/.test(begun) ? "" : /[.!?…"”’')\]*—]\s*$/.test(begun) ? "\n\n" : /\s$/.test(begun) ? "" : " ") + prose : `${headingOf(s)}\n\n${prose}`;
  await letGo(c, { step: { stage: "check", seq: run.owner_edit_seq, section_id: s.id, version: s.version, raw, base: begun, writers: [reply.bot], repairs: 0 } });
}

/** A later chapter that no longer matches what the author changed. Only the lines that are wrong are touched. */
async function fixChapter(c: Ctx, s: Section) {
  const source = c.list.find((item) => item.number === Number(s.flags?.may_not_match));
  const reply = await generate({
    system: EDIT_SYSTEM,
    prompt: `NOVEL: ${c.story.title}\nTHE STORY SO FAR:\n${storySoFar(c, s.position)}\nFACTS THAT MUST HOLD:\n${factsText(c)}\n\nThe author changed ${source ? nameOf(source) : "an earlier chapter"}: ${source?.change_note || "see the story so far"}.\nFix only what no longer matches in the chapter below, and leave everything else exactly as it is.\n\n<draft>\n${s.raw.slice(0, 40000)}\n</draft>\n\n${EDIT_FORMAT.replace("Make between 6 and 20 edits.", "Make as few edits as you can. If nothing needs to change, reply only NOTHING TO CHANGE.")}`,
    maxTokens: 4500, temperature: 0.4, rest: c.rest, lead: c.run.turn % 2 ? c.run.writer_b : c.run.writer_a, ...PROSE_TIME, ...paidArgs(c),
  }, "story-bot-live:fix", 10);
  const edited = applyEdits(s.raw, reply.text);
  if (!edited.applied && !/NOTHING TO CHANGE/i.test(reply.text)) throw new Error("The bot's edits did not fit the chapter.");
  await letGo(c, { step: { stage: "check", seq: c.run.owner_edit_seq, section_id: s.id, version: s.version, raw: edited.text, base: "", writers: [reply.bot], repairs: 0 } });
}

async function checkDraft(c: Ctx, step: Step) {
  const s = c.list.find((item) => item.id === step.section_id)!;
  const raw = String(step.raw || ""), prose = bodyOf(raw), words = countWords(prose);
  const writers = [...new Set([...s.writer_bots, ...(step.writers || [])])];
  const before = previousOf(c, s);
  const review = await askChecker(c, {
    kind: "chapter", number: s.number, title: s.title, goal: s.goal || "Move the central conflict on.", target_words: c.run.words, min_words: MIN_WORDS, word_count: words,
    continuity: `${factsText(c)}\nTHE STORY SO FAR:\n${storySoFar(c, s.position)}`, prior: (before?.raw || "").slice(-5000), text: prose, story_context: bookText(c),
  }, writers);
  const score = Number(review.score || 0), good = passed(review, CHAPTER_TARGET), short = words < MIN_WORDS;
  // One repair to bring a long chapter under the limit, unless some of it was there before.
  const long = words > MAX_WORDS && !s.raw && !step.repairs;
  const notes = [notesOf(review), ...(short ? [`- The chapter has ${words} words; aim for about ${c.run.words}. Add meaningful action, choices and consequences, not filler.`] : []), ...(long ? [`- The chapter has ${words} words and may have ${MAX_WORDS} at most. Cut at least ${words - MAX_WORDS + 50} words of repeated beats and description. Keep every event, fact and the ending.`] : [])].filter(Boolean).join("\n");
  const why = plainText(objectList(review.findings?.problems)[0]?.issue || review.blocking?.[0] || "").slice(0, 400);
  const here = { raw, score, checker: String(review.bot), writers: step.writers || [], why };
  if ((!good || short || long) && (step.repairs || 0) < REPAIRS && raw.length < 60000) {
    return await letGo(c, { step: { ...step, stage: "repair", notes: notes || "Make it stronger.", best: here } });
  }
  // The better of the two drafts is kept. One that did not pass is marked for the author, never thrown away.
  const kept = step.best && step.best.score > score && !good ? step.best : here;
  await save(c, s, step, kept, good && kept === here);
}

async function repairDraft(c: Ctx, step: Step) {
  const s = c.list.find((item) => item.id === step.section_id)!;
  // Words that were there before the bots began are not theirs to change.
  const base = String(step.base || ""), draft = String(step.raw || "").slice(base.length);
  const reply = await generate({
    system: EDIT_SYSTEM,
    prompt: `NOVEL: ${c.story.title}\nTHE STORY SO FAR:\n${storySoFar(c, s.position, 2500)}\nFACTS THAT MUST HOLD:\n${factsText(c)}\n\nFix ${headingOf(s)} to the editor's notes. It needs ${CHAPTER_TARGET} out of 100 to pass and has ${step.best?.score ?? "less"}. Keep what works.\nWHAT IT MUST ACHIEVE: ${s.goal}\nEDITOR'S NOTES, every one must be fixed:\n${step.notes}\n${base ? `\nTHE START OF THE CHAPTER, which is finished and may not be changed:\n${base.slice(-2500)}\n` : ""}\n<draft>\n${draft.slice(0, 40000)}\n</draft>\n\n${EDIT_FORMAT}`,
    maxTokens: WRITER_MAX_TOKENS, temperature: 0.6, rest: c.rest, lead: c.run.turn % 2 ? c.run.writer_b : c.run.writer_a, ...PROSE_TIME, ...paidArgs(c),
  }, "story-bot-live:repair", 60);
  const edited = applyEdits(draft, reply.text);
  const repairs = (step.repairs || 0) + 1;
  // Edits that did not fit leave the draft as it was, already checked once, so it is saved with its mark.
  if (!edited.applied && step.best) return await save(c, s, step, step.best, false);
  await letGo(c, { step: { ...step, stage: "check", raw: base + edited.text, writers: [...new Set([...(step.writers || []), reply.bot])], repairs } });
}

async function save(c: Ctx, s: Section, step: Step, kept: { raw: string; score: number; checker: string; writers: string[]; why: string }, good: boolean) {
  const answer = await rpc("bot_save_section", {
    p_section: s.id, p_expected_version: step.version, p_lease: c.run.lease, p_seq: step.seq, p_raw: kept.raw,
    p_meta: { writers: kept.writers, checker: kept.checker, score: kept.score, needs_a_look: !good, why: good ? "" : kept.why, max_marked: MAX_MARKED },
  });
  if (answer === "ok" || answer === "ended" || answer === "stale_lease") return;
  // Paused, or the author opened the chapter before this one: the finished draft waits here. Anything else is looked at again from the start.
  const wait = answer === "previous_held" || answer === "not_on" || answer === "edited";
  await letGo(c, answer === "previous_held"
    ? { step, status: "waiting", status_reason: "The next chapter is ready. It goes in when you finish the one you have open.", next_step_at: new Date(Date.now() + 60000).toISOString() }
    : { step: wait ? step : null });
}

const busyWait = (count: number) => Math.min(180000, 20000 * count);
async function runTick(run: Run): Promise<void> {
  const rest: Rest = {};
  for (const [id, until] of Object.entries(run.rest || {})) if (Number(until) > Date.now()) rest[id] = Number(until);
  const held = { run, rest };
  try {
    const { allowed, owner } = await mayUse(run.user_id);
    if (!allowed) return await letGo(held, { status: "paused", status_reason: "Live writing is not open to this account." });
    const { data: story, error } = await admin.from("stories").select("id,title,genre,description,story_plan").eq("id", run.story_id).maybeSingle();
    check(error);
    if (!story) return await letGo(held, { status: "paused", status_reason: "The story could not be found." });
    await doStep({ run, rest, story, list: await sectionsOf(run.run_id), paid: owner ? run.paid_daily_cents : 0 });
  } catch (e) {
    const message = (e as Error).message || String(e);
    console.error("story-bot-live step:", message);
    if (e instanceof BotsPaused) {
      // Looked at again every half hour at most, in case the owner adds a key or a service comes back early.
      const until = Math.min(e.resumeAt, Date.now() + 30 * 60000);
      return await letGo(held, { status: "waiting", busy_count: run.busy_count, status_reason: "The free AI is used up for now. The bots carry on by themselves when it is back.", next_step_at: new Date(until).toISOString() });
    }
    const count = run.busy_count + 1;
    if (count >= MAX_FAILED) {
      return await letGo(held, { status: "paused", status_reason: `The bots tried ${MAX_FAILED} times and could not finish this step. Nothing was lost. Tap Carry on to try again.` });
    }
    await letGo(held, { busy_count: count, status_reason: count > 2 ? `The AI is busy. Trying again (${count} of ${MAX_FAILED}).` : undefined, next_step_at: new Date(Date.now() + busyWait(count)).toISOString() } as Change);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const secret = env("BOT_SCHEDULE_TOKEN");
    const body = await req.json().catch(() => ({})) as Row;
    if (secret && token === secret) {
      if (body.action !== "tick" || !/^[0-9a-f-]{36}$/i.test(String(body.run_id))) return json({ error: "Only a tick for one run." }, 400);
      if (!switchedOn()) return json({ error: "Live writing is switched off." }, 423);
      const claimed = await rpc("bot_live_claim", { p_run: body.run_id });
      if (!claimed?.length) return json({ skipped: true });
      const work = runTick(claimed[0] as Run).catch((e) => console.error("story-bot-live:", (e as Error).message));
      const runtime = (globalThis as unknown as { EdgeRuntime?: { waitUntil(task: Promise<unknown>): void } }).EdgeRuntime;
      if (runtime) runtime.waitUntil(work); else await work;
      return json({ started: true }, 202);
    }
    const { data } = token ? await admin.auth.getUser(token) : { data: null };
    if (!data?.user) return json({ error: "Not authorised." }, 401);
    return json(await userAction(data.user.id, body));
  } catch (e) {
    if (e instanceof Told) return json({ error: e.message, not_ready: e instanceof NotReady }, 409);
    console.error("story-bot-live:", (e as Error).message);
    return json({ error: "Something went wrong on the server. Nothing was changed. Try again." }, 500);
  }
});
