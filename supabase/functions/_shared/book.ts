// The owner's own look at a bot's book: the saved story, chapter by chapter, and saving one chapter back into it.
// Only the words of that one chapter change. Every other letter of the story stays as it is, and nothing is published.

type Row = Record<string, unknown>;
// deno-lint-ignore no-explicit-any
type Db = any;
export type BookChapter = { index: number; number: number; title: string; body: string };
type Part = BookChapter & { start: number; end: number };
type Answer = { status: number; body: Row };

/** A chapter heading on a line of its own: "Chapter 3", "Chapter 3 — The Gate" or "3 — The Gate". */
const HEADING = /^[ \t#*_]*(?:chapter[ \t]+(\d+)[ \t]*(?:[:.–—-][ \t]*([^\n]{0,110}?))?|(\d+)[ \t]*[–—][ \t]+([^\n]{1,110}?))[ \t*_]*$/gim;

/** The chapters of a story, with where the words of each one start and end. A number that goes down was numbered wrongly, and is the next one. */
export function splitBook(text: string): Part[] {
  const found = [...text.matchAll(HEADING)];
  const parts: Part[] = [];
  const add = (number: number, title: string, from: number, to: number) => {
    const raw = text.slice(from, to), start = from + (raw.length - raw.trimStart().length);
    parts.push({ index: parts.length, number, title: title.replace(/[*_#]/g, "").trim(), body: raw.trim(), start, end: Math.max(start, from + raw.trimEnd().length) });
  };
  if (!found.length) { if (text.trim()) add(1, "", 0, text.length); return parts; }
  if (text.slice(0, found[0].index).trim()) add(0, "Before chapter 1", 0, found[0].index!);
  let last = 0;
  found.forEach((match, i) => {
    const said = Number(match[1] || match[3]), before = parts[parts.length - 1], name = (match[2] || match[4] || "").replace(/[*_#]/g, "").trim();
    // The same heading twice, with nothing in between, is one chapter.
    if (before && name && before.title === name && before.body.split(/\s+/).length < 5) parts.pop();
    else last = said > last ? said : last + 1;
    add(last, match[2] || match[4] || "", match.index! + match[0].length, found[i + 1]?.index ?? text.length);
  });
  return parts;
}

const readStory = async (db: Db, owner: string, id: unknown): Promise<Row | null> => {
  const { data, error } = await db.from("stories").select("id,title,genre,description,body,story_plan,published,updated_at").eq("id", Number(id)).eq("user_id", owner).maybeSingle();
  if (error) throw new Error("Could not read the book: " + error.message);
  return data;
};

export async function readBook(db: Db, owner: string, id: unknown): Promise<Answer> {
  const story = await readStory(db, owner, id);
  if (!story) return { status: 404, body: { error: "This book is no longer here." } };
  return { status: 200, body: {
    story_id: Number(story.id), title: story.title, published: story.published === true, updated_at: story.updated_at,
    chapters: splitBook(String(story.body || "")).map(({ index, number, title, body }) => ({ index, number, title, body })),
  } };
}

const SNAPSHOT_EVERY = 30 * 60000;
/** Before the owner's first change, the book as it was goes into the saved versions, unless it is there already. */
async function keepOld(db: Db, owner: string, story: Row) {
  const { data } = await db.from("story_versions").select("body,created_at").eq("story_id", story.id).eq("user_id", owner)
    .order("created_at", { ascending: false }).order("id", { ascending: false }).limit(1).maybeSingle();
  if (data && (data.body === story.body || Date.now() - Date.parse(String(data.created_at)) < SNAPSHOT_EVERY)) return;
  const { error } = await db.from("story_versions").insert({
    story_id: story.id, user_id: owner, title: story.title, genre: story.genre, description: story.description || "", body: story.body, story_plan: story.story_plan || {},
  });
  if (error) throw new Error("Could not keep a copy of the book first: " + error.message);
}

/** Saves the owner's words in one chapter. `was` is the chapter as the phone last had it, so nothing newer is written over. */
export async function saveBookChapter(db: Db, owner: string, body: Row): Promise<Answer> {
  const was = String(body.was ?? "").trim(), text = String(body.body ?? "").trim(), number = Number(body.number);
  if (!text) return { status: 400, body: { error: "The chapter is empty, so it was not saved." } };
  if (text.length > 100000) return { status: 400, body: { error: "That chapter is too long to save." } };
  for (let turn = 0; turn < 4; turn++) {
    const story = await readStory(db, owner, body.story_id);
    if (!story) return { status: 404, body: { error: "This book is no longer here." } };
    if (story.published === true) return { status: 409, body: { error: "This book is published, so change it on the Writing page." } };
    const old = String(story.body || ""), part = splitBook(old).find((c) => c.number === number);
    if (!part) return { status: 409, body: { error: `Chapter ${number} is no longer in this book. Refresh and look again.` } };
    if (part.body === text) return { status: 200, body: { success: true } };
    if (part.body !== was) return { status: 409, body: { error: `Chapter ${number} was changed somewhere else after you opened it. Refresh, then read it again.` } };
    await keepOld(db, owner, story);
    const next = old.slice(0, part.start) + text + old.slice(part.end);
    // The bots may add a chapter in this same moment. Then nothing is written here, and it starts again from the longer book.
    const { data, error } = await db.from("stories").update({ body: next, edited_body: next, updated_at: new Date().toISOString() })
      .eq("id", story.id).eq("user_id", owner).eq("updated_at", story.updated_at).select("id");
    if (error) throw new Error("Could not save the chapter: " + error.message);
    if (data?.length) return { status: 200, body: { success: true, message: `Chapter ${number} saved.` } };
  }
  return { status: 503, body: { error: "The book is being changed right now. Try again in a moment." } };
}
