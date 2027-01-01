// Who may use the paid ElevenLabs voices, against a stand-in database and ElevenLabs.   node --experimental-strip-types scripts/check-voices.mjs
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const OWNER = "11111111-1111-4111-8111-111111111111", FRIEND = "22222222-2222-4222-8222-222222222222", OTHER = "33333333-3333-4333-8333-333333333333";
const people = { owner: OWNER, friend: FRIEND, other: OTHER };
let bad = 0, asked = []; const kept = new Set(); const ok = (n, v) => { if (!v) bad++; console.log((v ? "  PASS " : "  FAIL ") + n); };
globalThis.fakeClient = () => ({ auth: { getUser: async (t) => ({ data: { user: people[t] ? { id: people[t] } : null } }) },
  from: () => { const q = { id: null, select: () => q, eq: (_c, v) => { q.id = v; return q; }, maybeSingle: async () => ({ data: q.id === OWNER ? { user_id: OWNER } : null }) }; return q; },
  storage: { from: () => ({ upload: async (p) => { kept.add(p); return { error: null }; }, list: async () => ({ data: [] }), createSignedUrl: async (p) => ({ data: kept.has(p) ? { signedUrl: "https://x/" + p } : null }) }) } });
globalThis.fetch = async (url) => { asked.push(String(url)); return /\/voices/.test(url) ? new Response(JSON.stringify({ voices: [{ voice_id: "v1", name: "One", favorited_at_unix: 1 }, { voice_id: "v2", name: "Two" }] })) : new Response(new Uint8Array([1])); };
const dir = mkdtempSync(join(tmpdir(), "voices-")); writeFileSync(join(dir, "package.json"), '{"type":"module"}');
let serve; const secrets = { SUPABASE_URL: "u", SUPABASE_SERVICE_ROLE_KEY: "s" };
globalThis.Deno = { env: { get: (k) => secrets[k] }, serve: (f) => { serve = f; } };
const file = join(dir, "index.ts"), code = readFileSync(new URL("../supabase/functions/story-narration/index.ts", import.meta.url), "utf8");
writeFileSync(file, code.replace(/import \{ createClient \} from "npm:[^"]+";/, "const createClient = (globalThis as any).fakeClient;"));
await import(pathToFileURL(file).href);
const ask = async (who, body) => { asked = []; const r = await serve(new Request("http://x", { method: "POST", headers: { Authorization: "Bearer " + who }, body: JSON.stringify(body) })); return { status: r.status, body: await r.json() }; };
const LIST = { action: "list_favorites" }, READ = { text: "Hello", voiceId: "v1" }, STATUS = { action: "google_status" };
let r = await ask("owner", STATUS); ok("no key: nobody is shown ElevenLabs", r.body.elevenlabs === false);
r = await ask("owner", READ); ok("no key: the owner is told it is not set up", r.status === 503);
secrets.ELEVENLABS_API_KEY = "k";
ok("no list: the owner still can", (await ask("owner", READ)).status === 200);
ok("no list: anybody else can't", (await ask("friend", READ)).status === 403 && !asked.length);
secrets.ELEVENLABS_USER_IDS = ` ${FRIEND} , `;
r = await ask("friend", LIST); ok("on the list: sees the favourites only", r.status === 200 && r.body.voices.length === 1);
kept.clear(); ok("on the list: gets a reading", (await ask("friend", READ)).body.audioUrl && asked.some((u) => /text-to-speech\/v1/.test(u)));
r = await ask("owner", READ); ok("the same passage again is free: ElevenLabs is not asked", r.body.saved === true && r.body.audioUrl && !asked.length);
r = await ask("owner", { ...READ, text: "Other words" }); ok("other words are a new reading", r.body.saved === false && asked.length);
ok("a voice that is not a favourite is refused", (await ask("owner", { ...READ, voiceId: "v2" })).status === 403);
ok("on the list: the page is told so", (await ask("friend", STATUS)).body.elevenlabs === true);
for (const [n, b] of [["the voices", LIST], ["a reading", READ], ["a reading with a made-up account", { ...READ, userId: FRIEND }]]) { r = await ask("other", b); ok(`not on the list: refused ${n}, and ElevenLabs is not asked`, r.status === 403 && !asked.length); }
ok("not on the list: the page is told so", (await ask("other", STATUS)).body.elevenlabs === false);
ok("not logged in: refused", (await ask("nobody", READ)).status === 401 && !asked.length);
rmSync(dir, { recursive: true, force: true });
if (bad) { console.error(bad + " failed"); process.exit(1); }
