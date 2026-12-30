// The Control Matrix: every setting on the screen is a rule the server knows, and the reverse.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { cleanRules, namesIn, newBookNote, RELAY_CHAPTERS, RULE_OPTIONS, rulesNote, USUAL_RULES, withQuotes } from "../supabase/functions/_shared/bot-rules.ts";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
assert.equal(RELAY_CHAPTERS, 8);
assert.deepEqual(cleanRules({ words: 99, pov: "x", new_names: "no" }), USUAL_RULES);
const page = read("assets/control-matrix.js");
for (const [key, options] of Object.entries(RULE_OPTIONS)) {
  const row = page.match(new RegExp(`k:'${key}'.*?o:(\\[\\[.*\\]\\])`))?.[1]; assert.ok(row, key);
  assert.deepEqual(eval(row).map(([v]) => v), [...options], key);
}
assert.equal(rulesNote(USUAL_RULES), "");
assert.equal(newBookNote({ ...USUAL_RULES, new_names: false }, ["Ada"]), "");
assert.deepEqual(namesIn([[{ name: "Ada" }, { name: "Ada" }], null, [{}]]), ["Ada"]);
assert.equal(withQuotes(`"Don't," she said. "It's 'fine'."`, "curly"), "“Don’t,” she said. “It’s ‘fine’.”");
assert.equal(withQuotes("“Don’t,”", "straight"), `"Don't,"`);
assert.equal(withQuotes(`"a"`, "asis"), `"a"`);
const sql = read("supabase/migrations/20261230115240_bot_rules.sql");
assert.ok(/enable row level security/.test(sql) && /revoke all on public\.bot_rules from public, anon, authenticated/.test(sql));
console.log("The bots' rules are in order.");
