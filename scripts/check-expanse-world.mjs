// The words of the shared world's events: what is let through, what is not, and that the ready-made ones are as good.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { ask, KNOWN, read, ready, SYSTEM } from '../supabase/functions/_shared/expanse-tale.ts';
await import('../assets/expanse-nine.js'); await import('../assets/expanse-world.js');
const L = globalThis.ExpanseLands, dir = new URL('../supabase/migrations/', import.meta.url);
const sql = readFileSync(new URL(readdirSync(dir).find((f) => f.endsWith('_expanse_world.sql')), dir), 'utf8');
const rows = [...sql.matchAll(/\('([a-z]+)', (\d+), array\[([^\]]+)\]\)/g)].map((m) => [m[1], +m[2], m[3].replace(/'/g, '').split(',')]);
assert.deepEqual(rows.map((r) => r[0]).sort(), Object.keys(L).filter((k) => k !== 'all').sort(), 'the same nine lands in the server and the app');
let n = 0;
for (const [land, first, kinds] of rows) {
  assert.equal(L[land].first, first, land + ' opens at the same job'); assert(KNOWN.lands.includes(land));
  assert.deepEqual([...kinds].sort(), L[land].CAMPS.map((c) => c[0]).filter((k) => !L[land].KINDS[k].boss).sort(), land + ': the same foes');
  for (const kind of kinds) { n++; const c = { id: 1, land, kind, past: [{ title: 'Crabs on the washing', land, won: true }] }, w = ready(c);
    assert(KNOWN.foes.includes(kind)); assert.deepEqual(read(JSON.stringify(w)), w, kind + ': the ready-made words pass their own test'); assert(ask(c).length + SYSTEM.length < 4000); }
}
assert.equal(n, 36);
const good = { title: 'Rats in the bakery', tale: 'The cinder rats have smelled fresh bread in Cinderwell. They have packed the west field and nobody can get past. Everyone is needed to send them off.', won: 'The rats are gone. Cinderwell bakes all night.', lost: 'The rats stay for supper. Tomorrow will be better.', says: ["They smell the bread, and so do I.", 'Mind your toes.', 'The buns are safe with me.'] };
assert.equal(read('Here you go:\n' + JSON.stringify(good)).says[0], '“They smell the bread, and so do I.”');
const bad = { 'a number': { tale: good.tale + ' Bring 12 friends.' }, 'a made-up name': { tale: good.tale + ' Ask old Marlow about it.' }, 'markup': { title: 'Rats <b>here</b> now' }, 'violence': { won: 'The rats are dead and everyone cheers.' }, 'a prize': { won: 'Everyone gets a reward tonight.' }, 'a link': { tale: good.tale + ' See www.example.com' }, 'a retired name': { tale: good.tale + ' Welcome to Talebound.' }, 'two speakers': { says: ['Hello there.', 'Hello again.'] }, 'too long': { tale: 'a '.repeat(400) }, 'nothing': { won: '' }, 'hidden letters': { title: 'Rats in the \u202ebakery' } };
for (const [why, part] of Object.entries(bad)) assert.throws(() => read(JSON.stringify({ ...good, ...part })), undefined, why + ' is stopped');
const fn = readFileSync(new URL('../supabase/functions/expanse-world/index.ts', import.meta.url), 'utf8');
assert(/paid: "never"/.test(fn) && /avoid: NOT_GROQ/.test(fn) && !/req\.(json|text|body)/.test(fn), 'free bots only, and nothing from the player is read');
console.log('World events: ready-made words for', n, 'foes in nine lands, and', Object.keys(bad).length, 'kinds of bad answer stopped. ok');
