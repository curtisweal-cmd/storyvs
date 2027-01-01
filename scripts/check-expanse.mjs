// Checks the shared world (assets/expanse-world.js): every place can be walked to, every job can be done, and foes can be beaten.
import {readFileSync} from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
vm.runInThisContext(readFileSync(new URL('../assets/expanse-world.js',import.meta.url),'utf8'));
const W=globalThis.ExpanseWorld,{N,T}=W,seen=new Set(),todo=[[W.FIRE[0]|0,W.FIRE[1]|0]];
while(todo.length){const [x,y]=todo.pop(),k=y*N+x;if(seen.has(k)||x<0||y<0||x>=N||y>=N||W.SOLID.has(W.GRID[k]))continue;seen.add(k);todo.push([x+1,y],[x-1,y],[x,y+1],[x,y-1])}
for(const [k,[x,y]] of Object.entries(W.SPOTS))assert(seen.has(y*N+x),k+' cannot be reached');
for(const p of [...W.ROCKS,...W.spawn(),...W.PEOPLE.map(p=>({x:p.at[0]*T,y:p.at[1]*T}))])assert(seen.has((p.y/T|0)*N+(p.x/T|0)),'something stands where nobody can go');
assert.equal(W.JOBS.length,9);assert.equal(W.ROCKS.length,9);assert.equal(W.WEAPONS.length,9);assert.equal(W.COATS.length,9);
for(let i=0;i<60;i++){const j=W.jobAt(i);assert(j.t&&j.done&&j.n>0);if(j.kind)assert(W.KINDS[j.kind]&&W.CAMPS.some(c=>c[0]===j.kind));if(j.spot)assert(W.SPOTS[j.spot]);if(j.who)assert(W.PEOPLE.some(p=>p.id===j.who))}
// A foe comes at a player, winds up, strikes, goes down to two players, names both, and comes back.
const foes=W.spawn(),f=foes[0],p=[{id:'a',x:f.x+60,y:f.y}];let states=new Set();for(let t=0;t<400;t++){W.stepFoes(foes,p,.05,t*50);states.add(f.st)}
assert.deepEqual([...states].sort(),[0,1,2]);f.life=0;f.by={a:1,b:1};assert.deepEqual(W.stepFoes(foes,p,.05,0)[0].by,['a','b']);assert(f.gone);W.stepFoes(foes,[],.05,1e9);assert(!f.gone&&f.life===W.KINDS.rat.life);
console.log(`The Ashline: ${seen.size} squares to walk, ${foes.length} foes, 9 jobs and then the board. ok`);
