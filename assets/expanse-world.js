// The lands of the shared world: the ground, the foes, the people and the jobs. No screen and no network here,
// so scripts/check-expanse.mjs can play it. Names marked PROPOSED are working names: only Curt makes them canon.
(()=>{
const N=64,T=32,SIZE=N*T;
// What each square is: 0 ash, 1 road, 2 rock, 3 dead tree, 4 lava, 5 house, 6 town ground, 7 well, 8 ring, 9 sand the tide covers
const ASH=0,ROAD=1,ROCK=2,TREE=3,LAVA=4,HOUSE=5,TOWN=6,WELL=7,RING=8,TIDE=9;
const SOLID=new Set([ROCK,TREE,LAVA,HOUSE,WELL]);
const rng=seed=>()=>{seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const A={key:'ashline',name:'The Ashline',item:'warm rock',next:'deepshelf',first:0};
A.SPOTS={town:[32,44],gate:[59,45],ring:[32,38],rats:[20,45],rock:[46,46],hounds:[14,29],vent:[52,30],ledger:[33,26],clinkers:[24,14],crater:[38,8]};
A.FIRE=[32.5,43.5];
A.PEOPLE=[
 {id:'reader',name:'The Reader',at:[32.5,37.2],coat:'#6a5a86',say:'Two fingers to the head. That is how she reads people.'},
 {id:'smith',name:'The smith',at:[38.5,42.5],coat:'#7c3b22',say:'“Bring me warm rock. I’ll make you something better than that.”'},
 {id:'keeper',name:'The innkeeper',at:[27.5,42.5],coat:'#3d6250',say:'“Sit by the fire. It mends most things.”'}];
// life, hurt, speed (pixels a second), reach, size, how much it teaches
const KINDS={
 rat:{name:'cinder rat',life:7,hurt:1.5,speed:66,reach:26,size:10,worth:1,gear:2},            // PROPOSED
 hound:{name:'ash hound',life:20,hurt:2.5,speed:98,reach:32,size:15,worth:2,gear:4},          // PROPOSED
 red:{name:'Red Ledger collector',life:34,hurt:3,speed:80,reach:40,size:14,worth:3,gear:6}, // from Curt and Demi's tale
 clinker:{name:'clinker',life:66,hurt:4.5,speed:46,reach:42,size:21,worth:5,gear:8},          // PROPOSED
 wyrm:{name:'the wyrm',life:480,hurt:6,speed:62,reach:74,size:44,worth:20,gear:9,boss:180},
 // The Deepshelf. PROPOSED names, all but the Bellwright, who is from the 27 quests.
 crab:{name:'tide crab',life:40,hurt:3.5,speed:70,reach:34,size:13,worth:4,gear:8},
 eel:{name:'silt eel',life:55,hurt:4,speed:104,reach:34,size:14,worth:5,gear:9},
 ringer:{name:'Bellwright’s ringer',life:80,hurt:4.5,speed:84,reach:42,size:14,worth:6,gear:9},
 claim:{name:'Claim Office man',life:100,hurt:5,speed:78,reach:44,size:14,worth:7,gear:9},
 bellwright:{name:'the Bellwright',life:900,hurt:7,speed:66,reach:84,size:30,worth:40,gear:9,boss:180}};         // from Curt and Demi's tale
A.CAMPS=[['rat','rats',7,5.5],['hound','hounds',6,5.5],['red','ledger',5,5],['clinker','clinkers',5,5],['wyrm','crater',1,0]];
const WEAPONS=['a stick','a wood axe','a sharpened wood axe','an iron axe','a collector’s rod','an ash-iron axe','a warm blade','a clinker maul','the wyrm’s tooth'];
const COATS=['a thin shirt','a patched coat','a hide coat','a hound-hide coat','a red coat, turned inside out','an iron-stitched coat','an ash-iron coat','a clinker-plate coat','a coat of wyrm scale'];
// The jobs, in order. do: talk, fell, pick, go, forge. Every one points at a place, so there is always somewhere to go.
A.JOBS=[
 {t:'Talk to the Reader at the measuring ring',do:'talk',who:'reader',n:1,done:'“Nothing in you answers,” she says. “So make something answer. There are rats in the west field.”'},
 {t:'Clear cinder rats from the west field',do:'fell',kind:'rat',spot:'rats',n:5,done:'The field goes quiet. You’re a better shot at this than the Reader thought.'},
 {t:'Pick up warm rock, east of town',do:'pick',spot:'rock',n:5,done:'It hums in your pocket. The smith will want to see this.'},
 {t:'Take the warm rock to the smith',do:'forge',who:'smith',n:1,done:'“Better,” says the smith. “Now go and use it. The hounds are back.”'},
 {t:'Drive off the ash hounds in the north-west',do:'fell',kind:'hound',spot:'hounds',n:6,done:'The last one looks back at you once, and goes.'},
 {t:'Find where the water went: the vent in the east',do:'go',spot:'vent',n:1,done:'Warm steam, and red ink on the stones. Somebody has been selling the well.'},
 {t:'Chase the Red Ledger off the north road',do:'fell',kind:'red',spot:'ledger',n:6,done:'They run like wet paint. One of them drops a page with the crater marked on it.'},
 {t:'Break the clinkers guarding the crater road',do:'fell',kind:'clinker',spot:'clinkers',n:5,done:'Under the broken stone, the ground is breathing.'},
 {t:'Bring down the wyrm in the crater. Bring friends.',do:'fell',kind:'wyrm',spot:'crater',n:1,done:'Water comes up through the crack. By dusk the well is full. Everyone in Cinderwell knows your name.'}];
// The Deepshelf: Kurtwell's Coin, the Quiet Bell and the Silt Claim, from handoff/QUESTS-27.md. PROPOSED until Curt says yes.
const D={key:'deepshelf',name:'The Deepshelf',item:'kelp-iron',next:'ashline',first:9};
D.SPOTS={town:[24,34],gate:[5,34],low:[38,44],iron:[36,27],bell:[45,12],ringers:[39,17],silt:[22,53],claim:[14,15],head:[49,33]};
D.FIRE=[24.5,33.5];
D.PEOPLE=[
 {id:'kurtwell',name:'Kurtwell',at:[28.5,36.8],coat:'#8b6a2f',say:'“One coin,” says Kurtwell. “That’s the price. It always was.”'},
 {id:'sand',name:'Harbourmistress Sand',at:[28.5,31],coat:'#2e4a63',say:'“The tide’s on time,” she says. “Are you?”'},
 {id:'smith',name:'The kelp smith',at:[20.5,31],coat:'#45604a',say:'“Kelp-iron. Find me some and I’ll make you something better than that.”'}];
D.CAMPS=[['crab','low',8,6],['eel','silt',7,5.5],['ringer','ringers',6,5],['claim','claim',6,5.5],['bellwright','head',1,0]];
D.JOBS=[
 {t:'Talk to Kurtwell on the harbour boards',do:'talk',who:'kurtwell',n:1,done:'“I owe the harbour one coin,” he says. “I had it. A crab took it. She won’t let me leave until it’s paid.”'},
 {t:'Get the coin back from the tide crabs, south-east',do:'fell',kind:'crab',spot:'low',n:6,done:'The last one drops it. One coin, a bit chewed.'},
 {t:'Pay Harbourmistress Sand',do:'talk',who:'sand',n:1,done:'She bites it, and writes one line in her book. Kurtwell is free. “Now,” she says, “there’s iron on my sand that wasn’t there yesterday.”'},
 {t:'Pick up kelp-iron from the sand, before the tide',do:'pick',spot:'iron',n:5,done:'It’s heavier than it should be. Every piece has the curve of a bell.'},
 {t:'Find the bell nobody heard, out on the north rocks',do:'go',spot:'bell',n:1,done:'The bell is packed with cloth. Somebody rang it so that nobody would hear. Somebody sells the alarm that did.'},
 {t:'Chase the Bellwright’s ringers off the rocks',do:'fell',kind:'ringer',spot:'ringers',n:6,done:'They run. One of them shouts that the coast is filling up, and the Claim Office knows it.'},
 {t:'Clear the silt eels out of the south channel',do:'fell',kind:'eel',spot:'silt',n:6,done:'With the eels gone you can see the bottom. It’s much too close. The Deepshelf is silting up.'},
 {t:'Take the silt papers from the Claim Office, north-west',do:'fell',kind:'claim',spot:'claim',n:6,done:'It’s all written down, with the day the harbour dies. The Bellwright’s name is on every page.'},
 {t:'Bring down the Bellwright on the east head. Bring friends.',do:'fell',kind:'bellwright',spot:'head',n:1,done:'The great bell falls in the sea, and rings once. The whole coast hears it. By dusk they are digging the channel out.'}];
const LANDS={ashline:A,deepshelf:D},JOBS=[...A.JOBS.map(j=>({...j,land:'ashline'})),...D.JOBS.map(j=>({...j,land:'deepshelf'}))];
/** After those, the board never runs out. It sends people back and forth between the lands. */
const BOARD=[['hound','ash hounds near the herds'],['crab','crabs on the low sand'],['red','collectors on the north road'],['eel','eels in the south channel'],['wyrm','The wyrm is back. Bring it down again.'],['clinker','clinkers on the crater road'],['claim','Claim Office men in the north-west'],['ringer','ringers on the rocks'],['bellwright','The Bellwright has a new bell. Bring him down again.']];
function bounty(n){const [k,t]=BOARD[n%9],L=A.CAMPS.some(c=>c[0]===k)?A:D,boss=KINDS[k].boss;
 return {t:boss?t:'On the board: '+t,land:L.key,do:'fell',kind:k,spot:L.CAMPS.find(c=>c[0]===k)[1],n:boss?1:k==='clinker'?5:7,done:'The job is crossed off the board. There’s another under it.',bounty:true}}
const jobAt=i=>i<JOBS.length?JOBS[i]:bounty(i-JOBS.length);
// The Deepshelf moves twice a day. Here a day is short: the sand is under water for 40 seconds in every 100, for everybody at once.
const tide=ms=>{const t=(ms/1000)%100;return t<50?0:t<55?(t-50)/5:t<95?1:(100-t)/5};
function build(L){const {SPOTS}=L;
 const r=rng(L===A?99:412),g=new Uint8Array(N*N),at=(x,y)=>y*N+x,set=(x,y,v)=>{if(x>=0&&y>=0&&x<N&&y<N)g[at(x,y)]=v},near=(x,y,[a,b])=>Math.hypot(x-a,y-b);
 const clear=(x,y)=>Object.entries(SPOTS).some(([k,s])=>near(x,y,s)<({town:10,ring:5,crater:8,gate:4,head:8}[k]||7));
 const sea=(x,y)=>L===D&&x>54+Math.sin(y*.35)*3+Math.sin(y*.13+1)*3;
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
  if(x<2||y<2||x>N-3||y>N-3){set(x,y,ROCK);continue}
  if(sea(x,y)){set(x,y,LAVA);continue}
  if(L===A&&near(x,y,SPOTS.crater)>=8&&near(x,y,SPOTS.crater)<9.6){set(x,y,ROCK);continue}
  if(clear(x,y)){if(r()<.018&&near(x,y,SPOTS.town)>10)set(x,y,TREE);continue}
  const q=r();set(x,y,q<.05?ROCK:q<.115?TREE:ASH)}
 // Ridges and cracks of lava.
 for(let i=0;i<15;i++){let x=4+r()*56,y=4+r()*56,a=r()*6.3;for(let k=0;k<12;k++){const X=x|0,Y=y|0;if(!clear(X,Y)&&X>2&&Y>2&&X<N-3&&Y<N-3){if(L===A||i%3===0){set(X,Y,i%3?ROCK:LAVA);if(i%3)set(X+1,Y,ROCK)}}a+=(r()-.5)*.9;x+=Math.cos(a);y+=Math.sin(a)}}
 // Roads last, so every spot can be walked to.
 const road=(a,b)=>{let [x,y]=a,[X,Y]=b,k=0;while((x!==X||y!==Y)&&k++<200){for(let i=0;i<2;i++)for(let j=0;j<2;j++)set(x+i,y+j,ROAD);if(Math.abs(X-x)>Math.abs(Y-y)?r()<.8:r()<.2)x+=Math.sign(X-x);else y+=Math.sign(Y-y)}for(let i=0;i<2;i++)for(let j=0;j<2;j++)set(X+i,Y+j,ROAD)};
 const S=SPOTS;if(L===D){[[S.town,S.gate],[S.town,S.low],[S.town,S.iron],[S.iron,S.ringers],[S.ringers,S.bell],[S.town,S.silt],[S.town,S.claim],[S.iron,S.head],[S.silt,S.low]].forEach(([a,b])=>road(a,b));
  for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(g[at(x,y)]===ASH&&x>30+Math.sin(y*.3)*3)set(x,y,TIDE);
  for(let y=29;y<40;y++)for(let x=17;x<32;x++)set(x,y,TOWN);
  [[18,28],[25,28],[18,37],[25,38]].forEach(([x,y])=>{for(let i=0;i<3;i++)for(let j=0;j<2;j++)set(x+i,y+j,HOUSE)});set(21,35,WELL);return g}
 [[S.rock,S.gate],[S.town,S.ring],[S.town,S.rats],[S.town,S.rock],[S.rats,S.hounds],[S.rock,S.vent],[S.ring,S.ledger],[S.ledger,S.clinkers],[S.clinkers,S.crater],[S.ledger,S.vent],[S.hounds,S.ledger]].forEach(([a,b])=>road(a,b));
 for(let y=39;y<50;y++)for(let x=25;x<41;x++)set(x,y,TOWN);
 for(let y=36;y<41;y++)for(let x=29;x<37;x++)if(near(x+.5,y+.5,[32.5,38.5])<3)set(x,y,RING);
 [[26,39],[37,39],[26,46],[37,46]].forEach(([x,y])=>{for(let i=0;i<3;i++)for(let j=0;j<2;j++)set(x+i,y+j,HOUSE)});set(35,44,WELL);
 return g}
function finish(L){
 const GRID=L.GRID=build(L),{SPOTS}=L;
 L.tile=(px,py)=>{const x=px/T|0,y=py/T|0;return px<0||py<0||x>=N||y>=N?ROCK:GRID[y*N+x]};
 const free=L.free=(x,y,s=9)=>![[-s,-s/2],[s,-s/2],[-s,s/2],[s,s/2]].some(([a,b])=>SOLID.has(L.tile(x+a,y+b)));
 L.walk=(o,dx,dy,s)=>{if(free(o.x+dx,o.y,s))o.x+=dx;if(free(o.x,o.y+dy,s))o.y+=dy};
 L.spawn=()=>{const r=rng(7),out=[];
  L.CAMPS.forEach(([kind,spot,n,wide])=>{for(let i=0;i<n;i++){let x,y,k=0;do{const a=r()*6.283,d=wide*Math.sqrt(r())*T;x=(SPOTS[spot][0]+.5)*T+Math.cos(a)*d;y=(SPOTS[spot][1]+.5)*T+Math.sin(a)*d}while(!free(x,y,13)&&k++<60);
   out.push({id:out.length,kind,hx:x,hy:y,x,y,life:KINDS[kind].life,st:0,cd:1,gone:0,by:{},fx:0,fy:0})}});return out};
 // Things to pick up lie in the same places for everybody, and each player picks their own.
 const at=SPOTS[L===A?'rock':'iron'],r=rng(5),o=[];while(o.length<9){const a=r()*6.283,d=5*Math.sqrt(r())*T,x=(at[0]+.5)*T+Math.cos(a)*d,y=(at[1]+.5)*T+Math.sin(a)*d;if(free(x,y,8)&&o.every(p=>Math.hypot(p.x-x,p.y-y)>34))o.push({x,y})}
 L.ROCKS=o;L.stepFoes=(...a)=>stepFoes(L,...a);
 return Object.assign(L,{N,T,SIZE,KINDS,WEAPONS,COATS,SOLID,is:IS,rng,jobAt,tide})}
/** One step for the foes. Only one player's game runs this (the host); the others are told. players: [{id,x,y}] */
function stepFoes({walk},foes,players,dt,now){
 const downs=[];
 for(const f of foes){const k=KINDS[f.kind];
  if(f.gone){if(now>=f.gone){f.gone=0;f.x=f.hx;f.y=f.hy;f.life=k.life;f.by={};f.st=0}continue}
  if(f.life<=0){f.gone=now+(k.boss||22)*1000;downs.push({id:f.id,kind:f.kind,x:f.x,y:f.y,by:Object.keys(f.by)});f.st=0;continue}
  let p=null,best=k.boss?260:170;for(const q of players){const d=Math.hypot(q.x-f.x,q.y-f.y);if(d<best){best=d;p=q}}
  const home=Math.hypot(f.hx-f.x,f.hy-f.y);f.cd-=dt;
  // st: 0 idle or walking, 1 winding up (the circle shows), 2 striking
  if(f.st===1){if(f.cd<=0){f.st=2;f.cd=.18}continue}
  if(f.st===2){if(f.cd<=0){f.st=0;f.cd=k.boss?1.1:1.3}continue}
  if(p&&home<(k.boss?230:300)){
   if(best<k.reach*.85){if(f.cd<=0){f.st=1;f.cd=k.boss?.85:.55;f.fx=p.x;f.fy=p.y}}
   else{const s=k.speed*dt;walk(f,(p.x-f.x)/best*s,(p.y-f.y)/best*s,Math.min(13,k.size))}
  }else if(home>6){const s=k.speed*.8*dt;f.x+=(f.hx-f.x)/home*s;f.y+=(f.hy-f.y)/home*s;if(f.life<k.life)f.life=Math.min(k.life,f.life+dt*4)}
  else if(f.life<k.life){f.life=Math.min(k.life,f.life+dt*4);if(f.life===k.life)f.by={}}
 }
 return downs}
const IS={ASH,ROAD,ROCK,TREE,LAVA,HOUSE,TOWN,WELL,RING,TIDE};
globalThis.ExpanseLands={ashline:finish(A),deepshelf:finish(D),all:JOBS};
globalThis.ExpanseWorld=A;
})();
