// Every box on the Writing screen must reach the bots' prompt and survive a bot save.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { STUDIO_BOXES, buildPromptContext, mergeStoryPlan, normalizeStoryContext, randomizeMissingContext } from "../supabase/functions/_shared/story-context.ts";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const extra = [...html.match(/const EXTRA_PLAN=\{(.*?)\};/)[1].matchAll(/\w+:'(\w+)'/g)].map((m) => m[1]);
assert.ok(extra.length >= 5, "Could not read the box list from index.html");
// No longer on the Writing screen, but still saved in older stories, where the bots go on reading them.
const retired = [...html.match(/const RETIRED_PLAN=\[(.*?)\];/)[1].matchAll(/'(\w+)'/g)].map((m) => m[1]);
assert.equal(retired.length, 21, "Could not read the retired boxes from index.html");
const steps = Object.keys(STUDIO_BOXES).filter((key) => /^structure\d\d_/.test(key));
assert.equal(steps.length, 14);
extra.push(...retired.filter((key) => !["tone", "pov", "tense", "dialogue", "ending"].includes(key)), ...steps, "world", "worldRules");
extra.push("poolGenre", "poolPlot", "poolFormat");
const named = [...html.match(/const PLAN_BOXES=(\[.*\]);/)[1].matchAll(/\['plan\w+','(\w+)'/g)].map((m) => m[1]);
named.push("hero"); // Joined into Characters on the screen.
assert.ok(named.length === 8, "Could not read the box lists from index.html");

// Pools are for choosing a new book, so they stay out of a story already under way.
const missing = extra.filter((key) => !key.startsWith("pool") && !STUDIO_BOXES[key]);
assert.deepEqual(missing, [], "Boxes on the screen that the bots do not read");

const plan = { ...Object.fromEntries([...extra, ...named].map((key) => [key, `<<${key}>>`])), tone: "<<tone>>", pacing: "<<pacing>>" };
const context = randomizeMissingContext(normalizeStoryContext({ ...plan, title: "T", genre: "Horror", description: "D" }));
const prompt = buildPromptContext(context);
for (const key of [...extra.filter((k) => !k.startsWith("pool")), ...named, "tone", "pacing"]) assert.ok(prompt.includes(`<<${key}>>`), `Not in the bots' prompt: ${key}`);

const saved = mergeStoryPlan(plan, { ...context, stakes: "a bot's idea", chapterOutline: [{ number: 4 }] });
for (const key of [...extra, ...named]) assert.equal(saved[key], plan[key], `A bot save changed the author's box: ${key}`);
assert.deepEqual(saved.chapterOutline, [{ number: 4 }]);

// An empty box must not hide the same box filled in under its other name.
assert.equal(normalizeStoryContext({ mainCharacter: "", hero: "Mira" }).mainCharacter, "Mira");
console.log(`Bots read and keep all ${extra.length + named.length} boxes: OK (${extra.filter((k) => k.startsWith("pool")).length} pools kept, not used mid-book).`);
