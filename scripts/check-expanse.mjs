// Checks the shared world (assets/expanse-world.js): every place can be walked to, every job can be done, and foes can be beaten.
import {readFileSync} from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
vm.runInThisContext(readFileSync(new URL('../assets/expanse-nine.js',import.meta.url),'utf8'));
vm.runInThisContext(readFileSync(new URL('../assets/expanse-world.js',import.meta.url),'utf8'));
const L=globalThis.ExpanseLands,W=L.ashline,{N,T}=W;
const lands=Object.entries(L).filter(([k])=>k!=='all').map(x=>x[1]);assert.equal(lands.length,9);
lands.forEach((W,i)=>{assert.equal(W.next,lands[(i+1)%9].key);assert.equal(W.first,i*9)});
for(const W of lands){const seen=new Set(),todo=[[W.FIRE[0]|0,W.FIRE[1]|0]];
while(todo.length){const [x,y]=todo.pop(),k=y*N+x;if(seen.has(k)||x<0||y<0||x>=N||y>=N||W.SOLID.has(W.GRID[k]))continue;seen.add(k);todo.push([x+1,y],[x-1,y],[x,y+1],[x,y-1])}
for(const [k,[x,y]] of Object.entries(W.SPOTS))assert(seen.has(y*N+x),W.name+': '+k+' cannot be reached');
for(const p of [...W.ROCKS,...W.spawn(),...W.PEOPLE.map(p=>({x:p.at[0]*T,y:p.at[1]*T}))])assert(seen.has((p.y/T|0)*N+(p.x/T|0)),W.name+': something stands where nobody can go');
assert.equal(W.JOBS.length,9);assert.equal(W.ROCKS.length,9);console.log(W.name+': '+seen.size+' squares to walk, '+W.spawn().length+' foes, 9 jobs. ok')}
assert.equal(W.WEAPONS.length,9);assert.equal(W.COATS.length,9);
for(let i=0;i<99;i++){const j=W.jobAt(i),H=L[j.land];assert(H&&j.t&&j.done&&j.n>0);if(j.kind)assert(W.KINDS[j.kind]&&H.CAMPS.some(c=>c[0]===j.kind));if(j.spot)assert(H.SPOTS[j.spot]);if(j.who)assert(H.PEOPLE.some(p=>p.id===j.who))}
// A foe comes at a player, winds up, strikes, goes down to two players, names both, and comes back.
const foes=W.spawn(),f=foes[0],p=[{id:'a',x:f.x+60,y:f.y}];let states=new Set();for(let t=0;t<400;t++){W.stepFoes(foes,p,.05,t*50);states.add(f.st)}
assert.deepEqual([...states].sort(),[0,1,2]);f.life=0;f.by={a:1,b:1};assert.deepEqual(W.stepFoes(foes,p,.05,0)[0].by,['a','b']);assert(f.gone);W.stepFoes(foes,[],.05,1e9);assert(!f.gone&&f.life===W.KINDS.rat.life);
// The server has its own copy of the numbers. They must be the same ones.
const sql=readFileSync(new URL('../supabase/migrations/20270101215337_expanse_nine_lands.sql',import.meta.url),'utf8'),F=lands.flatMap(W=>W.spawn().map(f=>({...f,id:f.id+W.foe0}))),kits=readFileSync(new URL('../supabase/migrations/20270101132051_expanse_server.sql',import.meta.url),'utf8');
for(const [k,life,worth,gear,lo,hi] of [...sql.matchAll(/\('(\w+)', (\d+), (\d+), (\d+), (\d+), (\d+)\)/g)].map(m=>[m[1],...m.slice(2).map(Number)])){const K=W.KINDS[k];
 assert.deepEqual([K.life,K.worth,K.gear],[life,worth,gear],k);assert.deepEqual(F.filter(f=>f.kind===k).map(f=>f.id),Array.from({length:hi-lo+1},(_,i)=>lo+i),k+' numbers')}
const lists=[...sql.matchAll(/\(array(\[[^\]]*\])\)\[/g)].map(m=>JSON.parse(m[1].replaceAll("'",'"')));
assert.deepEqual(lists,[L.all.map(j=>j.do),L.all.map(j=>j.n),L.all.map(j=>j.kind??null),Array.from({length:9},(_,i)=>W.jobAt(81+i).kind)],'the jobs differ');
vm.runInThisContext(readFileSync(new URL('../assets/dungeon-engine.js',import.meta.url),'utf8'));vm.runInThisContext(readFileSync(new URL('../assets/expanse.js',import.meta.url),'utf8'));
assert.deepEqual(JSON.parse(kits.match(/:= array(\[[\s\S]*?\]\])::smallint/)[1]),JSON.parse(JSON.stringify(globalThis.Expanse.HEROES.map(h=>h.stats))),'the heroes differ');
console.log('The server and the app agree.');
const P=globalThis.Expanse.Party;
for(let i=0;i<500;i++){const c=P.make(i%2);assert(P.clean(P.show(c).toLowerCase())===c&&P.land(c)>=1000&&P.land(c)<=64000999,c)}
assert.equal(P.land('ABBBBBB'),1000);assert.equal(P.land('AZZZZZZ'),64000999);for(const bad of ['','A','BBBBBBB','ABBBBBA','<script>',null])assert.equal(P.clean(bad),'');
assert.equal(P.link('ABBBBBB','ashline'),'https://storyvs.ca/?party=ABBBBBB');assert.equal(new URL(P.link('ABBBBBB','ironholds')).searchParams.get('land'),'ironholds');
console.log('Party codes: ok');
