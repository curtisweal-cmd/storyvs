// The store, against a stand-in Stripe and database.   node --experimental-strip-types scripts/check-store.mjs
import { readFileSync, writeFileSync, mkdtempSync, cpSync, rmSync } from "node:fs"; import { createHmac } from "node:crypto";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const OWNER = "11111111-1111-4111-8111-111111111111", READER = "22222222-2222-4222-8222-222222222222";
let bad = 0; const ok = (n, v) => { if (!v) bad++; console.log((v ? "  PASS " : "  FAIL ") + n); };
const dir = mkdtempSync(join(tmpdir(), "store-")); writeFileSync(join(dir, "package.json"), '{"type":"module"}');
let run = 0, sent = [], added = [];
globalThis.fakeClient = () => ({ auth: { getUser: async (t) => ({ data: { user: t === "owner" ? { id: OWNER, email: "o@x.ca" } : t === "reader" ? { id: READER, email: "r@x.ca" } : null } }) },
  from: (table) => { const q = { id: null, select: () => q, eq: (_c, v) => { q.id = v; return q; }, upsert: async () => ({}), maybeSingle: async () => ({ data: table === "admins" && q.id === OWNER ? { user_id: OWNER } : null }) }; return q; },
  rpc: async (_n, a) => { added.push(a); return { error: null }; } });
globalThis.fetch = async (url, init = {}) => { sent.push({ url: String(url), body: new URLSearchParams(init.body || "") });
  return new Response(JSON.stringify(/\/prices\//.test(url) ? { active: true, currency: "cad", unit_amount: 699, recurring: { interval: "month", interval_count: 1 } } : /customers/.test(url) ? { id: "cus_1" } : { url: "https://checkout.stripe.com/x" })); };
async function load(fn, secrets) {
  const all = { SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "s", ...secrets }; let serve;
  globalThis.Deno = { env: { get: (k) => all[k], toObject: () => all }, serve: (f) => { serve = f; } };
  const at = join(dir, "r" + ++run); cpSync("supabase/functions", at, { recursive: true }); const file = join(at, fn, "index.ts");
  writeFileSync(file, readFileSync(file, "utf8").replace(/import \{ createClient \} from "npm:[^"]+";/, "const createClient = (globalThis as any).fakeClient;"));
  await import(pathToFileURL(file).href); return serve;
}
const LIVE = "sk_" + "live_abc", TEST = "sk_" + "test_abc";
const ask = async (serve, who, body) => { sent = []; const r = await serve(new Request("http://x", { method: "POST", headers: { Authorization: "Bearer " + who }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
const session = () => sent.find((x) => /checkout/.test(x.url))?.body;
let s = await load("storyverse-billing", { STRIPE_SECRET_KEY: LIVE }), r = await ask(s, "reader", { action: "buy_pack", pack: "writer" });
ok("closed: a reader cannot buy credits, and Stripe is not asked", r.status === 503 && !sent.length);
r = await ask(s, "reader", { action: "checkout" }); ok("closed: a reader cannot join Plus", r.status === 503 && !sent.length);
r = await ask(s, "nobody", { action: "buy_pack", pack: "writer" }); ok("not logged in: refused", r.status === 401);
r = await ask(s, "owner", { action: "buy_pack", pack: "writer", price: 1 }); ok("closed: the owner can test it, at the real price", r.status === 200 && session().get("line_items[0][price]") === "price_1UsRi8Ro79W76r1QlTANECSK" && session().get("metadata[user_id]") === OWNER);
r = await ask(s, "owner", { action: "buy_pack", pack: "million" }); ok("a made-up pack is refused", r.status === 400 && !sent.length);
r = await ask(s, "owner", { action: "checkout" }); ok("Plus uses the real monthly price", r.status === 200 && session().get("line_items[0][price]") === "price_1UsRi1Ro79W76r1QqOQ3VG2p" && session().get("success_url").startsWith("https://storyvs.ca/"));
s = await load("storyverse-billing", { STRIPE_SECRET_KEY: LIVE, STORE_OPEN: "yes" }); r = await ask(s, "reader", { action: "buy_pack", pack: "starter" }); ok("open: a reader can buy", r.status === 200 && session().get("metadata[user_id]") === READER);
s = await load("storyverse-billing", { STRIPE_SECRET_KEY: TEST, STORE_OPEN: "yes" }); await ask(s, "reader", { action: "buy_pack", pack: "starter" }); ok("a test key uses the test price", session().get("line_items[0][price]") === "price_1Uns7d2KtEohAknPcaHFSup7");
s = await load("storyverse-billing", { STRIPE_SECRET_KEY: "sbp_wrong", STORE_OPEN: "yes" }); r = await ask(s, "owner", { action: "checkout" }); ok("a wrong key takes no payment", r.status === 503 && !sent.length);
const hook = async (serve, over = {}, live = true, sign = "whsec") => { added = []; const text = JSON.stringify({ type: "checkout.session.completed", livemode: live, data: { object: { id: "cs_1", mode: "payment", payment_status: "paid", amount_total: 799, currency: "cad", metadata: { user_id: READER, pack: "writer" }, ...over } } }), t = Math.floor(Date.now() / 1000);
  return (await serve(new Request("http://x/payments/stripe-webhook", { method: "POST", headers: { "Stripe-Signature": `t=${t},v1=${createHmac("sha256", sign).update(t + "." + text).digest("hex")}` }, body: text }))).status; };
const p = await load("payments", { STRIPE_SECRET_KEY: LIVE, STRIPE_WEBHOOK_SECRET: "whsec" });
ok("a paid pack gives its credits", await hook(p) === 200 && added.length === 1 && added[0].p_credits === 100 && added[0].p_user === READER);
await hook(p, { amount_total: 1 }); ok("too little money gives nothing", !added.length);
await hook(p, { payment_status: "unpaid" }); ok("not paid gives nothing", !added.length);
await hook(p, {}, false); ok("a test payment gives nothing in the real store", !added.length);
await hook(p, { mode: "subscription", metadata: {} }); ok("joining Plus is not counted as a pack", !added.length);
ok("a forged message is refused", await hook(p, {}, true, "wrong") === 400 && !added.length);
const list = await (await p(new Request("http://x/payments/packs"))).json(); ok("the price list shows no Stripe ids", list.packs.length === 3 && !/price_/.test(JSON.stringify(list)));
rmSync(dir, { recursive: true, force: true }); if (bad) process.exit(1);
