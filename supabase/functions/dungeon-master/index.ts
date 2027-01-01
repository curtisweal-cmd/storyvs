import "../_shared/dungeon-engine.js";
import { admin, env, generate, workerTimeLeftMs } from "../_shared/ai.ts";
import { estimateTokens } from "../_shared/assistant-prompt.ts";
import { WRITERS } from "../_shared/writers.ts";

// The Ninefold Expanse: the Game Master. The rules are in dungeon-engine.js. This file rolls the die, looks after the
// credit, asks the AI for the next scene and saves it. The app sends what the player picked, never how it went.
// One scene is one credit, and every scene that does not reach the player gives it back.

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { ...cors, "Content-Type": "application/json" } });

type Choice = { t: string; act: string; stat: number; risk: number };
type Scene = { text: string; choices: Choice[] };
// deno-lint-ignore no-explicit-any
type State = any;
type Past = { did: string | null; text: string };
type Game = { id: string; title: string; turn: number; state: State; scene: Scene };
type Result = { grade: string; events: string[] };
/** member: paid from the month's Plus uses. spent: a Plus member whose month is used up, so their own credits pay. */
type Money = { member: boolean; left: number; spent?: boolean };
// deno-lint-ignore no-explicit-any
const E = (globalThis as any).DungeonEngine as {
  clean(s: unknown): State; act(s: State, c: unknown, dice: number[]): Result & { state: State };
  wake(s: State): State; growing(s: State): boolean; growth(s: State): Choice[]; SYSTEM: string;
  prompt(s: State, past: Past[], did: string, result?: Result): string;
  parse(raw: string, s: State): { state: State; events: string[]; scene: Scene };
};

/** The last scenes the Game Master is shown. The facts in the game carry everything older. */
const LAST_SCENES = 6;
const MOST_BYTES = 80000;
const REPLY_TOKENS = 900;
/** Groq counts the question, the reply and 1,500 for thinking against 8,000 tokens a minute. */
const QUESTION_TOKENS = 5400;
/** Both tries together. Supabase stops a function after 150 seconds, and the turn is held for 180. */
const SCENE_MS = 115000;
/** Everybody but the owner is answered by Groq alone, as in story-ai. The other free bots run on Cloudflare, which charges the owner. */
const NOT_GROQ = WRITERS.filter((w) => w.service !== "groq").map((w) => w.id);

/** Words from the app. Without < and > nobody can close the <player> mark and talk to the Game Master as if they were the game. */
function plain<T>(v: T): T {
  if (typeof v === "string") return v.replace(/[<>]/g, "") as T;
  if (Array.isArray(v)) return v.map(plain) as T;
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) as T;
  return v;
}
/** The database refuses half an emoji, which cutting a text to length can leave, and the null character. */
function savable<T>(v: T): T {
  // "\ufffd" is the usual mark for a letter that could not be read.
  return JSON.parse(JSON.stringify(v), (_k, x) => typeof x === "string"
    ? x.replace(/\u0000/g, "").replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, "\ufffd") : x);
}
const line = (v: unknown, max: number) => typeof v === "string" ? plain(v).replace(/[\u0000-\u001f\u007f]+/g, " ").trim().slice(0, max) : "";
const story = (v: unknown, max: number) => typeof v === "string" ? plain(v).replace(/\r/g, "").replace(/[\u0000-\u0009\u000b-\u001f\u007f]/g, " ").trim().slice(0, max) : "";
const whole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** Three nine-sided dice, each side as likely as the next. The rules decide how many of them count. */
function dice(): number[] {
  const out: number[] = [], b = new Uint8Array(1);
  while (out.length < 3) { crypto.getRandomValues(b); if (b[0] < 252) out.push(b[0] % 9 + 1); }
  return out;
}

const ATTACK = /\b(attack|strike|hit|punch|kick|stab|slash|shoot|swing at|cut down|kill|fight|smash|bash|lunge at|headbutt|behead)\b/i;
const NOT_ATTACK = /\b(don['’]?t|do not|not|never|no|without|stop|avoid|refuse|instead of|rather than)\b/i;
/** What the player typed, as a choice. The Game Master still sees every word of it. */
function spoken(t: string, state: State): unknown {
  if (state.foes.length && ATTACK.test(t) && !NOT_ATTACK.test(t)) return { t, act: "strike", stat: /\bshoot\b/i.test(t) ? "Agility" : "Might", risk: 1 };
  return { t, act: "do", stat: "Wits", risk: 1 };
}

const rpc = async (name: string, args: Record<string, unknown>): Promise<Game | null> => {
  const { data, error } = await admin.rpc(name, args);
  if (error) throw new Error(`${name}: ${error.message}`);
  return data?.[0] ?? null;
};
async function current(id: string, user: string): Promise<Game | null> {
  const { data, error } = await admin.from("dungeon_games").select("id,title,turn,state,scene").eq("id", id).eq("user_id", user).gt("turn", 0).maybeSingle();
  if (error) throw new Error("dungeon_games: " + error.message);
  return data;
}
async function lastScenes(id: string): Promise<Past[]> {
  const { data, error } = await admin.from("dungeon_turns").select("did,text").eq("game_id", id).order("n", { ascending: false }).limit(LAST_SCENES);
  if (error) throw new Error("dungeon_turns: " + error.message);
  return (data || []).reverse();
}
const shown = ({ id, title, turn, state, scene }: Game) => ({ id, title, turn, state, scene });
const movedOn = (game: Game, extra = {}) => json({ error: "That turn was already played. Here is where the tale is now.", game: shown(game), ...extra }, 409);

/** The paid AI is the owner's own money, so it only answers the owner. */
async function isOwner(id: string): Promise<boolean> {
  const { data, error } = await admin.from("admins").select("user_id").eq("user_id", id).limit(1);
  if (error) console.warn("dungeon-master could not check the owner:", error.message);
  return !!data?.length;
}

const wallet = (m: Money) => ({ credits: m.member ? null : m.left, plusMember: m.member || !!m.spent, plusRemaining: m.member ? m.left : m.spent ? 0 : null });
/** Takes one credit: Plus members from their month first and then, when the month is used up, from their wallet. Everyone else from their wallet. */
async function spend(user: string): Promise<Money | Response> {
  const { data: plus, error: plusErr } = await admin.rpc("sv_spend_plus_credit", { p_user: user });
  if (plusErr) return json({ error: "Could not check your membership allowance. Try again." }, 500);
  if (plus?.member && plus.allowed) return { member: true, left: Number(plus.remaining) };
  const spent = !!plus?.member;
  const { data, error } = await admin.rpc("sv_spend_credit", { p_user: user });
  if (error) return json({ error: "Could not check your credits. Try again." }, 500);
  if (data === null) return json({
    error: spent ? "This month's Plus AI uses and your credits are both used up. Your game is saved. It can go on when your month starts again, or when you have credits."
      : "You're out of credits. Your game is saved, and it can go on when you have more.", ...wallet({ member: false, left: 0, spent }) }, 402);
  return { member: false, left: Number(data), spent };
}
/** Gives the credit back. It says so only when it did. */
async function refund(user: string, m: Money): Promise<{ money: Money; said: string }> {
  const { data, error } = await admin.rpc(m.member ? "sv_refund_plus_credit" : "sv_refund_credit", { p_user: user });
  if (error) {
    console.error("dungeon-master could not give a credit back to", user, error.message);
    return { money: m, said: "Your credit could not be given back just now. Tell us and we will put it right." };
  }
  const n = Number(data ?? 0);
  return { money: { ...m, left: m.member ? Math.max(0, 100 - n) : n }, said: "Your credit was given back." };
}

/** Asks for the next scene. An answer that cannot be read is asked for once more; nothing unread is ever saved. */
async function nextScene(user: string, state: State, past: Past[], did: string, result?: Result) {
  const scenes = [...past];
  let prompt = E.prompt(state, scenes, did, result);
  while (scenes.length > 1 && estimateTokens(E.SYSTEM + prompt) > QUESTION_TOKENS) { scenes.shift(); prompt = E.prompt(state, scenes, did, result); }
  const owner = await isOwner(user), until = Date.now() + SCENE_MS;
  let lead: string | undefined;
  for (let again = 0; ; again++) {
    // paid "never" alone is not story-ai's free path: Cloudflare's free bots would still be asked, on the owner's bill.
    // Leaving out every bot that is not on Groq makes it the same: Groq only, no cost, and nothing sent anywhere else.
    // The name is not "story-ai...": ai.ts keeps the day's last 10 cents, and the extra of a test day, for that name,
    // and they are for the owner's writing, not for games. When the day's money is used up, Groq answers the owner too.
    const reply = await generate({
      system: E.SYSTEM, prompt, maxTokens: REPLY_TOKENS, temperature: 0.8, lead,
      ...(owner ? { paid: "first" as const, paidLead: "deepseek", avoid: ["glm", ...NOT_GROQ] } : { paid: "never" as const, avoid: NOT_GROQ }),
      budgetMs: Math.max(1, Math.min(again ? SCENE_MS : 75000, until - Date.now())), attemptMs: 45000,
    }, "dungeon-master", 20);
    try {
      const scene = E.parse(reply.text, state);
      console.log("dungeon-master ok via", reply.bot);
      return scene;
    } catch (e) {
      console.warn(`dungeon-master: ${reply.bot} sent no scene:`, (e as Error).message);
      if (again) throw e;
      // Another Groq bot has its own minute's allowance, which the first one has just used most of.
      lead = reply.bot === "quill" ? "ember" : "quill";
    }
  }
}

/** One scene, start to finish. The turn is already held, and whatever happens it is let go or saved. */
async function play(user: string, held: Game, state: State, past: Past[], did: string, saveDid: string | null, played?: Result, brought: Past[] = []): Promise<Response> {
  const letGo = () => rpc("dungeon_release", { p_game: held.id, p_user: user, p_turn: held.turn })
    .catch((e) => console.error("dungeon-master could not let go of a turn:", (e as Error).message));
  let money: Money | Response;
  try { money = await spend(user); } catch (e) { await letGo(); throw e; }
  if (money instanceof Response) { await letGo(); return money; }
  let saved: Game | null = null, events: string[] = [], failed = "";
  try {
    const next = await nextScene(user, state, past, did, played);
    events = [...(played?.events || []), ...next.events];
    saved = await rpc("dungeon_save", {
      p_game: held.id, p_user: user, p_turn: held.turn, p_state: savable(next.state), p_scene: savable(next.scene), p_did: savable(saveDid), p_past: savable(brought),
    });
  } catch (e) {
    failed = (e as Error).message;
  }
  if (saved) return json({ game: shown(saved), events, grade: played?.grade ?? null, ...wallet(money) });

  console.error("dungeon-master turn failed:", failed || "the game changed meanwhile");
  const back = await refund(user, money);
  await letGo();
  if (!failed) {
    const now = await current(held.id, user).catch(() => null);
    if (now && now.turn !== held.turn) return movedOn(now, wallet(back.money));
    if (!now && held.turn) return json({ error: "That game was removed. " + back.said, ...wallet(back.money) }, 404);
  }
  return json({ error: `The Game Master lost the thread. ${back.said} Try again in a minute.`, ...wallet(back.money) }, 502);
}

async function start(user: string, b: Record<string, unknown>): Promise<Response> {
  if (!b.state || typeof b.state !== "object" || Array.isArray(b.state)) return json({ error: "Pick a hero first." }, 400);
  const state = E.clean(plain(b.state));
  if (state.over) return json({ error: "That tale has already ended. Start a new one." }, 400);
  // Carrying on from the opening adventure. The app sends its last scenes; the current one may or may not be among them.
  const scene = story((b.scene as Scene | undefined)?.text, 3000);
  const past: Past[] = !scene ? [] : (Array.isArray(b.past) ? b.past : []).slice(-LAST_SCENES)
    .map((p) => ({ did: line(p?.did, 300) || null, text: story(p?.text, 3000) })).filter((p) => p.text);
  if (scene && past.at(-1)?.text !== scene) past.push({ did: null, text: scene });
  const brought = past.slice(-LAST_SCENES);
  const title = line(b.title, 80) || `${state.hero.name}’s tale`;
  let held: Game | null;
  try {
    held = await rpc("dungeon_open", { p_user: user, p_title: savable(title), p_state: savable(state) });
  } catch (e) {
    if (/shelf is full/.test((e as Error).message)) return json({ error: "Your shelf is full (20 games). Remove one to start another." }, 403);
    throw e;
  }
  if (!held) return json({ error: "Your new tale is already being opened. Give it a moment." }, 409);
  // Without words for "now" the engine asks for an opening, which would throw away where the player already is.
  return await play(user, held, state, brought, brought.length ? "I carry on from here." : "", null, undefined, brought);
}

/** Holds the turn, or says why not. */
async function claim(user: string, id: string, turn: number): Promise<Game | Response> {
  const held = await rpc("dungeon_claim", { p_game: id, p_user: user, p_turn: turn });
  if (held) return held;
  const now = await current(id, user);
  if (!now) return json({ error: "That game isn’t here any more." }, 404);
  return now.turn !== turn ? movedOn(now) : json({ error: "The Game Master is still writing this turn. Give it a moment." }, 409);
}

async function takeTurn(user: string, b: Record<string, unknown>): Promise<Response> {
  if (typeof b.game !== "string" || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(b.game) || !whole(b.turn)) return json({ error: "Bad request." }, 400);
  const grow = b.action === "grow", say = line(b.say, 300);
  if (grow ? !whole(b.pick) : !whole(b.choice) && !say) return json({ error: "Say what you do, or pick a choice." }, 400);
  const held = await claim(user, b.game, b.turn);
  if (held instanceof Response) return held;
  // Read after the turn is held, so nothing can change it between here and the save.
  const letGo = (state: State = null) => rpc("dungeon_release", { p_game: held.id, p_user: user, p_turn: held.turn, p_state: state });
  let state: State, did: string, played: Result, past: Past[];
  try {
    state = E.clean(held.state);
    if (grow) {
      const pick = E.growing(state) ? E.growth(state)[b.pick as number] : undefined;
      if (!pick) {
        await letGo();
        // Two taps on the same way to grow: the first one did it.
        return E.growing(state) ? json({ error: "That isn’t one of the ways to grow." }, 400) : json({ error: "Your hero has already grown.", game: shown(held) }, 409);
      }
      const r = E.act(state, pick, [9, 9, 9]), saved = await letGo(savable(r.state));
      if (!saved) throw new Error("the growth was not saved");
      return json({ game: shown(saved), events: r.events, grade: r.grade });
    }
    const choice = whole(b.choice) ? held.scene.choices[b.choice] : spoken(say, state);
    if (state.over || !choice) {
      await letGo();
      return json({ error: state.over ? "This tale has ended." : "That choice isn’t in this scene." }, 400);
    }
    did = (choice as Choice).t;
    const r = E.act(state, choice, dice());
    state = r.events.includes("fell") ? E.wake(r.state) : r.state; played = { grade: r.grade, events: r.events };
    past = await lastScenes(held.id);
  } catch (e) {
    await letGo().catch(() => {});
    throw e;
  }
  return await play(user, held, state, past, did, did, played);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    const { data: u } = await admin.auth.getUser(token);
    if (!u?.user) return json({ error: "Log in to play with the Game Master." }, 401);
    const user = u.user.id;

    const raw = await req.text();
    if (raw.length > MOST_BYTES) return json({ error: "That is too much to send." }, 413);
    let b: Record<string, unknown>;
    try { b = JSON.parse(raw); } catch { return json({ error: "Bad request." }, 400); }
    if (!b || typeof b !== "object" || !["start", "act", "grow"].includes(String(b.action))) return json({ error: "Bad request." }, 400);

    if (b.action !== "grow") {
      if (!env("GROQ_API_KEY")) return json({ error: "The Game Master isn’t awake yet. Check back soon." }, 503);
      // A server this close to its end would be stopped before it could save or give the credit back. The next one is fresh.
      if (workerTimeLeftMs() < 15000) return json({ error: "The Game Master is catching their breath. Try again in a few seconds." }, 503);
    }
    return b.action === "start" ? await start(user, b) : await takeTurn(user, b);
  } catch (e) {
    // Nothing was spent, or play() has already given it back.
    console.error("dungeon-master:", (e as Error).message);
    return json({ error: "Something went wrong at the table. Nothing was spent. Try again." }, 500);
  }
});
