// Who pays for the writing tools (story-ai): the real server code and the real database functions, with a stand-in AI.
// run.sh runs it after the games, on the same throwaway database.
import pg from "pg";
import { DB, pool } from "./supabase-stand-in.mjs";
const G: any = globalThis;
const OWNER = "11111111-1111-4111-8111-111111111111", ANN = "22222222-2222-4222-8222-222222222222", BEN = "33333333-3333-4333-8333-333333333333";
const ENV: any = { SUPABASE_URL: "http://sb", SUPABASE_SERVICE_ROLE_KEY: "k", GROQ_API_KEY: "a", CLOUDFLARE_API_TOKEN: "d", CLOUDFLARE_ACCOUNT_ID: "e" };
let handler: any; G.DB = DB; G.Deno = { env: { get: (k: string) => ENV[k], toObject: () => ENV }, serve: (h: any) => handler = h };
console.error = () => {}; console.warn = () => {}; const say = console.log; console.log = () => {};
const slow = setTimeout; G.setTimeout = (f: any, ms = 0, ...a: any[]) => slow(f, ms / 100, ...a);
const boss = new pg.Pool({ options: "-c role=postgres" }); const sql = async (q: string, a: any[] = []) => (await boss.query(q, a)).rows;
let AI: () => any = () => "The rain stopped.", asked = 0;
G.fetch = async () => {
  asked++; const r = AI(); if (r instanceof Error) throw r;
  return r?.status ? new Response(JSON.stringify({ error: { message: "busy" } }), { status: r.status })
    : new Response(JSON.stringify({ choices: [{ message: { content: r }, finish_reason: "stop" }], usage: { prompt_tokens: 900, completion_tokens: 300 } }));
};
await import("./fn/story-ai/index.ts");
let failed = 0, done = 0; const ok = (name: string, v: any) => { if (v) done++; else failed++; say((v ? "  PASS " : "  FAIL ") + name); };
const ask = async (who: string, extra: any = {}) => {
  const r: Response = await handler(new Request("http://x", { method: "POST", headers: { authorization: who ? "Bearer user:" + who : "" }, body: JSON.stringify({ title: "Rain", story: "It rained.", instruction: "Go on", words: 100, ...extra }) }));
  return { http: r.status, ...(await r.json()) };
};
const coins = async (id: string) => (await sql("select balance from wallets where user_id=$1", [id]))[0]?.balance;
const setCoins = (id: string, n: number) => sql("insert into wallets(user_id,balance) values ($1,$2) on conflict (user_id) do update set balance=$2", [id, n]);
const used = async (id: string) => (await sql("select used from storyverse_ai_usage where user_id=$1", [id]))[0]?.used;
for (const id of [OWNER, ANN, BEN]) { await sql("insert into auth.users(id) values ($1) on conflict do nothing", [id]); await setCoins(id, 5); }
await sql("insert into admins(user_id) values ($1) on conflict do nothing", [OWNER]);
await sql("delete from storyverse_subscriptions"); await sql("delete from storyverse_ai_usage");
await sql("insert into storyverse_subscriptions(user_id,status,current_period_start) values ($1,'beta',date_trunc('month',now())),($2,'beta',date_trunc('month',now()))", [BEN, OWNER]);

say("\nThe writing tools");
let r = await ask(ANN); ok("without Plus: one credit from the wallet", r.http === 200 && r.text === "The rain stopped." && r.credits === 4 && !r.plusMember && r.plusRemaining === null && await coins(ANN) === 4);
r = await ask(BEN); ok("with Plus: the month pays, not the wallet", r.http === 200 && r.plusRemaining === 99 && r.credits === null && await coins(BEN) === 5);
AI = () => ({ status: 503 }); r = await ask(BEN); ok("a failure gives the month's use back", r.http === 502 && /given back/.test(r.error) && r.plusRemaining === 99 && await used(BEN) === 1 && await coins(BEN) === 5);
await sql("update storyverse_ai_usage set used=99 where user_id=$1", [BEN]); AI = () => "The rain stopped.";
r = await ask(BEN); ok("the 100th use is still the month's", r.http === 200 && r.plusRemaining === 0 && r.credits === null && await coins(BEN) === 5);
r = await ask(BEN); ok("the 101st: the wallet pays, and the answer says so", r.http === 200 && r.credits === 4 && r.plusMember && r.plusRemaining === 0 && await coins(BEN) === 4 && await used(BEN) === 100);
for (const [name, bad] of [["the AI is busy", () => ({ status: 503 })], ["no connection", () => new Error("fetch failed")], ["an empty answer", () => "  "]] as [string, () => any][]) {
  AI = bad; r = await ask(BEN); ok(name + ": the credit goes back to the wallet, and the month stays used up", r.http === 502 && /given back/.test(r.error) && r.credits === 4 && r.plusRemaining === 0 && await coins(BEN) === 4 && await used(BEN) === 100);
}
AI = () => "The rain stopped."; await setCoins(BEN, 1); const two = await Promise.all([ask(BEN), ask(BEN)]);
ok("two at once with one credit: one is answered, and the wallet never goes below nothing", two.filter((x) => x.http === 200).length === 1 && two.filter((x) => x.http === 402).length === 1 && await coins(BEN) === 0);
asked = 0; r = await ask(BEN); ok("both used up: 402, it says both, and no AI is asked", r.http === 402 && /both used up/.test(r.error) && r.credits === 0 && asked === 0);
await setCoins(ANN, 0); r = await ask(ANN); ok("out of credits without Plus: 402", r.http === 402 && /out of credits/.test(r.error) && !r.plusMember && asked === 0);
await sql("insert into storyverse_ai_usage(user_id,period_start,used) values ($1,date_trunc('month',now()),100) on conflict (user_id) do update set used=100", [OWNER]);
r = await ask(OWNER); ok("the owner, month used up: credits pay too", r.http === 200 && r.credits === 4 && await coins(OWNER) === 4);
AI = () => ({ status: 503 }); r = await ask(OWNER); ok("the owner, every AI down: nothing is lost", r.http === 502 && r.credits === 4 && await coins(OWNER) === 4);
ok("not logged in: 401", (await ask("")).http === 401);
await sql("update storyverse_ai_usage set period_start=date_trunc('month',now())-interval '1 month' where user_id=$1", [BEN]); await setCoins(BEN, 3); AI = () => "The rain stopped.";
r = await ask(BEN); ok("a new month: the month pays again", r.http === 200 && r.plusRemaining === 99 && await coins(BEN) === 3);
say(`\n${done} passed, ${failed} failed`); await boss.end(); await pool.end(); process.exit(failed ? 1 : 0);
