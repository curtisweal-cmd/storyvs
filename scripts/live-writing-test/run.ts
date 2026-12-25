// Whole live-writing runs: the real server code and the real database functions, with a stand-in AI.
//   sh scripts/live-writing-test/run.sh
import { DB, pool, sql } from "./supabase-stand-in.mjs";
import { splitStory } from "./fn/story-bot-live/split.ts";
const G: any = globalThis;
const OWNER = "11111111-1111-4111-8111-111111111111", GUEST = "22222222-2222-4222-8222-222222222222";
const ENV: any = { SUPABASE_URL: "http://sb", SUPABASE_SERVICE_ROLE_KEY: "k", BOT_SCHEDULE_TOKEN: "tok", GROQ_API_KEY: "a", OPENROUTER_API_KEY: "b", CLOUDFLARE_API_TOKEN: "d", CLOUDFLARE_ACCOUNT_ID: "e", BOT_LIVE_ENABLED: "true" };
const H: any[] = []; G.DB = DB; G.Deno = { env: { get: (k: string) => ENV[k], toObject: () => ENV }, serve: (h: any) => H.push(h) };
console.error = () => {}; console.warn = () => {};
// Waits between tries pass fifty times as fast.
const slow = setTimeout; G.setTimeout = (f: any, ms = 0, ...a: any[]) => slow(f, ms / 50, ...a);

// ---- the stand-in AI
const nth = (k: number) => "z" + [...String(k)].map((d) => "abcdefghij"[+d]).join("");
let salt = 0;
const prose = (n: number, tag = "word") => { salt += 7919; return Array.from({ length: Math.ceil(n / 100) }, (_, i) => Array.from({ length: Math.min(100, n - i * 100) }, (_, j) => i === 0 && j === 3 ? tag : nth(salt + i * 100 + j)).join(" ") + ".").join("\n\n"); };
const AREAS = ["scenes", "characters", "dialogue", "prose", "emotion", "pacing", "continuity", "plan", "pull"];
const review = (score = 93, extra: any = {}) => JSON.stringify({ score, verdict: score >= 90 ? "approve" : "revise", marks: Object.fromEntries(AREAS.map((a) => [a, { mark: score / 10, quote: "q" }])), problems: score < 90 ? [{ issue: "The middle drags.", fix: "Cut it." }] : [], blocking: [], ...extra });
type Call = { kind: string; prompt: string; service: string; model: string; tokens: number; paid: boolean };
const kindOf = (p: string) => /Review this novel plan/.test(p) ? "plan_check" : /Review this chapter/.test(p) ? "check" : /THE RECORD SO FAR/.test(p) ? "record" : /to the editor's notes/.test(p) ? "repair" : /The author changed/.test(p) && /<draft>/.test(p) ? "fix" : /WRITE NOW/.test(p) ? "write" : "plan";
const editOf = (p: string, word: string) => { const old = p.split("<draft>\n").pop()!.trim().split(/\s+/).slice(6, 16).join(" "); return `<<<OLD\n${old}\n===\n${word} ${old}\n>>>`; };
const usual = (c: Call): string => {
  if (c.kind === "plan") {
    const n = Number(c.prompt.match(/"chapters": \[(\d+) object/)![1]), from = Number(c.prompt.match(/, chapter (\d+)/)![1]);
    return JSON.stringify({ title: "The Salt Road", blurb: "b", premise: "Ada carries salt over the mountain. ".repeat(6), setting: "s", hero: "Ada", conflict: "c", characters: [{ name: "Ada", role: "carrier", speech: "short" }], ending_plan: "home", chapters: Array.from({ length: n }, (_, i) => ({ number: from + i, title: `Mile ${from + i}`, goal: `goal ${from + i}`, beats: ["one", "two"] })), continuity: "Ada has the salt." });
  }
  if (c.kind === "record") return JSON.stringify({ summaries: [...c.prompt.matchAll(/<chapter position="(\d+)">/g)].map((m) => ({ position: Number(m[1]), summary: `What happened at ${m[1]}, told in enough words to be of use.` })), continuity: "Ada has the salt and a sore foot.", people: "Ada: carrier", ...(/"affects"/.test(c.prompt) ? { change: "Ada is now called Edda.", affects: [3], replan: true } : {}) });
  if (c.kind === "check" || c.kind === "plan_check") return review();
  if (c.kind === "repair" || c.kind === "fix") return editOf(c.prompt, "MENDED");
  return prose(2600);
};
let AI: (c: Call) => any = usual; const calls: Call[] = [];
const PRICE: any = { usageMetadata: { promptTokenCount: 5000, candidatesTokenCount: 4000, thoughtsTokenCount: 500 } };
G.fetch = async (url: string, init: any = {}) => {
  if (String(url).endsWith("/functions/v1/story-review")) return H[1](new Request(url, { method: "POST", headers: init.headers, body: init.body }));
  const b = JSON.parse(init.body), paid = String(url).includes("googleapis");
  const prompt = paid ? b.contents[0].parts[0].text : b.messages[1].content;
  const service = paid ? "gemini" : String(url).includes("groq") ? "groq" : String(url).includes("cloudflare") ? "cloudflare" : "openrouter";
  const c = { kind: kindOf(prompt), prompt, service, model: paid ? "gemini" : b.model || String(url), tokens: Math.ceil(init.body.length / 4), paid }; calls.push(c);
  const r = await AI(c);
  if (r?.status) return new Response(JSON.stringify({ error: { message: r.msg || "busy" } }), { status: r.status });
  return new Response(JSON.stringify(paid ? { candidates: [{ content: { parts: [{ text: r }] }, finishReason: "STOP" }], ...PRICE } : { choices: [{ message: { content: r }, finish_reason: "stop" }], usage: { prompt_tokens: 9, completion_tokens: 9 } }));
};
await import("./fn/story-bot-live/index.ts"); await import("./fn/story-review/index.ts");

// ---- helpers
let failed = 0, done = 0; const ok = (name: string, v: any) => { if (!v) failed++; else done++; console.log((v ? "  PASS " : "  FAIL ") + name); };
const call = async (who: string, b: any) => { const r: Response = await H[0](new Request("http://x", { method: "POST", headers: { authorization: "Bearer " + who }, body: JSON.stringify(b) })); return { http: r.status, ...await r.json() }; };
const me = "user:" + OWNER, guest = "user:" + GUEST;
const run1 = async () => (await sql("select * from bot_runs order by created_at desc limit 1"))[0];
const secs = async () => sql("select s.* from bot_sections s join (select run_id from bot_runs order by created_at desc limit 1) r using (run_id) order by position");
const story = async (id: number) => (await sql("select * from stories where id=$1", [id]))[0];
/** One tick of the timer, with any wait already over. */
const tick = async () => { const r = await run1(); await sql("update bot_runs set next_step_at=now() where run_id=$1", [r.run_id]); return call("tok", { action: "tick", run_id: r.run_id }); };
const until = async (f: (r: any) => any, max = 60) => { let n = 0; for (; n < max; n++) { const r = await run1(); if (await f(r)) return n; await tick(); } return -1; };
const stop = async () => { const r = await run1(); if (r && r.status !== "ended") await call(me, { action: "stop", run_id: r.run_id }); };
const fresh = async () => { await stop(); AI = usual; calls.length = 0; delete ENV.BOT_LIVE_AUDIENCE; ENV.BOT_LIVE_ENABLED = "true"; delete ENV.GOOGLE_PAID_PLAN; delete ENV.GEMINI_API_KEY; G.WORKER_AGE = 0; await sql("delete from ai_spend"); await sql("delete from ai_reservations"); };
const addStory = async (body: string, title = "Mine") => (await sql("insert into stories(user_id,title,genre,body,edited_body,published) values ($1,$2,'Mystery',$3,$3,false) returning id", [OWNER, title, body]))[0].id;
const own = (list: any[]) => list.every((s) => !s.checker_bot || !s.writer_bots.includes(s.checker_bot));
const title = (t: string) => console.log("\n" + t);
await sql("delete from bot_runs"); await sql("delete from stories"); await sql("delete from admins");
for (const id of [OWNER, GUEST]) await sql("insert into auth.users(id) values ($1) on conflict do nothing", [id]);
await sql("insert into admins(user_id) values ($1)", [OWNER]);
const timerOn = async () => (await sql("select active from cron.job where jobname='storyvs-live-writing'"))[0].active;

title("1 a new book of 2 chapters, free AI only");
const acc = await call(me, { action: "access" }); ok("the owner may use it, and it is ready", acc.allowed && acc.owner && acc.ready && acc.on && acc.first === "wren" && acc.second === "quill");
ok("the timer is off with no run", !(await timerOn()));
let r = await call(me, { action: "start", chapters: 2, genre: "Fantasy", wheel: { direction: "A salt carrier crosses the mountain" } }); ok("it starts", r.http === 200 && r.run_id);
ok("the timer is on during a run", await timerOn());
const steps = await until((x) => x.status === "ended"); let x = await run1(), list = await secs(), st = await story(x.story_id);
ok("two chapters, then it ends by itself", steps > 0 && x.written === 2 && /finished/.test(x.status_reason) && list.length === 2);
ok("the timer is off again", !(await timerOn()));
ok("the story has a title and both chapters in order", st.title === "The Salt Road" && /^Chapter 1 — Mile 1\n\n[\s\S]+\n\nChapter 2 — Mile 2\n\n/.test(st.body) && st.body === st.edited_body && st.body === list.map((s) => s.gap + s.raw).join(""));
ok("it is still private", st.published === false);
ok("two different bots wrote", list[0].writer_bots[0] !== list[1].writer_bots[0]); ok("someone else checked each chapter", list.every((s) => s.checker_bot) && own(list));
ok("the direction reaches planner, writer and checker", ["plan", "write", "check", "plan_check"].every((k) => calls.some((c) => c.kind === k && /salt carrier crosses/i.test(c.prompt))));
ok("no paid AI", calls.every((c) => !c.paid)); console.log(`  (${steps} steps, ${calls.length} AI calls)`);
const seen = await call(me, { action: "state" }); ok("the page gets both chapters", seen.sections.length === 2 && seen.sections[1].raw.length > 5000 && seen.run.status === "ended");
const again = await call(me, { action: "state", known: Object.fromEntries(seen.sections.map((s: any) => [s.id, s.version])) }); ok("words the page already has are not sent again", again.sections.every((s: any) => s.raw === undefined));

title("2 every story splits and joins back exactly");
const odd = ["", "Just words, no headings.\n", "\n\n  Chapter 1\n\nHi\n\n\nChapter 2: Two\nYo  \n\n", "A foreword.\n\nChapter One — Dawn\n\ntext\r\n\r\nChapter Twenty-one\n\nmore", "Chapter 1 — Old\n\nWords. \n\n\n\nChapter 2 — Old2\n\nMore.  ", "**Chapter 3: Bold**\n\nx\n# Chapter 4\ny", "Chapter one was long, he said, and she laughed at him for saying so, because it was in truth the shortest of all of them.\nNo.", "Chapter 1\nChapter 2\n\n\n"];
ok("all of them", odd.every((t) => splitStory(t).map((p) => p.gap + p.raw).join("") === (t.trim() ? t : ""))); ok("headings are found", splitStory(odd[3]).map((p) => p.number).join() === ",1,21" && splitStory(odd[5]).map((p) => p.title).join() === "Bold,");

title("3 going on with a story of mine");
await fresh(); const mine = "A foreword.\n\nChapter 1 — Dawn\n\nMy own words here.\n\n\nChapter 2 — Noon\n\nMore of mine.  \n"; let id = await addStory(mine);
r = await call(me, { action: "start", story_id: id, chapters: 1 }); ok("it starts and changes nothing", (await story(id)).body === mine);
await until((y) => y.status === "ended"); st = await story(id);
ok("chapter 3 is added after my words, which are the same to the letter", st.body.startsWith(mine) && /Chapter 3 — Mile 3\n\n/.test(st.body.slice(mine.length)));
ok("all three pieces were read in one call", calls.filter((c) => c.kind === "record").length === 1); ok("my title is kept", st.title === "Mine");

title("4 I open a chapter while a reply is on its way");
await fresh(); r = await call(me, { action: "start", chapters: 3 }); await until((y) => y.step?.stage === "check"); let target = (await secs())[0], opened: any;
AI = async (c) => { if (c.kind === "check" && !opened) opened = await call(me, { action: "open", section_id: target.id }); return usual(c); };
await tick(); list = await secs(); ok("I get the draft so far", opened.raw.startsWith("Chapter 1 — Mile 1") && opened.raw.length > 5000); ok("the late reply is refused", list[0].raw === opened.raw && list[0].version === opened.version && list[0].held_at);
AI = usual; const words = opened.raw + "\n\nMy last line, no more.";
let sv = await call(me, { action: "save", section_id: target.id, version: opened.version, raw: words }); ok("my words are saved", sv.saved && (await story((await run1()).story_id)).body === words);
const late = await sql("select bot_save_section($1,$2,gen_random_uuid(),0,'Chapter 1 x','{}') a", [target.id, opened.version]); ok("a bot with the old version is refused", late[0].a !== "ok");
sv = await call(me, { action: "save", section_id: target.id, version: opened.version, raw: "an old phone copy" }); ok("an old copy of my own is refused, and I get the newer one", sv.saved === false && sv.raw === words);
await tick(); await tick(); x = await run1(); ok("the next chapter waits for me", x.status === "waiting" && /chapter 1/.test(x.status_reason));
title("5 “Bots, finish it”");
const badRun = await run1(); await call(me, { action: "release", section_id: target.id, finished: false }); await sql("update bot_runs set lease=gen_random_uuid(), lease_until=now()+interval '1 minute', status='on' where run_id=$1", [badRun.run_id]); const lease = (await run1()).lease;
const changed = await sql("select bot_save_section($1,$2,$3,$4,$5,'{\"writers\":[\"wren\"],\"checker\":\"onyx\",\"score\":95}') a", [target.id, sv.version, lease, (await run1()).owner_edit_seq, words.replace("My last line", "Our last line") + " More."]); ok("a reply that changes one of my words is refused", changed[0].a === "owner_words"); await sql("update bot_runs set lease=null, lease_until=null, step=null");
const asked = calls.length; await until(async () => (await secs())[0].state === "done"); list = await secs(); ok("the bots add to it and keep every word of mine", list[0].raw.startsWith(words) && list[0].raw.length > words.length + 500); ok("they were shown where I stopped", calls.slice(asked).some((c) => c.kind === "write" && c.prompt.includes("My last line, no more."))); ok("nobody checked their own words", own(list));

title("6 I change chapter 2 after chapter 3 is written");
await fresh(); id = await addStory("Chapter 1\n\nA.\n\nChapter 2\n\nB is here.\n\nChapter 3\n\nC follows."); await call(me, { action: "start", story_id: id, chapters: 4 }); await until((y) => y.written === 1);
list = await secs(); const two = list[1], four = list[3]; const o2 = await call(me, { action: "open", section_id: two.id }); await call(me, { action: "save", section_id: two.id, version: o2.version, raw: o2.raw.replace("B is here", "Edda is here") }); await call(me, { action: "release", section_id: two.id, finished: true });
AI = (c) => c.kind === "record" && /"affects"/.test(c.prompt) ? JSON.stringify({ ...JSON.parse(usual(c)), affects: [3, 4] }) : usual(c);
const from = calls.length; await until(() => calls.slice(from).some((c) => c.kind === "plan")); list = await secs();
ok("the change is noted", /Edda/.test(list[1].change_note)); ok("the bots saw what I put in and took out", calls.slice(from).some((c) => c.kind === "record" && /PUT IN:\nEdda is here\./.test(c.prompt) && /TAKEN OUT:\nB is here\./.test(c.prompt)));
ok("later chapters are marked", list[2].flags.may_not_match === 2 && list[3].flags.may_not_match === 2); ok("what comes next is planned again", calls.slice(from).some((c) => c.kind === "plan" && /Edda/.test(c.prompt)));
const f = await call(me, { action: "fix_later", run_id: (await run1()).run_id }); ok("only the bots' chapter can be fixed, not mine", f.chapters === 1); await until(async () => !(await secs())[3].fix_asked && (await secs())[3].flags.may_not_match === undefined, 12); list = await secs();
ok("it is mended in place", list[3].id === four.id && /MENDED/.test(list[3].raw) && list[3].raw.length < four.raw.length + 60 && list[2].raw === "Chapter 3\n\nC follows."); ok("mending is not counted as a new chapter", (await run1()).written === 1 && own(list));
AI = usual; await until((y) => y.step?.stage === "check"); const o1 = await call(me, { action: "open", section_id: (await secs())[0].id }); await call(me, { action: "save", section_id: o1.id, version: o1.version, raw: o1.raw + " New." }); await call(me, { action: "release", section_id: o1.id, finished: true });
const drafted = (await run1()).step.raw, checksBefore = calls.filter((c) => c.kind === "check").length; await until((y) => y.written === 2); ok("a draft made before my edit is checked again, not lost", (await secs()).some((s) => s.raw === drafted) && calls.filter((c) => c.kind === "check").length > checksBefore);

title("7 a weak chapter");
await fresh(); AI = (c) => c.kind === "check" ? review(70) : usual(c); await call(me, { action: "start", chapters: 5 }); await until((y) => y.status === "paused"); list = await secs(); x = await run1();
ok("one repair, then it is kept and marked with the reason", calls.filter((c) => c.kind === "repair").length === 3 && list[0].flags.needs_a_look && /drags/.test(list[0].flags.why) && list[0].score < 90);
ok("three in a row stop the bots for me", x.written === 3 && /3 chapters in a row/.test(x.status_reason)); ok("whoever repaired it did not check it", own(list)); await call(me, { action: "carry_on", run_id: x.run_id }); AI = usual; await until((y) => y.status === "ended"); ok("Carry on finishes the book", (await run1()).written === 5);
await fresh(); let seenChecks = 0; AI = (c) => c.kind === "check" ? review(seenChecks++ ? 60 : 80) : usual(c); await call(me, { action: "start", chapters: 1 }); await until((y) => y.status === "ended"); list = await secs(); ok("a repair that made it worse is thrown away", list[0].score === 80 && !/MENDED/.test(list[0].raw) && list[0].flags.needs_a_look);
await fresh(); seenChecks = 0; AI = (c) => c.kind === "check" ? review(seenChecks++ ? 95 : 80) : usual(c); await call(me, { action: "start", chapters: 1 }); await until((y) => y.status === "ended"); list = await secs(); ok("one that passed after its repair is not marked", list[0].score === 95 && /MENDED/.test(list[0].raw) && !list[0].flags.needs_a_look && list[0].writer_bots.length >= 1 && own(list));

title("8 pause, carry on, stop");
await fresh(); await call(me, { action: "start", chapters: 2 }); await until((y) => !y.step && y.next_step_at && calls.some((c) => c.kind === "plan_check")); let paused = false;
AI = async (c) => { if (c.kind === "write" && !paused) { paused = true; await call(me, { action: "pause", run_id: (await run1()).run_id }); } return usual(c); };
await until(() => paused); x = await run1(); ok("nothing new reaches the story", x.status === "paused" && (await story(x.story_id)).body === "" && x.step?.raw.length > 5000); ok("the timer is off", !(await timerOn())); const wrote = calls.filter((c) => c.kind === "write").length;
ok("a tick does nothing while paused", (await tick()).skipped && calls.filter((c) => c.kind === "write").length === wrote); await call(me, { action: "carry_on", run_id: x.run_id }); await until((y) => y.written === 1); ok("Carry on uses the draft that was kept", (await secs())[0].raw === x.step.raw);
await call(me, { action: "stop", run_id: x.run_id }); await sql("update stories set body='I edit freely again' where id=$1", [x.story_id]); ok("after Stop the story is mine again", (await story(x.story_id)).edited_body !== undefined);

title("9 a worker dies, and two come at once");
await fresh(); await call(me, { action: "start", chapters: 1 }); await until((y) => y.step?.stage === "check"); x = await run1(); await sql("select * from bot_live_claim($1)", [x.run_id]); ok("no second worker while the first may be alive", (await tick()).skipped);
await sql("update bot_runs set lease_until=now()-interval '1 second'"); await until((y) => y.status === "ended"); list = await secs(); ok("the step is done again, once", list.length === 1 && list[0].version === 1 && (await run1()).written === 1);
await fresh(); await call(me, { action: "start", chapters: 1 }); x = await run1(); AI = async (c) => { await new Promise((z) => slow(z, 60)); return usual(c); }; const both = await Promise.all([1, 2, 3].map(() => call("tok", { action: "tick", run_id: x.run_id }))); ok("three ticks at once, one worker", both.filter((b) => b.started).length === 1 && calls.length === 1);

title("10 the normal page during a run");
const block = async (q: string) => { try { await sql(q, [x.story_id]); return ""; } catch (e: any) { return e.message; } };
ok("Save is refused", /Live writing/.test(await block("update stories set body='old copy' where id=$1"))); ok("Publish is refused", /Stop them/.test(await block("update stories set published=true where id=$1"))); ok("a new title is fine", !(await block("update stories set title='Renamed' where id=$1")));

title("11 the AI is out, busy or broken");
await fresh(); await call(me, { action: "start", chapters: 1 }); AI = () => ({ status: 503, msg: "high demand" }); await tick(); x = await run1(); ok("it waits and tries again", x.status === "on" && x.busy_count === 1 && Date.parse(x.next_step_at) > Date.now() + 10000);
await until((y) => y.status === "paused", 25); x = await run1(); ok("after 20 tries it stops with the reason", x.status === "paused" && /20 times/.test(x.status_reason));
AI = usual; await call(me, { action: "carry_on", run_id: x.run_id }); await until((y) => y.status === "ended"); ok("Carry on finishes it", (await run1()).written === 1);
// A bot that is out for the day comes back at 00:05 UTC. Run in the last minutes before that, the wait is too short to be one,
// so for this case it is always noon.
const clock = Date.now, toNoon = new Date(clock()).setUTCHours(12, 0, 0, 0) - clock(); Date.now = () => clock() + toNoon;
await fresh(); await call(me, { action: "start", chapters: 1 }); AI = () => ({ status: 429, msg: "daily limit reached, retry in 5h" }); for (let i = 0; i < 6 && (await run1()).status !== "waiting"; i++) await tick(); x = await run1(); ok("with every free bot out it waits by itself", x.status === "waiting" && /free AI is used up/.test(x.status_reason)); ok("the timer stays on for that", await timerOn()); Date.now = clock;
await fresh(); await call(me, { action: "start", chapters: 1 }); AI = (c) => c.kind === "plan" && calls.filter((y) => y.kind === "plan").length < 3 ? "no json here ".repeat(40) : usual(c); await until((y) => y.status === "ended"); ok("a broken plan is asked for again", (await run1()).written === 1);
await fresh(); await call(me, { action: "start", chapters: 1 }); AI = (c) => c.kind === "plan_check" ? review(50) : usual(c); await until((y) => y.status === "paused", 12); x = await run1(); ok("three poor plans stop it with the reason", /three tries/.test(x.status_reason) && calls.filter((c) => c.kind === "plan").length === 3); ok("the planner was told what was wrong", calls.some((c) => c.kind === "plan" && /drags/.test(c.prompt)));
await fresh(); await call(me, { action: "start", chapters: 1 }); await until((y) => !y.step && calls.some((c) => c.kind === "plan_check")); G.WORKER_AGE = 60000; const n0 = calls.length; await tick(); ok("an old worker does not begin a chapter it cannot finish", calls.length === n0); G.WORKER_AGE = 0;

title("12 paid AI");
const pay = () => { ENV.GOOGLE_PAID_PLAN = "yes"; ENV.GEMINI_API_KEY = "c"; };
await fresh(); pay(); await call(me, { action: "start", chapters: 1 }); AI = (c) => c.paid ? usual(c) : { status: 503 }; await tick(); ok("not used unless I ask for it", calls.every((c) => !c.paid));
await fresh(); pay(); await call(me, { action: "start", chapters: 1, paid: true }); AI = (c) => c.paid ? usual(c) : { status: 503 }; await until((y) => y.status === "ended"); const paidRows = await sql("select sum(cents) c, count(*)::int n, bool_and(function_name like 'story-bot-live%') l from ai_spend where cents>0"); ok("used as the backup when I do, and written down as live writing", (await run1()).written === 1 && paidRows[0].n >= 4 && paidRows[0].l); ok("nothing stays reserved", !(await sql("select 1 from ai_reservations")).length); ok("a paid bot does not check itself either", own(await secs()));
await fresh(); pay(); await sql("insert into ai_spend(provider,model,function_name,input_tokens,output_tokens,cents) values ('gemini','m','story-bot-live:write',1,1,99.9)"); await call(me, { action: "start", chapters: 1, paid: true }); AI = (c) => c.paid ? usual(c) : { status: 503 }; await tick(); ok("the dollar a day holds", calls.every((c) => !c.paid)); await fresh();
await sql("insert into ai_spend(provider,model,function_name,input_tokens,output_tokens,cents) select 'groq','m','x',1,1,0.5 from generate_series(1,1500)"); ok("a ledger of 1,500 rows is added up whole", (await DB.rpc("ai_month_spend_cents")).data === 750);
const pair = await Promise.all([1, 2].map(() => DB.rpc("ai_reserve_paid", { p_cents: 40, p_month_cap: 800, p_feature: "live", p_day_cap: null }))); ok("two workers want the last cents: one gets them", pair.filter((p) => p.data[0].id).length === 1);

title("13 who may use it");
await fresh(); ok("a stranger is turned away", (await call("nobody", { action: "state" })).http === 401); r = await call(guest, { action: "start", chapters: 1 }); ok("another account may not start", r.http === 409 && /not open/.test(r.error)); ok("nor by the timer's action", (await call(guest, { action: "tick", run_id: OWNER })).http === 409);
id = await addStory("Chapter 1\n\nPrivate."); await call(me, { action: "start", story_id: id, chapters: 1 }); x = await run1(); const s1 = (await secs())[0];
const tries = await Promise.all([{ action: "open", section_id: s1.id }, { action: "save", section_id: s1.id, version: 1, raw: "x" }, { action: "release", section_id: s1.id }, { action: "versions", section_id: s1.id }, { action: "versions", section_id: s1.id, version: 1 }, { action: "fix_later", run_id: x.run_id }, { action: "pause", run_id: x.run_id }, { action: "stop", run_id: x.run_id }, { action: "carry_on", run_id: x.run_id }].map((b) => call(guest, b)));
ok("every action on my story is refused to them", tries.every((t) => t.http === 409 && !JSON.stringify(t).includes("Private"))); ok("they see no run", (await call(guest, { action: "state" })).run === null); ok("they cannot start on my story even when it is open to everyone", await (async () => { ENV.BOT_LIVE_AUDIENCE = "everyone"; const t = await call(guest, { action: "start", story_id: id }); return t.http === 409; })());
r = await call(guest, { action: "start", chapters: 50, paid: true }); const gr = await run1(); ok("open to everyone: they may start, with free AI and up to 10 chapters", r.run_id && gr.user_id === GUEST && gr.paid_daily_cents === 0 && gr.planned_chapters === 3); await until((y) => y.status === "ended"); ok("their book is finished too", (await run1()).written === 3 && (await story((await run1()).story_id)).user_id === GUEST);
delete ENV.BOT_LIVE_AUDIENCE; await sql("update bot_runs set created_at=now() where run_id=$1", [x.run_id]); await sql("insert into admins(user_id) values ($1)", [GUEST]); await tick(); ok("a second admins row stops the run", (await run1()).status === "paused"); await sql("delete from admins where user_id=$1", [GUEST]);
ENV.BOT_LIVE_ENABLED = "false"; ok("switched off: no start, no tick, no carry on", (await call("tok", { action: "tick", run_id: x.run_id })).http === 423 && (await call(me, { action: "carry_on", run_id: x.run_id })).http === 409); ok("Stop still works", (await call(me, { action: "stop", run_id: x.run_id })).status === "ended"); ok("and nothing starts", (await call(me, { action: "start" })).http === 409);

title("14 before the database update");
ENV.BOT_LIVE_ENABLED = "true"; const real = DB.from; DB.from = ((t: string) => t.startsWith("bot_runs") ? { select: () => ({ limit: async () => ({ error: { code: "PGRST205", message: "no table" } }), eq: () => ({ order: () => ({ limit: () => ({ maybeSingle: async () => ({ error: { code: "PGRST205", message: "no table" } }) }) }) }) }) } : real(t)) as any;
ok("the page is told it is not set up", (await call(me, { action: "access" })).ready === false && (await call(me, { action: "state" })).not_ready === true); DB.from = real;
const longest = Math.max(...calls.filter((c) => c.kind === "write").map((c) => c.tokens)); console.log(`\n  (longest question to a writer: about ${longest} tokens)`);
ok("nothing was ever published", !(await sql("select 1 from stories where published")).length);
console.log(failed ? `\n${failed} FAILED` : `\nAll ${done} live-writing checks passed.`); await pool.end(); process.exit(failed ? 1 : 0);
