// The owner's phone alerts: right words, plain text only, and never anything that can stop a batch.
import assert from "node:assert/strict";
import { alertOwner, cleanPhone, eventAlert, newKey, b64, sealed, signed } from "../supabase/functions/_shared/push.ts";
for (const kind of ["signin", "joined", "comment", "reader", "stopped", "money", "recap"]) {
  const alert = eventAlert({ kind, id: "1", name: "Mira\n\u202eX", title: "A\u0000B", text: "x".repeat(500), reason: "y".repeat(500), count: 2 });
  assert.ok(alert.title && alert.body.length < 230 && !/[\u0000-\u001f\u202e]/.test(alert.title + alert.body), kind);
  assert.ok(alert.url.startsWith("./"));
}
assert.equal(eventAlert({ kind: "other" }), null);
assert.equal(eventAlert({ kind: "recap", chapters: 1, readers: 0, comments: 2, joined: 1 }).body, "1 bot chapter, 0 readers, 2 comments, 1 new account.");
assert.equal(cleanPhone({ endpoint: "http://127.0.0.1/", keys: {} }), null);
const pair = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]);
const phone = cleanPhone({ endpoint: "https://fcm.googleapis.com/x", keys: { p256dh: b64(await crypto.subtle.exportKey("raw", pair.publicKey)), auth: b64(new Uint8Array(16)) } });
assert.ok((await sealed("hello", phone)).length > 86 && (await signed(phone.endpoint, await newKey())).startsWith("vapid t="));
assert.equal(await alertOwner({ from() { throw new Error("database down"); } }, { title: "a", body: "b" }), 0);
console.log("Phone alerts are plain, private and cannot stop a batch: OK");
