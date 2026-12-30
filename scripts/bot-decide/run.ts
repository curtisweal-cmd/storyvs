// Approving, turning down and editing single chapters, against the real tables and database functions in test-copy/schema.sql.
//   sh scripts/bot-decide/run.sh      (needs `npm i @electric-sql/pglite` somewhere, with PGLITE pointing at its folder)
import { readFileSync } from "node:fs";
const { PGlite } = await import(process.env.PGLITE + "/dist/index.js");
const { pgcrypto } = await import(process.env.PGLITE + "/dist/contrib/pgcrypto.js");
const { decideChapters } = await import("../fn/_shared/decide.ts");
const pg = new PGlite({ extensions: { pgcrypto } });
await pg.exec(`create schema auth;create schema extensions;create schema storage;create role anon;create role authenticated;create role service_role;
 create table auth.users(id uuid primary key,email text,created_at timestamptz default now(),raw_user_meta_data jsonb,email_confirmed_at timestamptz);
 create function auth.uid() returns uuid language sql as 'select null::uuid';create function auth.role() returns text language sql as $$select 'service_role'$$;create function auth.jwt() returns jsonb language sql as $$select '{}'::jsonb$$;`);
const schema = readFileSync(process.env.SCHEMA!, "utf8");
let skipped = 0;
for (const part of schema.split(/;\s*\n(?=(?:create|alter|grant|revoke|insert|comment|set|drop|do)\b)/i)) try { await pg.exec(part + ";"); } catch (e) { skipped++; if (/bot_|stor|novel/.test(part.slice(0, 120))) console.log("skipped:", part.slice(0, 90).replace(/\n/g, " "), "|", (e as Error).message); }
// The approval step as it is live now. The test copy's one is older.
const phase3 = readFileSync(process.env.PHASE3!, "utf8"), live = phase3.match(/create or replace function public\.approve_story_bot_batch[\s\S]*?end \$function\$;|create or replace function public\.approve_story_bot_batch[\s\S]*?end \$\$;/i);
if (!live) throw new Error("The live approval step was not found.");
await pg.exec(live[0]);
const ME = "11111111-1111-4111-8111-111111111111";
await pg.exec(`insert into auth.users(id) values('${ME}');insert into admins(user_id) values('${ME}');insert into bot_config(bot_id${(await pg.query("select column_name from information_schema.columns where table_name='bot_config' and is_nullable='NO' and column_default is null and column_name<>'bot_id'")).rows.map((r: any) => "," + r.column_name).join("")}) values('dark_fantasy'${",'x'".repeat((await pg.query("select 1 from information_schema.columns where table_name='bot_config' and is_nullable='NO' and column_default is null and column_name<>'bot_id'")).rows.length)}) on conflict do nothing;`).catch((e: Error) => console.log("setup", e.message));

// The few Supabase calls decide.ts makes, as SQL. `die` stops the worker just before the nth write.
let die = 0, writes = 0;
const cell = (v: any) => v !== null && typeof v === "object" ? JSON.stringify(v) : v;
const db: any = {
  from(table: string) {
    let op = "select", cols = "*", val: any; const where: string[] = [], args: any[] = [];
    const q: any = {
      select(c: string) { cols = c; return q; }, update(v: any) { op = "update"; val = v; return q; }, insert(v: any) { op = "insert"; val = v; return q; },
      eq(c: string, v: any) { args.push(v); where.push(`${c}=$${args.length}`); return q; }, neq(c: string, v: any) { args.push(v); where.push(`${c}<>$${args.length}`); return q; },
      like(c: string, v: any) { args.push(v); where.push(`${c} like $${args.length}`); return q; },
      async run() {
        if (op !== "select" && die && ++writes === die) throw new Error("WORKER DIED");
        const w = where.length ? " where " + where.join(" and ") : ""; let sql = `select ${cols} from ${table}${w}`;
        const all = [...args], put = (v: any) => { all.push(cell(v)); return "$" + all.length; };
        if (op === "update") sql = `update ${table} set ${Object.entries(val).map(([k, v]) => `${k}=${put(v)}`).join(",")}${w} returning ${cols}`;
        if (op === "insert") sql = `insert into ${table}(${Object.keys(val).join(",")}) values(${Object.values(val).map(put).join(",")}) returning ${cols}`;
        try { return { data: (await pg.query(sql, all)).rows.map((r: any) => ({ ...r, ...(r.id ? { id: Number(r.id) } : {}), ...(r.started_at?.toISOString ? { started_at: r.started_at.toISOString() } : {}) })), error: null }; } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
      },
      async single() { const r = await q.run(); return r.error ? r : r.data.length === 1 ? { data: r.data[0], error: null } : { data: null, error: { message: "not one row" } }; },
      async maybeSingle() { const r = await q.run(); return r.error ? r : { data: r.data[0] || null, error: null }; },
      then(f: any, g: any) { return q.run().then(f, g); },
    };
    return q;
  },
  async rpc(name: string, a: any) {
    if (die && name === "approve_story_bot_batch" && ++writes === die) throw new Error("WORKER DIED");
    try { return { data: Object.values((await pg.query(`select ${name}(${Object.keys(a).map((k, i) => `${k}=>$${i + 1}`)})`, Object.values(a))).rows[0] as any)[0], error: null }; } catch (e) { return { data: null, error: { message: (e as Error).message } }; }
  },
};
let failed = 0; const ok = (name: string, v: unknown) => { if (!v) failed++; console.log((v ? "  PASS " : "  FAIL ") + name); };
const T = (n: number) => `Chapter ${n}: Title ${n}\n\nWords of chapter ${n}, *slanted*.   \n\nMore of ${n}.\n\n===\n\nThe end of ${n}.`;
let nth = 0;
async function batch(over: any = {}, state: any = {}) {
  const id = `00000000-0000-4000-8000-${String(++nth).padStart(12, "0")}`, count = state.count ?? 3, first = state.start_number ?? 1;
  const s = { stage: "finalize_recheck", title: "Ledger " + nth, description: "Blurb", context: { genre: "Dark fantasy", chapterHeading: "Chapter 1", pov: "Third person limited" }, plan: { premise: "P", world: "W" }, cast: [{ name: "Ada" }], continuity: "facts", plan_chapters: [], story_id: null, existing_body: "", start_number: first,
    written: Array.from({ length: count }, (_, i) => ({ number: first + i, title: "Title " + (first + i), body: T(first + i), provider: "wren", checker: "quill", reviewScore: 80 })), ...state };
  await pg.query("insert into bot_batches(batch_id,bot_id,start_chapter,end_chapter,status,review_state,blocked_reason,idempotency_key,chapters_written,working_state) values($1,'dark_fantasy',$2,$3,$4,$5,'Paused: x',$6,$7,$8)", [id, first, first + count - 1, over.status || "blocked", over.review_state || "blocked", "dark-fantasy:manual:" + id, count, JSON.stringify(s)]);
  return id;
}
const row = async (id: string) => (await pg.query("select * from bot_batches where batch_id=$1", [id])).rows[0] as any;
const stories = async () => (await pg.query("select * from stories order by id")).rows as any[];
const say = (id: string, decision: string, ns: number[], more: any = {}) => decideChapters(db, ME, { batch_id: id, decision, chapters: ns.map((n) => ({ number: n, was: T(n), ...more })) });
const want = (n: number) => `Chapter ${n} — Title ${n}\n\nWords of chapter ${n}, *slanted*.\n\nMore of ${n}.\n\nThe end of ${n}.`;

console.log("one at a time, a new book");
let id = await batch(), a: any = await say(id, "approve", [2]);
ok("chapter 2 waits for chapter 1", a.status === 409 && /chapter 1 first/.test(a.body.error) && (await stories()).length === 0);
a = await say(id, "approve", [1]); let s = await stories(), r = await row(id);
ok("chapter 1 starts the book, private", a.status === 200 && s.length === 1 && s[0].published === false && s[0].body === want(1) && s[0].user_id === ME);
ok("says so", a.body.message === `Chapter 1 added to ${s[0].title}. Not published.` && a.body.ended_batch === true && a.body.left === 2);
ok("the rest waits as an ordinary batch", r.status === "reviewed" && r.review_state === "awaiting_approval" && r.locked_until === null && r.working_state.chapters.length === 2 && Number(r.working_state.story_id) === Number(s[0].id) && r.working_state.expected_body === want(1));
a = await say(id, "turn_down", [2]); r = await row(id); ok("turned down, words kept, story untouched", a.status === 200 && r.working_state.decided.find((d: any) => d.number === 2).body === T(2) && (await stories())[0].body === want(1));
await pg.query("update stories set body=body||' My line.',edited_body=body||' My line.',title='Renamed',story_plan='{\"mine\":1}' where id=$1", [s[0].id]);
a = await say(id, "approve", [3]); s = await stories(); r = await row(id);
ok("added after the owner's own changes, which stay", a.status === 200 && s.length === 1 && s[0].body === want(1) + " My line.\n\n" + want(3) && s[0].title === "Renamed" && s[0].story_plan.mine === 1);
ok("batch closed, turned down words still there", r.status === "approved" && r.working_state.decided.length === 3 && r.working_state.decided.find((d: any) => d.number === 2).body === T(2));
a = await say(id, "approve", [2]); ok("a late change of mind is refused once later chapters are in", a.status === 409 && /no longer fits/.test(a.body.error) && (await stories())[0].body === s[0].body);
a = await say(id, "approve", [3]); ok("the same tap twice adds nothing", a.status === 200 && (await stories())[0].body === s[0].body);

console.log("all in one tap");
id = await batch({}, { count: 10 }); a = await say(id, "approve", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]); s = await stories(); let mine = s[s.length - 1];
ok("10 chapters in order, private", a.status === 200 && mine.body === Array.from({ length: 10 }, (_, i) => want(i + 1)).join("\n\n") && mine.published === false);
ok("at most three saved versions", Number((await pg.query("select count(*) c from story_versions where story_id=$1", [mine.id])).rows[0].c) <= 3);
r = await row(id); ok("batch closed", r.status === "approved" && r.review_state === "owner_approved" && r.chapters_approved === 10);
id = await batch({}, { count: 11 }); a = await say(id, "approve", Array.from({ length: 11 }, (_, i) => i + 1)); ok("11 is refused", a.status === 400);
a = await decideChapters(db, ME, { batch_id: id, decision: "approve", chapters: [{ number: 1, was: "other words" }] }); ok("words that changed are refused", a.status === 409 && /changed after you opened/.test(a.body.error) && (await row(id)).status === "blocked" && (await row(id)).locked_until === null);

console.log("the worker dies at any point, then the same tap again");
for (let at = 1; at < 12; at++) {
  const before = (await stories()).length; id = await batch(); die = at; writes = 0; a = await say(id, "approve", [1]).catch(() => ({ status: 0 })); const hit = writes >= die; die = 0;
  await pg.query("update bot_batches set locked_until=null where batch_id=$1", [id]);
  const b: any = await say(id, "approve", [1, 2]); s = await stories(); r = await row(id);
  ok(`write ${at}${hit ? "" : " (none)"}: one book, two chapters`, b.status === 200 && s.length === before + 1 && s[s.length - 1].body === want(1) + "\n\n" + want(2) && r.working_state.chapters.length === 1);
  if (!hit) break;
}
ok("no stray batch left waiting", (await pg.query("select 1 from bot_batches where idempotency_key like 'approve:%' and status='reviewed'")).rows.length === 0);

console.log("adding to a book already begun");
const old = Number((await pg.query("insert into stories(user_id,title,genre,body,edited_body) values($1,'Old','Mystery','Chapter 1 — A\n\nOne.  ','Chapter 1 — A\n\nOne.  ') returning id", [ME])).rows[0].id);
const book = { story_id: old, existing_body: "Chapter 1 — A\n\nOne.  ", start_number: 2, count: 2, draft: "Half of four" };
id = await batch({}, book); a = await say(id, "approve", [2]); ok("a book that no bot holds is refused plainly", a.status === 409 && (await stories()).find((x) => Number(x.id) === old).body.endsWith("One.  "));
await pg.query("insert into novels(bot_id,title,status,story_id,user_id,genre) values('dark_fantasy','Old','approved',$1,$2,'Mystery')", [old, ME]);
a = await decideChapters(db, ME, { batch_id: id, decision: "approve", chapters: [{ number: 4, was: "Half of four" }] }); ok("the unfinished draft says why", a.status === 409 && /not finished/.test(a.body.error));
a = await decideChapters(db, ME, { batch_id: id, decision: "edit", chapters: [{ number: 2, was: T(2), body: "My own chapter two." }] }); r = await row(id);
ok("an edit is saved and the paused batch can still go on", a.status === 200 && r.status === "blocked" && r.working_state.stage === "finalize_recheck" && r.working_state.written[0].body === "My own chapter two." && r.working_state.written[1].body === T(3));
a = await decideChapters(db, ME, { batch_id: id, decision: "approve", chapters: [{ number: 2, was: "My own chapter two." }, { number: 3, was: T(3) }] }); mine = (await stories()).find((x) => Number(x.id) === old); r = await row(id);
ok("added on, own words first, genre kept", a.status === 200 && mine.body === "Chapter 1 — A\n\nOne.  \n\nChapter 2 — Title 2\n\nMy own chapter two.\n\n" + want(3) && mine.genre === "Mystery" && mine.title === "Old");
ok("the unfinished draft is kept", r.working_state.unfinished_draft.body === "Half of four" && r.working_state.unfinished_draft.number === 4);
id = await batch({}, { story_id: 9999, start_number: 3 }); a = await say(id, "approve", [3]); ok("a deleted story is explained", a.status === 409 && /was deleted/.test(a.body.error));
a = await say(id, "turn_down", [3, 4, 5]); r = await row(id); ok("everything turned down: closed, words kept", a.status === 200 && r.review_state === "owner_rejected" && r.working_state.decided.every((d: any) => d.body));
await pg.query("update stories set published=true where id=$1", [old]).catch(() => 0); id = await batch({}, { story_id: old, start_number: 4 }); a = await say(id, "approve", [4]); ok("a published story is never added to", a.status === 409 && /published/.test(a.body.error));

console.log("a batch that ends the book");
const record = async (sid: any) => (await pg.query("select abandoned,status_detail from novels where story_id=$1", [sid])).rows[0] as any;
id = await batch(); await say(id, "approve", [1, 2, 3]); const ending = Number((await row(id)).working_state.story_id), soFar = (await stories()).find((x) => Number(x.id) === ending).body;
ok("an ordinary batch leaves the book open", (await record(ending)).abandoned === false);
id = await batch({}, { story_id: ending, start_number: 4, end_number: 6, existing_body: soFar, owner_pick: { finish: true, chapters: 3 } });
await say(id, "approve", [4]); ok("a chapter before the last does not finish it", (await record(ending)).abandoned === false && (await record(ending)).status_detail !== "Finished");
a = await say(id, "approve", [5, 6]); ok("the last chapter finishes it, private", a.status === 200 && (await record(ending)).abandoned === true && (await record(ending)).status_detail === "Finished" && (await stories()).find((x) => Number(x.id) === ending).published === false);
id = await batch({}, { story_id: ending, start_number: 7, end_number: 9, existing_body: "" }); await say(id, "approve", [7]); ok("writing on opens it again", (await record(ending)).abandoned === false && (await record(ending)).status_detail !== "Finished");

console.log("a finished batch, and who may do this");
id = await batch(); await say(id, "turn_down", [1]); a = await decideChapters(db, ME, { batch_id: id, decision: "edit", chapters: [{ number: 2, was: T(2), body: "New two." }] }); r = await row(id);
ok("an edit reaches the copy that approving uses", a.status === 200 && r.status === "reviewed" && r.working_state.versions[0].body === "Chapter 2 — Title 2\n\nNew two.");
const direct = await db.rpc("approve_story_bot_batch", { p_batch_id: id }); ok("the older whole-batch approve still works on it", !direct.error && (await stories()).some((x) => x.body === "Chapter 2 — Title 2\n\nNew two.\n\n" + want(3)));
id = await batch(); a = await say(id, "turn_down", [1]); a = await say(id, "approve", [1]); ok("turned down, then approved after all", a.status === 200);
id = await batch({ status: "running" }); a = await say(id, "approve", [1]); ok("refused while the bots work", a.status === 409 && /Pause/.test(a.body.error) && (await row(id)).status === "running");
id = await batch(); await pg.query("update bot_batches set locked_until=now()+interval '1 minute' where batch_id=$1", [id]); a = await say(id, "approve", [1]); ok("refused while a step holds it, and the hold stays", a.status === 409 && (await row(id)).locked_until !== null);
id = await batch(); a = await decideChapters(db, "22222222-2222-4222-8222-222222222222", { batch_id: (await batch({ status: "reviewed", review_state: "awaiting_approval" }, { stage: "awaiting_approval", user_id: ME, chapters: [{ number: 1, title: "A", body: "x" }] })), decision: "approve", chapters: [{ number: 1, was: "x" }] }); ok("someone else is refused", a.status === 403);
console.log("two books with one name");
{ const twin = { title: "Same Name" }, names = async () => (await pg.query("select title from novels where title like 'Same Name%' order by title")).rows.map((x: any) => x.title).join("|");
const one = await batch({}, twin), two = await batch({}, twin), three = await batch({}, twin);
await say(one, "approve", [1]); a = await say(two, "approve", [1]); ok("the second one goes in under its own name", a.status === 200 && await names() === "Same Name|Same Name (2)");
a = await say(two, "approve", [2]); ok("its next chapter goes in the same book", a.status === 200 && await names() === "Same Name|Same Name (2)");
a = await say(three, "approve", [1, 2]); ok("a third is numbered on", a.status === 200 && await names() === "Same Name|Same Name (2)|Same Name (3)");
const made = (await stories()).filter((x) => String(x.title).startsWith("Same Name")); ok("three separate private stories, the first one untouched", made.length === 3 && made.every((x) => !x.published) && made.find((x) => x.title === "Same Name")?.body === want(1)); }
ok("nothing was ever published", (await stories()).filter((x) => x.published).every((x) => Number(x.id) === old));
console.log(failed ? `\n${failed} FAILED` : "\nall passed", `(schema parts skipped: ${skipped})`); process.exit(failed ? 1 : 0);
