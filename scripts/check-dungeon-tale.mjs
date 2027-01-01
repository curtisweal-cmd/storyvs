// Checks the built-in Emberquest adventures (assets/dungeon-tale.js and assets/ninefold-tale.js) against the real rules
// (assets/dungeon-engine.js): the words, the shape of each story, and thousands of random games from the first scene to an ending.
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

for(const f of ['dungeon-engine','dungeon-tale','ninefold-tale'])vm.runInThisContext(readFileSync(new URL(`../assets/${f}.js`,import.meta.url),'utf8'),{filename:f+'.js'});
assert.equal(readFileSync(new URL('../supabase/functions/_shared/dungeon-engine.js',import.meta.url),'utf8'),readFileSync(new URL('../assets/dungeon-engine.js',import.meta.url),'utf8'),
 'the server\'s dungeon-engine.js is not the app\'s. Copy assets/dungeon-engine.js over it');
let seed;
const E=globalThis.DungeonEngine,GAMES=3000;
for(const T of [globalThis.DungeonTale,globalThis.NinefoldTale]){
const N=T.nodes,ids=Object.keys(N),errors=[],HART=T.id==='salted-hart';
const bad=(ok,m)=>{if(!ok)errors.push(m)};
const TALLY='half a tally stick',DOG='Alderman the dog';
const FALL={great:['great','good'],good:['good'],cost:['cost','good'],bad:['bad','cost','good']};
const pick=(o,g)=>typeof o==='string'?o:FALL[g].map(k=>o?.[k]).find(Boolean);
const targets=c=>typeof c.to==='string'?[c.to]:Object.values(c.to||{});

// ---- Words and shape
const RULES=/\b(levels?|dice|die|rolls?|rolled|hit ?points?|hp|xp|health|stats?|scores?|damage|bonus|modifier|saving throw|might|agility|charisma)\b/i;
const seen=(where,t)=>{bad(typeof t==='string'&&t.trim()===t&&t,where+': empty or untrimmed text');bad(!/\d/.test(t),where+': has a digit');
 // "might" is also an ordinary word; only the capital one is a rule.
 const m=String(t).match(RULES);bad(!m||m[0]==='might',where+': rules word "'+m?.[0]+'"');bad(!/['"]/.test(t),where+': straight quote');
 for(const x of String(t).match(/\{[^}]*\}/g)||[])bad(x==='{name}'||(x==='{foe}'&&where.includes('round')),where+': unknown '+x)};
seen('title',T.title);seen('lost',T.lost);
bad(ids.length>=26&&ids.length<=34,'there are '+ids.length+' nodes');
bad(N[T.start],'no start node');
for(const id of ids){const n=N[id],fx=n.fx||{},c=n.choices||[],w=n.text.split(/\s+/).length;
 seen(id,n.text);bad(w>=30&&w<=110,id+': '+w+' words');
 bad(Object.keys(fx).every(k=>['place','quest','foes','gain','lose','join','part','heal','hurt','fact','mark'].includes(k)),id+': unknown or forbidden effect');
 bad(!n.fell||N[n.fell],id+': fell goes nowhere');
 for(const [k,max] of [['place',80],['quest',160],['fact',160]])if(k in fx){seen(id+' '+k,fx[k]);bad(fx[k].length<=max,id+': '+k+' too long');bad(!/\{/.test(fx[k]),id+': '+k+' is saved as it is, so no {name}')}
 for(const k of ['gain','lose','join','part'])if(k in fx){bad(Array.isArray(fx[k])&&fx[k].length<=3,id+': '+k+' must be a list of up to three');fx[k].forEach(x=>{seen(id+' '+k,x);bad(x.length<=60,id+': '+k+' too long')})}
 if(n.last){bad(!c.length,id+': an ending with choices');continue}
 bad(c.length>=2&&c.length<=4,id+': '+c.length+' choices');
 c.forEach((x,i)=>{const at=id+' choice '+(i+1);seen(at,x.t);bad(x.t.length<=200,at+': too long');bad(x.to&&targets(x).length,at+': goes nowhere');
  targets(x).forEach(t=>bad(N[t],at+': no node '+t));
  if(typeof x.to==='object')bad(x.to.good&&Object.keys(x.to).every(g=>E.GRADES.includes(g)),at+': needs a good target');
  Object.entries(x.say||{}).forEach(([g,t])=>{bad(E.GRADES.includes(g),at+': unknown grade '+g);seen(at+' say '+g,t)});
  if(x.risk){bad(Number.isInteger(x.stat)&&x.stat>=0&&x.stat<=4,at+': risk without a stat');bad(n.fell,at+': risk without fell');
   if(x.act!=='strike')E.GRADES.forEach(g=>bad(x.say?.[g],at+': no '+g+' line'))}
  if(x.act==='strike'||x.act==='flee')bad(fx.foes&&x.risk,at+': '+x.act+' outside a fight, or without risk');
  else bad(!fx.foes,at+': a plain choice in a fight would leave the foes standing')});
 if(fx.foes){fx.foes.forEach(f=>{seen(id+' foe',f.name);bad(f.name.length<=60&&[1,2,3].includes(f.strength),id+': bad foe')});
  const hit=c.filter(x=>x.act==='strike');bad(new Set(hit.map(x=>x.stat)).size>=2,id+': strikes need different stats');bad(c.some(x=>x.act==='flee'),id+': no way to flee');bad(n.fell,id+': no fell');
  E.GRADES.forEach(g=>{bad(n.round?.[g]?.length>=3,id+': round '+g+' needs three lines');(n.round?.[g]||[]).forEach(t=>{seen(id+' round '+g,t);bad(!/(^|[.!?] ){foe}/.test(t),id+': {foe} starts a sentence')})})}}
if(errors.length){console.error(T.title+'\n'+errors.join('\n'));process.exit(1)}
const reached=new Set(),todo=[T.start];
while(todo.length){const id=todo.pop();if(reached.has(id))continue;reached.add(id);const n=N[id];todo.push(...(n.choices||[]).flatMap(targets),...(n.fell?[n.fell]:[]))}
assert.deepEqual(ids.filter(x=>!reached.has(x)),[],'nodes nobody can reach');

// ---- Play. Seeded, so a failure comes back the same.
seed=20261230;const rnd=()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const any=n=>Math.floor(rnd()*n),visited=new Set();
function play(rules,hero,luck=20,falls=0){
 let s={...E.newGame(hero,rules),falls},id,marks=0,grew=0,steps=0,fights=0;const path=[];
 const enter=to=>{id=to;visited.add(id);path.push(id);const r=E.apply(s,N[id].fx);s=r.state;if(N[id].fx?.mark)marks++;if(r.events.includes('fight'))fights++;
  assert(!r.events.includes('fell'),id+': the hero went down just by arriving');
  // Things the words rely on.
  if(HART&&['dog','cellar','court','proof','sign'].includes(id))assert(s.items.includes(TALLY),id+' without the tally: '+path);
  if(HART&&id==='gallerydog')assert(s.friends.includes(DOG),'the dog is missing: '+path);
  if(HART&&['gallery','gate','porter','wokesalt','ivo','court'].includes(id))assert(!s.friends.includes(DOG),id+' forgets the dog: '+path);
  if(N[id].fx?.foes)assert(s.foes.length===N[id].fx.foes.length,id+': the fight did not start fresh');else assert(!s.foes.length,id+': foes still standing')};
 enter(T.start);
 for(;;){
  if(s.over||N[id].last)break;
  assert(++steps<=80,'over 80 turns: '+path);
  if(E.growing(s)){const g=E.growth(s);assert(g.length,'nothing to grow');s=E.act(s,g[any(g.length)],1).state;grew++;assert(!E.growing(s));continue}
  const n=N[id],c=n.choices[any(n.choices.length)],r=E.act(s,c,1+any(luck));s=r.state;
  if(s.over)break;
  if(r.events.includes('fell')){enter(n.fell);continue}
  if(c.act==='strike'){assert(pick(n.round,r.grade));if(r.events.includes('cleared'))enter(pick(c.to,r.grade));continue}
  if(c.act==='flee'&&!r.events.includes('away'))continue;
  enter(pick(c.to,r.grade))}
 if(!s.over){assert(marks>=3,id+' with only '+marks+' marks: '+path);assert(grew||E.growing(s),id+' without growing: '+path)}
 else assert.equal(s.over,'lost');
 return {end:s.over||id,steps,fights,falls:s.falls}}
const ends=ids.filter(x=>N[x].last);
console.log(`${T.title}: ${ids.length} nodes, ${ids.reduce((a,x)=>a+(N[x].choices||[]).length,0)} choices, ${ends.length} endings, all reachable, words clean.`);
for(const rules of ['full','story']){const count={},len=[];let fights=0,none=0;
 for(let i=0;i<GAMES;i++){const h=i%5<4?(HART?E.HEROES[i%5]:T.hero):{name:'Test hero',stats:E.STATS.map(()=>8+any(9))},r=play(rules,h);
  count[r.end]=(count[r.end]||0)+1;len.push(r.steps);fights+=r.fights;none+=!r.fights}
 for(const e of ends)assert(count[e],e+' never reached in '+rules);
 len.sort((a,b)=>a-b);const at=p=>len[Math.floor((GAMES-1)*p)];
 console.log(`${rules}: ${GAMES} games. ${Object.entries(count).sort().map(([k,v])=>k+' '+v).join(', ')}. Turns: shortest ${len[0]}, usual ${at(.1)} to ${at(.9)}, middle ${at(.5)}, longest ${len.at(-1)}. Games with no fight: ${none}.`)}
// Terrible luck, to walk the ways down. Half of these heroes have already gone down twice, so the next fall loses the game.
{const count={};let fell=0;for(let i=0;i<GAMES;i++){const r=play('full',HART?E.HEROES[i%4]:T.hero,4,i%2*2);fell+=!(i%2)&&r.falls>0;count[r.end]=(count[r.end]||0)+1}
 assert(count.lost&&fell&&ends.every(e=>count[e]),'terrible luck should reach a fall, a loss and every ending');
 console.log(`terrible luck: ${GAMES} games. ${Object.entries(count).sort().map(([k,v])=>k+' '+v).join(', ')}. Went down and played on: ${fell}.`)}
assert.deepEqual(ids.filter(x=>!visited.has(x)),[],'nodes no game visited');
}
console.log('ok');
