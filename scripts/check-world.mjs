// New fantasy books are set in the Ninefold Expanse, older books are left alone, and the ready text never breaks a batch.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inWorld, isWorldGenre, markWorld, WORLD_NOTE, WORLD_PLAN } from "../supabase/functions/_shared/world.ts";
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
assert.ok(bot.includes("inWorld(plan) ? WORLD_NOTE") && bot.includes("isWorldGenre(bookGenre) ? WORLD_PLAN"));
console.log("The Ninefold Expanse reaches new fantasy books only, and the ready text is safe: OK");
