// New fantasy books are set in the Ninefold Expanse, older books are left alone, and the ready text never breaks a batch.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inWorld, isWorldGenre, markWorld, WORLD_NOTE, WORLD_PLAN } from "../supabase/functions/_shared/world.ts";
import { loreNote, namePoolNote, readLore } from "../supabase/functions/_shared/lore.ts";
import { readyText, textOwner } from "../supabase/functions/_shared/alert.ts";
assert.ok(isWorldGenre("dark fantasy") && isWorldGenre("fantasy") && !isWorldGenre("contemporary romance"));
assert.ok(!inWorld({ world: "A quiet village", premise: "nine wells" }) && inWorld({ world: markWorld("Ash and salt.") }));
assert.equal(markWorld(markWorld("Ash.")), markWorld("Ash."));
for (const land of ["Ashline", "Deepshelf", "Ironholds", "Highreach", "Glassfield", "Doorlands", "Redcourt", "Oldwalk", "Longroad"]) assert.ok(WORLD_NOTE.includes(land), land);
assert.ok(WORLD_PLAN.includes(WORLD_NOTE));
const text = readyText("Brenda’s story", 4, 6, true);
assert.ok(text.length < 160 && /^[\x20-\x7e]+$/.test(text), text);
assert.equal(await textOwner("x", () => { throw new Error("must not send without secrets"); }), false);
globalThis.Deno = { env: { get: (n) => ({ TWILIO_ACCOUNT_SID: "AC1", TWILIO_AUTH_TOKEN: "t", TWILIO_FROM: "+1", OWNER_PHONE: "+2" })[n] } };
assert.equal(await textOwner("hi", async (url, init) => { assert.ok(url.includes("AC1") && init.body.get("To") === "+2"); return { ok: true }; }), true);
assert.equal(await textOwner("hi", async () => { throw new Error("down"); }), false);
const bot = readFileSync(new URL("../supabase/functions/story-bot/index.ts", import.meta.url), "utf8");
assert.ok(bot.includes("inWorld(plan) ? WORLD_NOTE") && bot.includes("isWorldGenre(bookGenre) ? [WORLD_PLAN"));
// The owner's own lore: only approved entries of the owner's own world, never too long, and never in the way.
const asked = [];
const db = (rows, fail) => ({ from: (table) => {
  const q = { select: () => q, order: () => q, limit: () => q, eq: (c, v) => { asked.push([table, c, v]); return q; },
    maybeSingle: async () => fail ? { data: null, error: { message: "down" } } : { data: rows[table]?.[0] ?? null, error: null },
    then: (f, g) => Promise.resolve({ data: rows[table] || [], error: null }).then(f, g) };
  return q;
} });
const lore = await readLore(db({ worlds: [{ id: 5 }], world_lore: [{ category: "item", name: "The Lamp", body: "It\nnever  goes out." }], world_names: [{ kind: "person_first", value: "Tamsin" }, { kind: "person_first", value: "Bram" }, { kind: "place", value: "Low Ferry" }] }), "me");
assert.deepEqual(asked, [["worlds", "owner_id", "me"], ["worlds", "name", "The Ninefold Expanse"], ["world_lore", "world_id", 5], ["world_lore", "approved", true], ["world_names", "world_id", 5]]);
assert.ok(loreNote(lore).includes("- The Lamp (item): It never goes out."));
assert.ok(namePoolNote(lore, ["Bram Holt"]).includes("First names: Tamsin\nPlaces: Low Ferry"));
assert.equal(loreNote(await readLore(db({}, true), "me")) + namePoolNote(await readLore(db({}), "me")), "");
const long = { entries: Array.from({ length: 50 }, (_, i) => ({ category: "event", name: "E" + i, body: "x".repeat(i === 0 ? 2000 : 300) })), names: [] };
assert.ok(loreNote(long).length < 2700 && loreNote(long).includes("E1 "));
console.log("The Ninefold Expanse reaches new fantasy books only, and the ready text is safe: OK");
