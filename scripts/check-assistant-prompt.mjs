// The writing assistant must read every story box, follow the author's request, and never cut a passage short.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { buildAssistantPrompt, CONTENT_LIMIT, manuscriptExcerpt, namesIn, namesNotUsedYet, LONG_MANUSCRIPT_LIMIT } from "../supabase/functions/_shared/assistant-prompt.ts";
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
  assert.ok(prompt.includes("Follow this first, over anything above:\nMake her braver.\n\nWHERE THE IDEAS COME FROM"), `${name}: the author's request is not last`);
  assert.ok(!prompt.includes("\\n"), `${name}: line breaks are sent as the letters backslash n`);
}
assert.ok(get(requests.edit).includes("<section>\nShe was cold.\n</section>"));
assert.ok(get({ ...base, story: "", mode: "write" }).includes("Write the opening"));

// The preview app sends the request inside the plan. It must arrive once, as the request.
const viaPlan = get({ ...requests.edit, plan: { "WHAT THE AUTHOR WANTS FROM YOU NOW (follow this first)": "Shorter.", ...plan } });
assert.ok(viaPlan.includes("over anything above:\nShorter.\n") && viaPlan.split("Shorter.").length === 2);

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

// Filling in every box must not make the request too long for the free AI. Story text gives way, no box does.
const { estimateTokens } = await import("../supabase/functions/_shared/assistant-prompt.ts");
const words = (n, tag) => tag + " " + "word ".repeat(n) + "END" + tag;
const fullPlan = { ...plan, ...Object.fromEntries(keys.map((k) => [k, words(24, k)])) };
const book = "The road went on. ".repeat(5000) + "LAST LINE";
for (const request of [{ ...requests.write, words: 350 }, { ...requests.edit, words: 700, content: "x ".repeat(2200) }]) {
  const roomy = get({ ...request, plan: fullPlan, story: book }), budget = request.words === 700 ? 4600 : 5000;
  assert.ok(estimateTokens(roomy) > budget, "The test book is too short to test anything");
  const tight = buildAssistantPrompt({ ...request, plan: fullPlan, story: book }, budget);
  assert.ok(tight.ok && estimateTokens(tight.prompt) <= budget, "A full plan does not fit the free AI: " + estimateTokens(tight.prompt));
  for (const key of keys) assert.ok(tight.prompt.includes("END" + key), "Cut short to fit: " + key);
  assert.ok(tight.prompt.includes("LAST LINE"));
}
// Choices the shared context has no name for still arrive as the author chose them.
const odd = get({ ...requests.write, plan: { ...plan, audience: "Children", length: "Series / multiple books" } });
assert.ok(odd.includes("INTENDED AUDIENCE: Children") && odd.includes("BOOK LENGTH: Series / multiple books"));
console.log("A plan with every box filled in still fits the free AI: OK");

// Ideas come from the author. People the author named and the story has not used are offered before anyone new.
assert.deepEqual(namesNotUsedYet({ cast: "Nell,  Ada, joss, captain Rowan enemies are 5 river clans ", antagonist: "Perry Vane " }, "Ada and Joss met Nellie."), ["Nell", "captain Rowan", "Perry Vane"]);
assert.deepEqual(namesNotUsedYet({}, "Ada."), []);
assert.deepEqual(namesIn("", "The road was long. Then she met Ada Reed by Low Bridge. Ada waved, and Ada Reed’s dog ran to Tom."), ["Ada Reed", "Low Bridge", "Tom"]);
assert.ok(get({ title: "Nora's story", description: "Isla betrays her sister Nora", plan: { pov: "First person" }, mode: "write" }).includes("The only names you may use are the ones in the author's notes and story above, such as "));
for (const [name, request] of Object.entries({ ...requests, opening: { ...base, story: "", mode: "write" } })) {
  assert.ok(get(request).includes("WHERE THE IDEAS COME FROM"), `${name}: nothing stops the AI from making things up`);
}
assert.ok(get({ ...base, plan: { cast: "Mara, Perry" }, mode: "write" }).includes("not in the story yet: Perry."));
// The paid AI is shown the whole book.
const whole = buildAssistantPrompt({ ...requests.write, story: book }, Infinity, LONG_MANUSCRIPT_LIMIT);
assert.ok(whole.ok && whole.prompt.includes(book) && !whole.prompt.includes("are not shown"));
console.log("Writing assistant takes its ideas from the author's own story: OK");
