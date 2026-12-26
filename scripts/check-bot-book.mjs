// Saving one chapter of a bot's book changes that chapter and nothing else.
// Run: node --experimental-strip-types scripts/check-bot-book.mjs
import assert from "node:assert/strict";
import { readBook, saveBookChapter, splitBook } from "../supabase/functions/_shared/book.ts";

const text = "Chapter 1: The Gate\n\nOne one.\n\nChapter 2 — The Well\n\nTwo two.\n\n***\n\nTwo more.\n\n3 — The Road\n\nThree.\n\nEND";
let story, versions, race;
const reset = () => { story = { id: 18, user_id: "me", title: "T", genre: "G", description: "", body: text, story_plan: {}, published: false, updated_at: "a" }; versions = []; race = 0; };
const db = { from(table) {
  const want = []; let change = null;
  const hit = () => table === "stories" && want.every(([k, v]) => story[k] === v);
  const q = { select: () => q, order: () => q, limit: () => q, eq: (k, v) => (want.push([k, v]), q), update: (v) => (change = v, q),
    insert: async (v) => (versions.push({ ...v, created_at: new Date().toISOString() }), { error: null }),
    maybeSingle: async () => ({ data: table === "stories" ? (hit() ? { ...story } : null) : versions.at(-1) || null, error: null }),
    then: (go) => { if (race) { race--; story.body += "\n\nChapter 4: New\n\nFour."; story.updated_at += "x"; } const ok = hit(); if (ok) Object.assign(story, change); go({ data: ok ? [{ id: story.id }] : [], error: null }); } };
  return q;
} };
const save = (extra) => saveBookChapter(db, "me", { story_id: 18, number: 2, was: "Two two.\n\n***\n\nTwo more.", body: "Mine now.", ...extra });

reset(); assert.deepEqual(splitBook(text).map((c) => [c.number, c.title]), [[1, "The Gate"], [2, "The Well"], [3, "The Road"]]);
assert.equal(splitBook("Chapter 1: A\n\nChapter 1: A\n\nWords here.").length, 1);
assert.equal((await save()).status, 200); assert.equal(story.body, text.replace("Two two.\n\n***\n\nTwo more.", "Mine now.")); assert.equal(versions[0].body, text);
assert.equal((await save()).status, 200, "the same words sent twice");
assert.equal((await save({ body: "Other" })).status, 409, "an older copy never goes over newer words");
reset(); race = 1; assert.equal((await save()).status, 200); assert.ok(story.body.includes("Mine now.") && story.body.endsWith("Four."), "a chapter the bots add in the same moment stays");
reset(); story.published = true; assert.equal((await save()).status, 409);
reset(); assert.equal((await save({ body: " " })).status, 400); assert.equal((await saveBookChapter(db, "someone", { story_id: 18, number: 1, was: "", body: "x" })).status, 404); assert.equal(story.body, text);
assert.equal((await readBook(db, "me", 18)).body.chapters.length, 3); assert.equal((await readBook(db, "someone", 18)).status, 404);
console.log("Saving one chapter changes only that chapter: OK");
