// A long batch must always fit a bot that may check it. On 30 December 2026 a 10-chapter batch by both paid writers was more
// than any free bot takes, so its last check could never run.   node --experimental-strip-types scripts/check-review-size.mjs
import { readFileSync, mkdtempSync, cpSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path"; import { pathToFileURL } from "node:url";
const dir = mkdtempSync(join(tmpdir(), "size-")); cpSync("supabase/functions", join(dir, "fn"), { recursive: true }); writeFileSync(join(dir, "package.json"), '{"type":"module"}');
const file = join(dir, "fn/story-review/index.ts");
const src = readFileSync(file, "utf8"), ai = src.match(/import \{[^}]*\} from "\.\.\/_shared\/ai\.ts";/);
if (!ai) throw new Error("The AI import moved.");
writeFileSync(file, src.replace(ai[0], "const { BotsPaused, env, json, generate, workerTimeLeftMs } = (globalThis as any).AI; type Rest = Record<string, number>;"));
let serve, seen; globalThis.Deno = { serve: (f) => { serve = f; } };
globalThis.AI = { BotsPaused: class extends Error {}, env: () => "key", workerTimeLeftMs: () => 100000, json: (b, s = 200) => new Response(JSON.stringify(b), { status: s }),
  generate: async (args) => { seen = args; return { text: '{"score":80,"verdict":"approve","blocking":[]}', bot: "wren", provider: "cloudflare", model: "m", attempts: 1 }; } };
await import(pathToFileURL(file).href);
const ask = async (body) => { const r = await serve(new Request("http://x", { method: "POST", headers: { Authorization: "Bearer key" }, body: JSON.stringify(body) })); if (r.status !== 200) throw new Error(await r.text()); return Math.ceil((seen.system.length + seen.prompt.length) / 4); };
const batch = (n, size) => Array.from({ length: n }, (_, i) => `Chapter ${i + 1} — Name ${i + 1}\n\nSTART${i + 1} ` + "word ".repeat(size / 5) + ` END${i + 1}`).join("\n\n");
const plan = { premise: "p".repeat(29000) }, story_context = "c".repeat(45000);
let bad = 0; const ok = (name, v) => { if (!v) bad++; console.log((v ? "  PASS " : "  FAIL ") + name); };
let t = await ask({ kind: "creative-director", plan, story_context, batch_text: batch(10, 20000) });
ok(`the stuck batch's size now fits (${t} of 60000)`, t <= 60000);
ok("every chapter still shows how it begins and ends", Array.from({ length: 10 }, (_, i) => i + 1).every((n) => seen.prompt.includes(`START${n} `) && seen.prompt.includes(` END${n}`)));
t = await ask({ kind: "creative-director", plan, story_context, batch_text: batch(8, 20500) }); ok(`8 chapters fit with no word cut from them (${t})`, t <= 60000 && seen.prompt.includes(batch(8, 20500)));
t = await ask({ kind: "continuity", story_context: "c".repeat(60000), batch_text: batch(12, 24000) }); ok(`the biggest batch fits (${t})`, t <= 60000);
await ask({ kind: "creative-director", plan: { premise: "short" }, story_context: "ctx", batch_text: batch(3, 9000) }); ok("a small one is sent whole", !seen.prompt.includes("left out to save room") && seen.prompt.includes(batch(3, 9000)));
rmSync(dir, { recursive: true, force: true }); if (bad) process.exit(1);
