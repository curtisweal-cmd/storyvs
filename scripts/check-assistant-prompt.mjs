// The writing assistant must read every story box, follow the author's request, and never cut a passage short.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildAssistantPrompt, CONTENT_LIMIT, manuscriptExcerpt } from "../supabase/functions/_shared/assistant-prompt.ts";
import { randomizeMissingContext } from "../supabase/functions/_shared/story-context.ts";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const extra = [...html.match(/const EXTRA_PLAN=\{(.*?)\};/)[1].matchAll(/\w+:'(\w+)'/g)].map((m) => m[1]).filter((k) => !k.startsWith("pool"));
const named = [...html.match(/const PLAN_BOXES=(\[.*\]);/)[1].matchAll(/\['plan\w+','(\w+)'/g)].map((m) => m[1]);
const keys = [...extra, ...named, "tone", "pacing"];
const plan = { ...Object.fromEntries(keys.map((k) => [k, `<<${k}>>`])), pov: "First person", tense: "Present tense", audience: "Young Adult", contentLevel: "Mild" };
const base = { title: "The Ferry", genre: "Fantasy", description: "A ferry that runs once.", plan, story: "Mara stepped aboard." };
const get = (request) => { const r = buildAssistantPrompt(request); assert.ok(r.ok, r.error); return r.prompt; };

const requests = {
  write: { ...base, mode: "write" },
  continue: { ...base, mode: "assist", action: "continue", section: "Entire manuscript", content: base.story },
  edit: { ...base, mode: "assist", action: "improve", section: "Selected passage", content: "She was cold." },
};
for (const [name, request] of Object.entries(requests)) {
  const prompt = get({ ...request, instruction: "Make her braver." });
  for (const key of keys) assert.ok(prompt.includes(`<<${key}>>`), `${name}: the AI does not get the box ${key}`);
  for (const line of ["POINT OF VIEW: First person", "TENSE: Present", "INTENDED AUDIENCE: Young Adult", "CONTENT LEVEL: Mild", "Mara stepped aboard."]) assert.ok(prompt.includes(line), `${name}: missing ${line}`);
  assert.ok(prompt.endsWith("Make her braver."), `${name}: the author's request is not last`);
  assert.ok(!prompt.includes("\\n"), `${name}: line breaks are sent as the letters backslash n`);
}
assert.ok(get(requests.edit).includes("<section>\nShe was cold.\n</section>"));
assert.ok(get({ ...base, story: "", mode: "write" }).includes("Write the opening"));

// The preview app sends the request inside the plan. It must arrive once, as the request.
const viaPlan = get({ ...requests.edit, plan: { "WHAT THE AUTHOR WANTS FROM YOU NOW (follow this first)": "Shorter.", ...plan } });
assert.ok(viaPlan.endsWith("Shorter.") && viaPlan.split("Shorter.").length === 2);

// A passage over the limit is refused, not trimmed. The manuscript behind it can be any length.
assert.equal(buildAssistantPrompt({ ...requests.edit, content: "x".repeat(CONTENT_LIMIT + 1) }).ok, false);
assert.ok(buildAssistantPrompt({ ...requests.edit, content: "x".repeat(CONTENT_LIMIT) }).ok);
const long = "START " + "a".repeat(80000) + " END";
const shown = manuscriptExcerpt(long);
assert.ok(shown.includes("START") && shown.endsWith("END") && shown.includes("are not shown") && shown.length < 16000);

// Empty boxes stay empty: the assistant must not invent choices for the author.
assert.ok(get({ title: "T", plan: {}, mode: "write" }).includes("POINT OF VIEW: Not specified"));
// D-09
assert.equal(randomizeMissingContext({}, false).audience, "Young Adult");
assert.equal(randomizeMissingContext({ audience: "Adult" }, false).audience, "Adult");
console.log(`Writing assistant gets all ${keys.length} boxes, the author's request and the story: OK`);
