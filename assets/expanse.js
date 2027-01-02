/* The Ninefold Expanse, the shared world: shared lands, real players, walking about and fighting in it together.
   expanse-world.js has the land, the foes and the jobs; dungeon-engine.js has the heroes and the ways to grow.
   Logged in, the server keeps the hero and decides hits, kills, finds and learning (supabase/migrations/*_expanse_server.sql), and
   logged-in players meet only each other. A guest's hero stays on the phone. In both, each phone says where its own player is and
   one of them (the host) walks the foes about, so places are not checked.
   Nobody can type to anybody: players have nine calls and ready-made names, so strangers can't write to a child here. */
(()=>{
const LANDS=globalThis.ExpanseLands,E=globalThis.DungeonEngine,{T,SIZE,N,KINDS,is,jobAt,rng,tide}=LANDS.ashline;
const FULL=9,SEND=180,GONE=7000;
const CALLS=['Over here!','Help!','Thank you','This way','Wait for me','Well fought','Let’s get the wyrm','Hello','Goodbye'];
const pair=(name,cls,land,kind,stats,face,about,coat)=>({name,cls,land,kind,stats,face,about,coat});
const HEROES=[
 pair('Curtis','Heir of the Lowfire','The Ashline','Ashborn',[3,1,1,2,1,2,1,1,1],0,'Measured with nothing. The ground goes warm when Demi is close.','#b4502a'),
 pair('Demi','Blood and Dark','The Redcourt','Demon-blooded',[1,3,1,2,2,1,1,1,1],3,'The Demon King’s daughter. Faster than she looks.','#8d1f2f'),
 ...E.HEROES.map((h,i)=>({...h,coat:['#4a6b8a','#77736d','#5b3f7d','#8a7a4f','#35636a','#c07a2c','#6e2a22','#3c4356','#c9a748'][i]}))];
const num=(v,a,b,d=0)=>Number.isFinite(v)?Math.min(b,Math.max(a,v)):d,dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));

/* ---------- Parties. A code is a letter for the kind (A: on the account, E: guests) and six more. The six make the land's number. ---------- */
const ABC='BCDFGHJKLMNPQRSTVWXZ';
const Party={
 make:account=>(account?'A':'E')+Array.from(crypto.getRandomValues(new Uint32Array(6)),n=>ABC[n%20]).join(''),
 clean:v=>{const c=String(v||'').toUpperCase().replace(/[^A-Z]/g,'');return new RegExp('^[AE]['+ABC+']{6}$').test(c)?c:''},
 show:c=>c.slice(0,1)+'-'+c.slice(1,4)+'-'+c.slice(4),
 land:c=>1000+[...c.slice(1)].reduce((n,x)=>n*20+ABC.indexOf(x),0),
 link:(c,land)=>'https://storyvs.ca/?party='+c+(land&&land!=='ashline'?'&land='+land:'')};

/* ---------- Other players. A link has: id, send(state), onPeer(fn(id,state)), onLeave(fn(id)), close(). ---------- */
function supabaseLink(client,land='ashline',party=''){ // One channel holds nine. A tenth player opens the next one.
 const id=Math.random().toString(36).slice(2,12);let room=party?Party.land(party):1,ch,got=()=>{},left=()=>{},shut=false;const at=Date.now();
 const join=()=>{const c=ch=client.channel('expanse:'+land+':'+room,{config:{broadcast:{self:false},presence:{key:id}}});
  c.on('broadcast',{event:'s'},m=>{const p=m.payload;if(c===ch&&p&&typeof p.id==='string'&&p.id.length<20)got(p.id,p.s)});
  c.on('presence',{event:'sync'},()=>{if(c!==ch||shut)return;const all=Object.entries(c.presenceState()).map(([k,v])=>[k,num(v[0]?.at,0,1e15)]).sort((a,b)=>a[1]-b[1]||(a[0]<b[0]?-1:1));link.others=all.length-1;
   if(party&&all.findIndex(x=>x[0]===id)>=FULL){shut=true;client.removeChannel(c);link.others=0;link.full?.();return}
   if(!party&&all.findIndex(x=>x[0]===id)>=FULL&&room<50){client.removeChannel(c);room++;join()}});
  c.on('presence',{event:'leave'},({key})=>{if(c===ch)left(key)});
  c.subscribe(s=>{if(s==='SUBSCRIBED')c.track({at})})};
 const link={id,others:0,get room(){return room},send:s=>{if(link.others>0)ch.send({type:'broadcast',event:'s',payload:{id,s}})},onPeer:f=>got=f,onLeave:f=>left=f,close:()=>{shut=true;client.removeChannel(ch)}};join();return link}

/** The server that keeps a logged-in player's hero. */
const supabaseServer=client=>Object.assign(async(fn,args)=>{const {data,error}=await client.rpc(fn,args);if(error)throw new Error(error.message);return data},{wake:()=>client.functions.invoke('expanse-world',{body:{}})});

/* ---------- How the six data lands look (expanse-nine.js). pool: edge, water, deep. wall: top, top again, face, lip. rock: dark, light. thing: dark, mid, light. ---------- */
const LOOK={
 highreach:{base:'#59647a',patch:['#66728a22','#465068','#6f7c9222','#4f5a7020'],road:['#7b8394','#959dab'],town:['#8a92a2','#808899','#666e7f'],pool:['#dfe8f2','#a9bdd4','#8aa4c2'],wall:['#2a3350','#323c5c','#77829c','#a3adc4'],rock:['#3a4358','#8791a8'],roof:['#3f5688','#55608c','#3d6a86','#6a5f8e'],out:'#1c2338',ember:'#eef4ff',edge:'#0a1024b0',boss:'#8fb4ff',thing:['#2f4a6a','#4f7fb0','#d8ecff'],tree:'flag',down:' in the lowest tower'},
 glassfield:{base:'#8f9c8d',patch:['#9fb0a022','#7f8d8030','#a9b8a822','#8a9a9a20'],road:['#a89f86','#c0b698'],town:['#b4ab94','#a9a089','#8b836c'],pool:['#e8f6f4','#a8d8dc','#d2f0f0'],wall:['#444','#555','#777','#999'],rock:['#5c7074','#b9d2d4'],roof:['#6a8f96','#7f9a8a','#8a8f6a','#5f8087'],out:'#46524c',ember:'#ffffff',edge:'#12201eb0',boss:'#5b4a7a',thing:['#4f8088','#a8dfe4','#ffffff'],tree:'glass',down:' by the finder’s fire'},
 doorlands:{base:'#3d3a52',patch:['#4a466422','#2f2c4230','#55507022','#3a405820'],road:['#58536a','#6b6680'],town:['#6f6a80','#656076','#4b475c'],pool:['#1a1828','#0f0e1a','#07070f'],wall:['#222','#333','#444','#555'],rock:['#262338','#615c7c'],roof:['#3c3560','#4c4468','#35486a','#5c4560'],out:'#16142a',ember:'#ffe0a0',edge:'#070612c0',boss:'#6a5ab0',thing:['#4a3a22','#b08a3c','#ffe49a'],tree:'door',down:' under the lamp'},
 redcourt:{base:'#54302f',patch:['#63383622','#42242430','#6f403822','#5a302820'],road:['#7d5148','#946357'],town:['#a06a58','#945f4f','#734538'],pool:['#2a1010','#6b1018','#8f1a22'],wall:['#2c1218','#381820','#6f2a30','#a3474a'],rock:['#351a1c','#7f4a46'],roof:['#7a1c26','#8f2c2a','#5f1a2c','#7c3524'],out:'#1c0c0f',ember:'#ffcf9a',edge:'#180406b8',boss:'#ff4a3a',thing:['#4a0c14','#b3182c','#ff8a7a'],tree:'banner',down:' in the usher’s hall'},
 oldwalk:{base:'#77705f',patch:['#857d6a22','#635d4e30','#8f866f22','#6a6a5820'],road:['#988e78','#afa48b'],town:['#b0a58c','#a59a82','#867c66'],pool:['#555','#555','#555'],wall:['#3c382f','#474238','#8b816c','#b9ae95'],rock:['#4a4539','#a79c84'],roof:['#7b6a4a','#6a6a58','#83705a','#5f6450'],out:'#282520',ember:'#f0e6c8',edge:'#14110ab0',boss:'#3a4a44',thing:['#5c5646','#a89d84','#ddd2b8'],tree:'block',down:' in the haulers’ yard'},
 longroad:{base:'#5d7040',patch:['#6b804a22','#4c5f3430','#7a8a4e22','#66703a20'],road:['#8d7650','#a68d62'],town:['#a88f66','#9d845c','#7c6846'],pool:['#8a7a50','#3f7f8a','#5aa0a8'],wall:['#333','#444','#555','#666'],rock:['#4c4c40','#9a9a86'],roof:['#8a5a30','#a06a34','#7a5a3a','#8f6b2c'],out:'#2c3a20',ember:'#fff2b0',edge:'#0c1406a8',boss:'#3c2a1c',thing:['#7a5a1c','#e0b040','#fff0a8'],tree:'leaf',down:' in Tilda’s kitchen'}};

/* ---------- The picture of the land, painted once ---------- */
function paintLand(W){const {SPOTS}=W,sea=W.key==='deepshelf',iron=W.key==='ironholds',L=LOOK[W.key],dry=!sea&&!iron&&!L;
 const c=document.createElement('canvas');c.width=c.height=SIZE;const g=c.getContext('2d'),r=rng(3),G=W.GRID,at=(x,y)=>G[y*N+x];
 g.fillStyle=L?L.base:sea?'#5f665f':iron?'#43454e':'#4b4140';g.fillRect(0,0,SIZE,SIZE);
 for(let i=0;i<900;i++){const x=r()*SIZE,y=r()*SIZE,s=30+r()*90;g.fillStyle=(L?L.patch.map(c=>c.slice(0,7)+'22'):sea?['#6f776c20','#4c555228','#7a7f6e22','#58675f18']:iron?['#50535e22','#33353d28','#5a565822','#6a4c3a18']:['#55494620','#3b323328','#5f4f4722','#6b523f18'])[i%4];g.beginPath();g.ellipse(x,y,s,s*.6,r()*3,0,7);g.fill()}
 const blob=(x,y,col,s)=>{g.fillStyle=col;g.beginPath();g.ellipse((x+.5)*T,(y+.5)*T,s*(1+r()*.15),s*(.9+r()*.15),0,0,7);g.fill()};
 const each=(kinds,f)=>{for(let y=0;y<N;y++)for(let x=0;x<N;x++)if(kinds.includes(at(x,y)))f(x,y)};
 if(sea){each([is.TIDE],(x,y)=>blob(x,y,'#9c8c6c',27));each([is.TIDE],(x,y)=>{if(r()<.5)blob(x,y,r()<.5?'#a8987855':'#8e7f6355',20);if(r()<.16){g.strokeStyle='#7d6f5488';g.beginPath();g.arc((x+r())*T,(y+r())*T,14,3.5,5.9);g.stroke()}})}
 each([is.ROAD],(x,y)=>blob(x,y,L?L.road[0]:iron?'#5b5652':'#7a6650',25));each([is.ROAD],(x,y)=>blob(x,y,L?L.road[1]:iron?'#6d6660':'#8b7459',19));
 each([is.TOWN,is.HOUSE,is.WELL,is.RING],(x,y)=>{g.fillStyle=L?L.town[(x+y)%2]:sea?(y%2?'#7d6a52':'#75634c'):iron?(x+y)%2?'#6f6a68':'#676261':(x+y)%2?'#87715a':'#806b55';g.fillRect(x*T-1,y*T-1,T+2,T+2);if(sea){g.fillStyle='#4e4030';g.fillRect(x*T-1,y*T+T-3,T+2,2);if((x+y)%3===0)g.fillRect(x*T+6,y*T,2,T-3)}else{g.strokeStyle=L?L.town[2]+'66':iron?'#4a474855':'#6a573f55';g.strokeRect(x*T+4,y*T+5,T-9,T-10)}});
 if(dry){const [x,y]=[32.5*T,38.5*T];g.strokeStyle='#d2bd92';g.lineWidth=5;g.beginPath();g.ellipse(x,y,82,62,0,0,7);g.stroke();g.lineWidth=2;g.beginPath();g.ellipse(x,y,66,48,0,0,7);g.stroke();g.lineWidth=1}
 each([is.LAVA],(x,y)=>blob(x,y,L?L.pool[0]:sea?'#c9d6cf':'#241615',sea||L?29:27));each([is.LAVA],(x,y)=>blob(x,y,L?L.pool[1]:sea?'#2f6572':'#c73c14',sea||L?25:19));each([is.LAVA],(x,y)=>blob(x,y,L?L.pool[2]:sea?'#245462':'#ff9a2e',sea||L?17:11));
 if(L){const [x,y]=SPOTS.boss.map(v=>(v+.5)*T);const q=g.createRadialGradient(x,y,20,x,y,8*T);q.addColorStop(0,L.boss+'99');q.addColorStop(.5,L.boss+'44');q.addColorStop(1,L.boss+'00');g.fillStyle=q;g.beginPath();g.arc(x,y,8*T,0,7);g.fill();const [a,b]=SPOTS.go.map(v=>(v+.5)*T);g.strokeStyle=L.road[1];g.lineWidth=4;g.beginPath();g.ellipse(a,b,74,50,0,0,7);g.stroke();g.lineWidth=1.5;g.beginPath();g.ellipse(a,b,60,39,0,0,7);g.stroke();g.lineWidth=1}
 if(!sea&&!L){const [x,y]=(SPOTS.crater||SPOTS.forge).map(v=>(v+.5)*T);const q=g.createRadialGradient(x,y,20,x,y,8*T);q.addColorStop(0,'#a8401a');q.addColorStop(.35,'#5d2b20');q.addColorStop(1,'#2f232500');g.fillStyle=q;g.beginPath();g.arc(x,y,8*T,0,7);g.fill()}
 if(iron){const [x,y]=SPOTS.stair.map(v=>(v+.5)*T);for(let i=0;i<6;i++){g.fillStyle=['#8a817a','#6f6660','#5a4a42','#6b3a22','#a8481a','#ff9a3a'][i];g.fillRect(x-46+i*5,y-34+i*11,92-i*10,12)}}
 if(dry){const [x,y]=SPOTS.vent.map(v=>(v+.5)*T);g.fillStyle='#2f5b63';g.beginPath();g.ellipse(x,y,70,46,0,0,7);g.fill();g.fillStyle='#5fa3a4';g.beginPath();g.ellipse(x-6,y-5,52,31,0,0,7);g.fill()}
 {const [x,y]=SPOTS.gate.map(v=>(v+.5)*T);g.fillStyle='#d9c79a';g.globalAlpha=.35;g.beginPath();g.ellipse(x,y,58,40,0,0,7);g.fill();g.globalAlpha=1}
 for(let i=0;i<5200;i++){const x=r()*SIZE,y=r()*SIZE;g.fillStyle=r()<.5?'#2a222355':'#a18d7a40';g.fillRect(x,y,1+r()*3,1+r()*2)}
 each([is.ASH],(x,y)=>{if(!iron&&r()<.07){g.strokeStyle=L?L.rock[1]:'#8d7757';g.beginPath();for(let k=-2;k<3;k++){g.moveTo((x+.5)*T,(y+.7)*T);g.lineTo((x+.5)*T+k*4,(y+.3)*T-r()*6)}g.stroke()}});
 // The mountain's own rock: a dark top, and a lit face where the floor begins below it.
 if(iron||L){const [top,top2,face,lip]=L?L.wall:['#24252c','#2d2f37','#5b5d68','#757783'];each([is.WALL],(x,y)=>{g.fillStyle=top;g.fillRect(x*T-1,y*T-1,T+2,T+2);if(r()<.5){g.fillStyle=top2;g.beginPath();g.ellipse((x+r())*T,(y+r())*T,12,7,r()*3,0,7);g.fill()}});
  each([is.WALL],(x,y)=>{if(y<N-1&&at(x,y+1)!==is.WALL){g.fillStyle=face;g.fillRect(x*T-1,y*T+10,T+2,T-10);g.fillStyle=lip;g.fillRect(x*T-1,y*T+8,T+2,3);g.fillStyle=top+'66';for(let i=0;i<3;i++)g.fillRect(x*T+3+i*10+r()*4,y*T+14+r()*4,2,9+r()*6);g.fillStyle='#0005';g.fillRect(x*T-1,y*T+T-1,T+2,7)}else for(const [a,b,X,Y,w,h] of [[0,-1,0,0,T,3],[1,0,T-3,0,3,T],[-1,0,0,0,3,T]])if(at(x+a,y+b)!==undefined&&at(x+a,y+b)!==is.WALL){g.fillStyle=face;g.fillRect(x*T+X,y*T+Y,w,h)}})}
 return c}
const tallIn=W=>{const r=rng(11),o=[],sea=W.key==='deepshelf',iron=W.key==='ironholds';for(let y=0;y<N;y++)for(let x=0;x<N;x++){const k=W.GRID[y*N+x];if(k===is.ROCK||k===is.TREE)o.push({k,x:(x+.5)*T,y:(y+.9)*T,s:.8+r()*.5,v:r()})}
 (W.HOUSES||(sea?[[18,28],[25,28],[18,37],[25,38]]:iron?[[24,42],[38,42],[24,51],[38,51]]:[[26,39],[37,39],[26,46],[37,46]])).forEach(([x,y],i)=>o.push({k:is.HOUSE,x:(x+1.5)*T,y:(y+2)*T,i}));o.push(W.WELLAT?{k:is.WELL,x:(W.WELLAT[0]+.5)*T,y:(W.WELLAT[1]+.9)*T}:sea?{k:is.WELL,x:21.5*T,y:35.9*T}:iron?{k:is.WELL,x:36.5*T,y:50.9*T}:{k:is.WELL,x:35.5*T,y:44.9*T},{k:'fire',x:W.FIRE[0]*T,y:W.FIRE[1]*T},{k:'gate',x:(W.SPOTS.gate[0]+.5)*T,y:(W.SPOTS.gate[1]+.5)*T});if(sea)o.push({k:'bell',x:(W.SPOTS.bell[0]+.5)*T,y:W.SPOTS.bell[1]*T});if(iron)o.push({k:'forge',x:30.5*T,y:5*T});return o};

/* ---------- The game ---------- */
let on=null,told='',hunting=0,wokeAt=-1e9; // told, hunting: kept when a player walks from one land to the next.
function open({link,server,key='sv_expanse',leave,party='',move,enter,land='ashline'}={}){
 if(on)on.close();const W=LANDS[land]||LANDS.ashline,{SPOTS}=W,sea=W.key==='deepshelf',iron=W.key==='ironholds',look=LOOK[W.key],tall=tallIn(W),OFF=W.foe0; // OFF: where this land's foes start in the server's numbers.
 const root=document.createElement('div');root.className='xp';root.innerHTML='<canvas aria-label="'+W.name+'"></canvas><div class="xp-top"><div class="xp-me"><img alt=""><div><b></b><small></small><div class="xp-bar"><i></i></div><div class="xp-bar l"><i></i></div></div></div><div class="xp-side"><button type="button" class="xp-sq" data-a="party">Party</button><button type="button" class="xp-sq" data-a="call">Call</button><button type="button" class="xp-sq" data-a="bag">Bag</button></div><div class="xp-job" role="status"></div><button type="button" class="xp-news" data-a="news" hidden></button><div class="xp-pals" hidden></div></div><div class="xp-say" role="status" hidden></div><div class="xp-hint">Put your thumb here to walk</div><div class="xp-stick" hidden><i></i></div><div class="xp-acts"><button type="button" class="mend">Mend</button><button type="button" class="roll">Roll</button><button type="button" class="hit">Hit</button></div><div class="xp-page" hidden><div></div></div>';
 document.body.append(root);const q=s=>root.querySelector(s),cv=q('canvas'),g=cv.getContext('2d'),ground=paintLand(W);
 const faces=[0,1,2,3,4].map(n=>(globalThis.EXPANSE_FACES||[])[n]||'./assets/ui/night/p'+n+'.webp');
 let me=null,foes=W.spawn(),peers=new Map(),seq=0,hits=[],downs=[],mend=null,call=null,seen={},hostWas=true,bits=[],texts=[],embers=[],shake=0,cam={x:0,y:0},dead=false,last=0,lastSend=0,saveAt=0,sayTill=0,sayQ=[],page='',swing=0,frame=0;
 let news=null,newsAt=0,newsBusy=false; // What the world is up to. The server and an AI run it (supabase/functions/expanse-world).
 let kept=null,lifes=[],struck={},lost=0; // kept: the hero on the server. lifes: what the server said the foes have left, to tell the others.
 const load=()=>{if(server)return kept&&HEROES[kept.hero]?kept:null;try{const s=JSON.parse(localStorage.getItem(key));return s&&HEROES[s.hero]?s:null}catch(e){return null}},store=()=>{if(server)return;try{localStorage.setItem(key,JSON.stringify({hero:me.hero,stats:me.stats,level:me.level,learn:me.learn,wep:me.wep,coat:me.coat,rock:me.rock,job:me.job,n:me.n,got:me.got}))}catch(e){}};
 const maxLife=()=>14+me.stats[5]*5+me.stats[0]*1+me.coat*4+me.level*2,force=()=>1.6+me.stats[0]*.8+me.stats[8]*.25+me.wep*.95+me.level*.25,pace=()=>108+me.stats[1]*10,need=()=>7+me.level*8;
 async function be(i,s){if(server&&!s){try{s=null;kept=await server('expanse_do',{p_what:'start',p_arg:i})}catch(e){lostServer(e);return}if(dead)return}
  const h=HEROES[i];me={hero:i,x:enter===2?(SPOTS.gate[0]+.5)*T:W.FIRE[0]*T+(Math.random()-.5)*90,y:enter===2?(SPOTS.gate[1]+.5)*T:(W.FIRE[1]+1.6)*T,dx:0,dy:1,walk:0,hurt:0,gate:0,cd:0,roll:0,rollCd:0,mendCd:0,safe:0,stats:[...h.stats],level:1,learn:0,wep:0,coat:0,rock:0,job:0,n:0,got:[],moved:false,
   ...(s?{stats:h.stats.map((v,k)=>num(s.stats?.[k],1,3,v)),level:num(s.level,1,9,1),learn:num(s.learn,0,999),wep:num(s.wep,0,8)|0,coat:num(s.coat,0,8)|0,rock:num(s.rock,0,99)|0,job:num(s.job,0,1e6)|0,n:num(s.n,0,99)|0,got:Array.isArray(s.got)?s.got.filter(x=>x>=0&&x<9):[]}:{})};
  me.life=maxLife();q('.xp-me img').src=faces[h.face]||faces[0];cam.x=me.x;cam.y=me.y;closePage();hud();store();
  if(party)say('You’re in party '+Party.show(party)+'. Blue arrows point to your friends.',5);
  if(enter===2)say(W.hello?W.hello:iron?'The Ironholds. Forge-cities cut into the root of a mountain. It’s warm in here, and it hums.':sea?'The Deepshelf. The ground smells of salt, and some of it is only ground until the tide comes in.':'The Ashline. Warm underfoot, and dry again.',6);
  if(!s&&W.key!=='ashline')say('This is a hard land to start in. Stay close to your friends, or take the gate to the Ashline.',7);else if(!s)say('Cinderwell hasn’t had rain in eleven weeks, and the well is dry. Follow the gold arrow to the Reader.',7);else if(enter!==2)say('Welcome back, '+h.name+'.',3)}
 const job=()=>jobAt(me.job),here=()=>job().land===W.key;
 // Where the gate goes: to the land of the job in hand, or round to the next land that is open.
 const other=()=>{if(!me)return LANDS[W.next];const e=hunted();if(e&&e.land!==W.key)return LANDS[e.land];if(!here())return LANDS[job().land];for(let L=LANDS[W.next];L!==W;L=LANDS[L.next])if(me.job>=L.first)return L;return LANDS[W.next]};
 const nextLand=old=>{if(old===8)say('The town feasts. And the road east is open: the Deepshelf. Follow the gold arrow.',7);if(old===17)say('The harbour feasts. And the next road is open: the Ironholds, under the mountain. Follow the gold arrow.',7);if(old===26)say('The whole mountain feasts, quietly. And the next road is open: the Highreach. Follow the gold arrow.',7);const done=Object.values(LANDS).find(L=>L.feast&&L.first+8===old);if(done)say(done.feast,8)};
 /* Logged in: ask the server, then show what it says. */
 const lostServer=e=>{console.warn('The Ashline:',e.message);const t=performance.now();if(t-lost>8000){lost=t;sayQ.unshift(['The server didn’t answer. Check your signal and try again.',4])}};
 function take(h){if(!h||!me||dead)return;kept=h;const old={job:me.job,wep:me.wep,coat:me.coat,rock:me.rock,level:me.level},was=job();
  me.stats=h.stats.map((v,k)=>num(v,1,3,me.stats[k]));for(const k of ['level','learn','wep','coat','rock','job','n'])me[k]=num(h[k],0,1e9);me.got=h.got||[];
  if(me.job>old.job){say(was.done,6);nextLand(old.job)}
  if(me.wep>old.wep){say((was.do==='forge'||talked==='smith'?'The smith hands you ':'You found ')+W.WEAPONS[me.wep]+'.',4);burst(me.x,me.y-20,'#ffd277',16)}
  if(me.coat>old.coat){say('You found '+W.COATS[me.coat]+'.',4);burst(me.x,me.y-20,'#ffd277',16)}
  if(me.rock>old.rock)float(me.x,me.y-46,W.item);
  if(me.level>old.level){me.life=maxLife();burst(me.x,me.y-20,'#ffd277',30);say(E.nameWords({level:me.level})+'.',3)}
  hud()}
 const asking={};async function ask(what,arg=0){if(asking[what])return;asking[what]=1;try{take(await server('expanse_do',{p_what:what,p_arg:arg}))}catch(e){lostServer(e)}finally{setTimeout(()=>{asking[what]=0},what==='talk'||what==='go'?1500:150)}}
 function foeLife(id,life,ms,mine){const f=foes[id];if(!f)return;f.life=life;if(ms>0&&!f.gone){f.gone=performance.now()+ms;f.st=0;burst(f.x,f.y-10,f.kind==='red'?'#c3172c':'#8a7a70',KINDS[f.kind].boss?60:18);if(news?.now?.kind===f.kind)newsAt=Math.min(newsAt,performance.now()+2500);if(KINDS[f.kind].boss&&(mine||struck[id]>performance.now()-60000))say(KINDS[f.kind].name.replace('the','The')+' is down!',4);if(!mine&&struck[id]>performance.now()-60000)setTimeout(()=>ask('load'),250);delete struck[id]}}
 async function swingAt(ids){ids.forEach(i=>{struck[i]=performance.now()});try{const a=await server('expanse_hit',{p_room:link?.room||1,p_foes:ids.map(i=>i+OFF)});if(!a||dead)return;for(const [at,life,ms] of a.foes){const id=at-OFF;foeLife(id,+life,+ms,true);lifes=[...lifes,[++seq,id,+life,+ms]].slice(-8)}take(a.hero);sendSoon()}catch(e){lostServer(e)}}
 function hud(){const h=HEROES[me.hero],j=job();q('.xp-me b').textContent=h.name;q('.xp-me small').textContent=E.nameWords({level:me.level});q('.xp-bar i').style.width=100*Math.max(0,me.life)/maxLife()+'%';q('.xp-bar.l i').style.width=me.level>=9?'100%':100*Math.min(1,me.learn/need())+'%';
  const el=q('.xp-job'),t=j.t+'|'+me.n;if(el.dataset.t!==t){el.dataset.t=t;el.textContent=j.t;if(j.n>1){const s=document.createElement('span');s.textContent='●'.repeat(me.n)+'○'.repeat(j.n-me.n);s.setAttribute('aria-label',me.n+' of '+j.n);el.append(s)}}}
 function say(t,secs=4){sayQ.push([t,secs])}
 function float(x,y,t,c='#ffe6a8'){texts.push({x,y,t,c,a:1.3})}
 function burst(x,y,c,n=8){for(let i=0;i<n;i++)bits.push({x,y,vx:(Math.random()-.5)*190,vy:(Math.random()-.8)*170,a:.6,c})}

 /* Jobs, growing and things */
 function progress(n=1){if(server){const j=job();if(j.do==='talk'||j.do==='go')ask(j.do);return}const j=job();me.n=Math.min(j.n,me.n+n);if(me.n>=j.n){say(j.done,6);me.job++;me.n=0;me.got=[];teach(j.bounty?4:5);nextLand(me.job-1)}hud();store()}
 function teach(n){if(server)return;if(me.level>=9)return;me.learn+=n;if(me.learn>=need()&&!page)grow();hud()}
 function grow(){const st={hero:{stats:me.stats},level:me.level};const ways=E.growth(st);if(!me.stats.some(v=>v<3)){levelUp();return}
  show('grow','<h2>Something in you has changed</h2><p>What is it?</p><div class="xp-who">'+ways.map(w=>'<button type="button" class="xp-pick w" data-grow="'+w.stat+'"><b>'+esc(w.t)+'</b><small>'+['You hit harder.','You move and strike faster.','You find better things.','You mend yourself sooner.','The smith asks less of you.','You last longer.','You mend others better.','You roll more often.','You hit harder beside friends.'][w.stat]+'</small></button>').join('')+'</div>')}
 function levelUp(stat){if(server){ask('grow',stat||0);return}me.learn=Math.max(0,me.learn-need());me.level++;if(stat!==undefined)me.stats[stat]=Math.min(3,me.stats[stat]+1);me.life=maxLife();burst(me.x,me.y-20,'#ffd277',30);say(E.nameWords({level:me.level})+'.',3);hud();store()}
 function loot(kind){if(server)return;const k=KINDS[kind],luck=.34+me.stats[2]*.08;if(!k.boss&&Math.random()>luck)return;
  const which=Math.random()<.5?'wep':'coat',list=which==='wep'?W.WEAPONS:W.COATS,top=Math.min(8,k.gear-1+(k.boss?1:0)),r=Math.min(top,me[which]+1);
  if(r>me[which]){me[which]=r;if(which==='coat')me.life=Math.min(maxLife(),me.life+4);say('You found '+list[r]+'.',4);burst(me.x,me.y-20,'#ffd277',16)}else{me.rock++;float(me.x,me.y-46,W.item)}hud();store()}
 function talk(p){const j=job();
  if(here()&&j.do==='talk'&&j.who===p.id){progress();return}
  if(p.id==='smith'&&server){if(here()&&j.do==='forge'||me.rock>=2&&me.wep<8){const w=me.wep;ask('forge').then(()=>{if(me.wep===w)say(saying(p),5)});return}}
  else if(p.id==='smith'){const ask=Math.max(2,4-me.stats[4]+(me.wep>3?1:0));if(here()&&j.do==='forge'){me.wep=Math.min(8,Math.max(1,me.wep+1));me.rock=Math.max(0,me.rock-3);burst(p.at[0]*T,p.at[1]*T,'#ffb04a',20);say('The smith hands you '+W.WEAPONS[me.wep]+'.',4);progress();return}
   if(me.wep<8&&me.rock>=ask){me.rock-=ask;me.wep++;burst(p.at[0]*T,p.at[1]*T,'#ffb04a',20);say('The smith hands you '+W.WEAPONS[me.wep]+'.',4);hud();store();return}}
  say(saying(p),5)}
 /* What the world is up to. Words written by the AI are only ever put on the page as text. */
 const text=(v,n=400)=>typeof v==='string'?v.slice(0,n):'',landName=L=>L.name.replace('The','the');
 const saying=p=>{const e=news?.now;return e&&e.land===W.key&&text(e.words.says?.[W.PEOPLE.indexOf(p)],200)||p.say};
 const campOf=e=>LANDS[e.land].CAMPS.find(c=>c[0]===e.kind)?.[1],reach=e=>e.land===W.key||me.job>=LANDS[e.land].first;
 const lampsOf=e=>{const n=num(e.lamps,0,9)|0;return '●'.repeat(n)+'○'.repeat(9-n)};
 const hunted=()=>{const e=news?.now;return e&&hunting===e.id&&reach(e)?e:null},target=()=>{const e=hunted();return e?{do:'fell',kind:e.kind,spot:campOf(e),land:e.land}:job()};
 async function hearNews(){if(newsBusy)return;newsBusy=true;newsAt=performance.now()+45000;let a;try{a=await server('expanse_news',{})}catch(e){console.info('World news:',e.message);newsAt=performance.now()+300000;return}finally{newsBusy=false}if(dead||!a||!me)return;
  const ok=e=>e&&typeof e==='object'&&typeof e.land==='string'&&Object.hasOwn(LANDS,e.land)&&e.land!=='all'&&e.words&&typeof e.words==='object'?e:null;let n=ok(a.now),l=ok(a.last);if(n&&!campOf(n))n=null;
  news={now:n,last:l};
  if(n&&told!=='n'+n.id){told='n'+n.id;say(text(n.words.title,60)+'. '+(n.land===W.key?'Everyone’s needed.':'It’s in '+landName(LANDS[n.land])+'.'),5)}
  else if(!n&&l&&told!=='l'+l.id){told='l'+l.id;say(text(l.won?l.words.won:l.words.lost),8);if(l.won&&l.land===W.key)burst(me.x,me.y-30,'#ffd277',60)}
  if(a.thanks){say('For helping, the smiths have put some things aside for you.',5);ask('load')}
  if(a.quiet&&server.wake&&performance.now()-wokeAt>240000){wokeAt=performance.now();Promise.resolve(server.wake()).then(()=>{newsAt=Math.min(newsAt,performance.now()+500)},()=>{})}
  newsBar();if(page==='news')newsPage()}
 function newsBar(){const b=q('.xp-news'),e=news?.now;b.hidden=!e;if(e){b.textContent=text(e.words.title,60);const s=document.createElement('span');s.textContent=lampsOf(e);s.setAttribute('aria-label',(num(e.lamps,0,9)|0)+' of nine lamps lit');b.append(s)}}
 function newsPage(){const e=news?.now;if(!e){closePage();return}show('news',back+'<h2>'+esc(text(e.words.title,60))+'</h2><p>'+esc(text(e.words.tale))+'</p><p class="xp-lamps" aria-hidden="true">'+lampsOf(e)+'</p><p>When all nine lamps are lit, '+esc(landName(LANDS[e.land]))+' has won. Everybody who’s playing helps to light them, and the smiths thank everyone who did.</p>'
  +(reach(e)?'<button type="button" class="xp-go" data-a="hunt">'+(hunted()?'Back to my own job':'Show me the way')+'</button>':'<p>It’s in '+esc(landName(LANDS[e.land]))+'. The road there opens when your jobs before it are done.</p>'))}
 let talked='';
 function around(dt){
  const near=W.PEOPLE.find(p=>Math.hypot(p.at[0]*T-me.x,p.at[1]*T-me.y)<42);if(near&&talked!==near.id){talked=near.id;talk(near)}if(!near)talked='';
  const j=job();if(here()&&j.do==='go'&&Math.hypot((SPOTS[j.spot][0]+.5)*T-me.x,(SPOTS[j.spot][1]+.5)*T-me.y)<110)progress();
  W.ROCKS.forEach((r,i)=>{if(here()&&j.do==='pick'&&!me.got.includes(i)&&Math.hypot(r.x-me.x,r.y-me.y)<26){if(server){ask('pick',i);return}me.got.push(i);me.rock++;float(r.x,r.y-10,W.item);burst(r.x,r.y,'#ff9a2e',8);progress()}});
  const gx=(SPOTS.gate[0]+.5)*T,gy=(SPOTS.gate[1]+.5)*T,gd=Math.hypot(gx-me.x,gy-me.y);
  if(gd>120)me.gate=1;else if(gd<34&&me.gate){me.gate=0;const to=other();if(me.job<to.first)say('The road to '+to.name.replace('The','the')+' is shut until your jobs here are done.',4);else if(!move)say('The road goes on in the live app.',4);else{store();const go=move;setTimeout(()=>{if(dead)return;close();go(party,2,to.key)},0);return}}
  const fire=Math.hypot(W.FIRE[0]*T-me.x,W.FIRE[1]*T-me.y)<105;if(me.life<maxLife()){const was=me.life;me.life=Math.min(maxLife(),me.life+dt*(fire?7:me.safe<-5?.35+me.stats[3]*.35:0));if((was|0)!==(me.life|0))hud()}}
 function wound(n,from){if(me.safe>0||me.roll>0||page)return;me.life-=Math.max(1,n*2.1-me.coat*.25);me.hurt=.3;me.safe=.45;shake=7;burst(me.x,me.y-14,'#d3482f',9);navigator.vibrate?.(40);
  if(me.life<=0){me.x=W.FIRE[0]*T;me.y=(W.FIRE[1]+1.6)*T;me.life=maxLife()*.6;me.rock=0;me.safe=3;if(server)ask('fall');say('You wake by the fire'+(sea?' on the harbour boards':look?look.down:iron?' in the hall of doors':' in Cinderwell')+'. Somebody carried you, and your pockets are empty.',5);store()}hud()}

 /* Doing things */
 const friends=()=>[...peers.values()].filter(p=>p.s&&!p.s.away&&Math.hypot(p.s.x-me.x,p.s.y-me.y)<190);
 const isPair=p=>me.hero<2&&p.s.hero<2&&p.s.hero!==me.hero;
 function strike(){if(!me||page||me.cd>0||me.roll>0)return;me.cd=.52-me.stats[1]*.05;swing=.22;seq++;
  let aim=null,bd=92;for(const f of foes)if(!f.gone&&f.life>0){const d=dist(f,me)-KINDS[f.kind].size;if(d<bd){bd=d;aim=f}}
  if(aim){const d=dist(aim,me)||1;me.dx=(aim.x-me.x)/d;me.dy=(aim.y-me.y)/d}
  const fr=friends(),dmg=force()*(1+(fr.length?.08+me.stats[8]*.05:0)+(fr.some(isPair)?.35:0));
  const ids=[];for(const f of foes){if(f.gone||f.life<=0)continue;const d=dist(f,me),k=KINDS[f.kind];if(d>46+k.size)continue;if(d>20&&((f.x-me.x)*me.dx+(f.y-me.y)*me.dy)/d<.25)continue;
   burst(f.x,f.y-k.size*.6,f.kind==='red'?'#c3172c':'#ffb04a',7);f.flash=.12;if(server){ids.push(f.id);continue}hits.push([++hitN,f.id,+dmg.toFixed(2)]);if(hosting())hurtFoe(f,dmg,link?.id||'me')}
  if(ids.length)swingAt(ids.slice(0,6));hits=hits.slice(-10);sendSoon()}
 let hitN=0;
 function roll(){if(!me||page||me.rollCd>0)return;me.roll=.24;me.rollCd=1.5-me.stats[7]*.25;sendSoon()}
 function mendAll(){if(!me||page||me.mendCd>0)return;me.mendCd=14;const n=5+me.stats[6]*4;me.life=Math.min(maxLife(),me.life+n);mend=[++seq,n];burst(me.x,me.y-14,'#8fe0b0',22);float(me.x,me.y-50,'mended','#aef0c6');hud();sendSoon()}
 function hurtFoe(f,d,who){if(f.gone||f.life<=0)return;f.life-=d;f.by[who]=1}
 function fell(d){const mine=d.by.includes(link?.id||'me');burst(d.x,d.y-10,d.kind==='red'?'#c3172c':'#8a7a70',KINDS[d.kind].boss?60:18);if(!mine||!me)return;const k=KINDS[d.kind];teach(k.worth);const j=job();if(j.do==='fell'&&j.kind===d.kind)progress();loot(d.kind);if(k.boss)say(k.name.replace('the','The')+' is down!',4)}

 /* Together. The player with the lowest id moves the foes for everybody. */
 const hosting=()=>{if(!link)return true;for(const [id,p] of peers)if(p.s&&!p.s.away&&id<link.id)return false;return true};
 const sendSoon=()=>{lastSend=Math.min(lastSend,performance.now()-SEND+40)};
 function state(away){const r=v=>Math.round(v);return {hero:me.hero,x:r(me.x),y:r(me.y),dx:+me.dx.toFixed(2),dy:+me.dy.toFixed(2),life:+(me.life/maxLife()).toFixed(2),wep:me.wep,level:me.level,sw:seq,hits,mend,call,...(server?{lifes}:{}),away:!!away,
  ...(hosting()&&!away?{foes:foes.map(f=>f.gone?[f.id]:[f.id,r(f.x),r(f.y),+f.life.toFixed(1),f.st]),downs}:{})}}
 function heard(id,s){if(!s||typeof s!=='object'||!HEROES[s.hero]||peers.size>40&&!peers.has(id))return;
  let p=peers.get(id);const fresh=!p;if(!p){p={x:num(s.x,0,SIZE),y:num(s.y,0,SIZE),walk:0,hit:null,down:null,sw:s.sw,mend:s.mend?.[0]??0,call:s.call?.[0]??0,talk:0,swing:0};peers.set(id,p)}
  s={...s,x:num(s.x,0,SIZE),y:num(s.y,0,SIZE),dx:num(s.dx,-1,1),dy:num(s.dy,-1,1),life:num(s.life,0,1,1),level:num(s.level,1,9,1)};p.s=s;p.when=performance.now();
  if(fresh&&me&&!s.away)say(HEROES[s.hero].name+' is in '+W.name.replace('The','the')+'.',3);
  if(s.sw!==p.sw){p.sw=s.sw;p.swing=.22}
  const list=Array.isArray(s.hits)?s.hits.slice(-10):[],top=list.reduce((m,h)=>Math.max(m,num(h?.[0],0,1e9)),0);
  if(p.hit===null)p.hit=top;else{for(const h of list)if(h[0]>p.hit){const f=foes[h[1]];if(f&&!f.gone){f.flash=.12;burst(f.x,f.y-10,'#ffb04a',5);if(hosting())hurtFoe(f,num(h[2],0,30),id)}}p.hit=Math.max(p.hit,top)}
  if(server&&Array.isArray(s.lifes)){const l=s.lifes.slice(-8),t=l.reduce((m,x)=>Math.max(m,num(x?.[0],0,1e9)),0);if(p.life===undefined)p.life=t;else{for(const x of l)if(x?.[0]>p.life)foeLife(num(x[1],0,foes.length-1)|0,num(x[2],0,9999),num(x[3],0,180000),false);p.life=Math.max(p.life,t)}}
  if(Array.isArray(s.mend)&&s.mend[0]!==p.mend){p.mend=s.mend[0];burst(s.x,s.y-14,'#8fe0b0',16);if(me&&Math.hypot(s.x-me.x,s.y-me.y)<150){me.life=Math.min(maxLife(),me.life+num(s.mend[1],0,20));float(me.x,me.y-50,'mended','#aef0c6');hud()}}
  if(Array.isArray(s.call)&&s.call[0]!==p.call){p.call=s.call[0];p.said=CALLS[s.call[1]]||'';p.talk=4}
  // Only the player who is the host may say where the foes are.
  const lowest=[...peers].filter(([,v])=>v.s&&!v.s.away).map(x=>x[0]).concat(link.id).sort()[0];
  if(id===lowest&&Array.isArray(s.foes)){for(const a of s.foes){const f=foes[a?.[0]];if(!f)continue;if(a.length<4){if(!f.gone)f.gone=performance.now()+(KINDS[f.kind].boss||22)*1000;continue}
    if(f.gone){f.gone=0;f.x=num(a[1],0,SIZE);f.y=num(a[2],0,SIZE)}f.tx=num(a[1],0,SIZE);f.ty=num(a[2],0,SIZE);if(!server)f.life=num(a[3],0,9999);const st=num(a[4],0,2);if(st===2&&f.st!==2)bite(f);f.st=st}
   const ds=!server&&Array.isArray(s.downs)?s.downs.slice(-8):[],t=ds.reduce((m,d)=>Math.max(m,num(d?.n,0,1e9)),0);
   if(p.down===null)p.down=t;else{for(const d of ds)if(d.n>p.down&&KINDS[d.kind]&&Array.isArray(d.by))fell({...d,x:num(d.x,0,SIZE),y:num(d.y,0,SIZE)});p.down=Math.max(p.down,t)}}}
 const bite=f=>{const k=KINDS[f.kind];if(me&&dist(f,me)<k.reach+8)wound(k.hurt,f)};
 if(link){link.full=()=>{if(!dead)show('full',(leave?'<button type="button" class="xp-sq" data-a="leave">← Leave</button>':'')+'<h2>That party is full</h2><p>Nine is the most. Ask somebody to make room, or play in the open land.</p><button type="button" class="xp-go" data-a="unparty">Play in the open land</button>')};link.onPeer(heard);link.onLeave(id=>peers.delete(id))}

 /* The picture */
 const shade=(x,y,a,b)=>{g.fillStyle='#0006';g.beginPath();g.ellipse(x,y,a,b,0,0,7);g.fill()};
 function person(x,y,coat,dx,dy,t,o={}){const bob=o.moving?Math.abs(Math.sin(t*11))*3:Math.sin(t*2)*.8,f=dx<0?-1:1;shade(x,y+2,13,6);g.save();g.translate(x,y-bob);g.scale(f*1.12,1.12);
  const leg=o.moving?Math.sin(t*11)*4:0;g.fillStyle='#2a1d18';g.fillRect(-6+leg*.5,-9,5,10+bob*.6);g.fillRect(1-leg*.5,-9,5,10+bob*.6);
  g.fillStyle=coat;g.beginPath();g.moveTo(-7,-26);g.quadraticCurveTo(-13,-12,-10,-4);g.lineTo(10,-4);g.quadraticCurveTo(12,-14,7,-26);g.closePath();g.fill();g.fillStyle='#0003';g.beginPath();g.moveTo(-7,-26);g.quadraticCurveTo(-13,-12,-10,-4);g.lineTo(-2,-4);g.lineTo(-2,-26);g.fill();
  g.fillStyle='#3a251b';g.fillRect(-9,-14,19,3);g.fillStyle='#d9a67c';g.beginPath();g.arc(1,-31,7,0,7);g.fill();g.fillStyle=coat;g.beginPath();g.arc(-.5,-32,8.6,2.2,5.6);g.quadraticCurveTo(2,-40,-4,-42);g.fill();g.fillStyle='#1c1210';g.fillRect(3,-32,2,2.5);
  if(o.wep!==undefined){const sw=o.swing>0?(1-o.swing/.22)*2.6-1.5:-.55;g.save();g.translate(8,-17);g.rotate(sw+(o.swing>0?Math.atan2(dy,Math.abs(dx))*.6:0));g.fillStyle='#6b4526';g.fillRect(-1.5,-24,3,27);if(o.wep){g.fillStyle=['','#b9bcc0','#d6d9dc','#8f979e','#a5202f','#c7b8a2','#ff9a3a','#7d7370','#fff0c9'][o.wep];g.beginPath();if(o.wep>5){g.moveTo(-3,-10);g.lineTo(0,-36);g.lineTo(4,-10)}else{g.moveTo(1,-25);g.quadraticCurveTo(14,-26,12,-13);g.lineTo(1,-16)}g.fill()}g.restore()}
  g.restore();if(o.swing>0){g.strokeStyle='#fff1c8aa';g.lineWidth=5;const a=Math.atan2(dy,dx);g.beginPath();g.arc(x,y-14,40,a-1,a+1-o.swing*6);g.stroke();g.lineWidth=1}}
 function beast(f,t){const k=KINDS[f.kind],s=k.size,x=f.x,y=f.y,b=Math.sin(t*8+f.id)*1.5;
  if(f.st===1){g.fillStyle='#ff3b1f33';g.strokeStyle='#ff6a3c';g.lineWidth=2;g.beginPath();g.ellipse(x,y,k.reach+8,(k.reach+8)*.7,0,0,7);g.fill();g.stroke();g.lineWidth=1}
  const col=c=>f.flash>0?'#fff3d0':c,is=k.as||f.kind,face=(f.fx||x+1)<x?-1:1;
  if(is==='person'){person(x,y,col(k.c),face,0,t+f.id,{moving:true,wep:k.worth>8?7:4,swing:f.st===2?.1:0});if(k.extra==='page'){g.fillStyle='#e9dcc0';g.fillRect(x-13,y-22,8,10);g.fillStyle='#2e1f0f';g.fillRect(x-11,y-19,5,1);g.fillRect(x-11,y-16,4,1)}}
  else if(is==='big'||is==='rider'){const z=is==='rider'?1.7:2.1;if(is==='rider'){shade(x,y+4,46,16);g.fillStyle=col('#5d6c94');for(const [a,c,r] of [[-34,-16,17],[-14,-24,22],[12,-22,23],[35,-15,16]]){g.beginPath();g.arc(x+a+Math.sin(t*3+a)*2,y+c,r,0,7);g.fill()}if(f.st===1||Math.sin(t*9)>.9){g.strokeStyle='#fff6b0';g.lineWidth=4;g.beginPath();g.moveTo(x+face*16,y-14);g.lineTo(x+face*30,y-2);g.lineTo(x+face*22,y+2);g.lineTo(x+face*40,y+20);g.stroke();g.lineWidth=1}}
   g.save();g.translate(x,y-(is==='rider'?30:0));g.scale(z,z);g.translate(-x,-y);person(x,y,col(k.c),face,0,t,{moving:true,wep:8,swing:f.st===2?.1:f.st===1?.2:0});g.restore();g.fillStyle=f.st?'#ff6a3c':'#ffe15c';g.fillRect(x+face*6-2,y-(is==='rider'?30:0)-32*z,6,4)}
  else if(is==='shade'){const w=Math.sin(t*5+f.id)*3;g.globalAlpha=.86;shade(x,y+2,15,5);g.fillStyle=col(k.c);g.beginPath();g.moveTo(x-12,y+w*.3);g.quadraticCurveTo(x-15,y-38,x,y-46+w);g.quadraticCurveTo(x+15,y-38,x+12,y-w*.3);g.lineTo(x+6,y-7);g.lineTo(x,y+w*.4);g.lineTo(x-6,y-7);g.fill();g.fillStyle=f.st?'#ff9a5c':'#cfd6ff';g.fillRect(x-6,y-33+w,4,5);g.fillRect(x+3,y-33+w,4,5);g.globalAlpha=1}
  else if(f.kind==='red'){person(x,y,col('#b3182c'),(f.fx||x+1)-x,0,t+f.id,{moving:true,wep:4,swing:f.st===2?.1:0})}
  else if(f.kind==='ringer'||f.kind==='claim'){person(x,y,col(f.kind==='ringer'?'#4b5f74':'#5a5340'),(f.fx||x+1)-x,0,t+f.id,{moving:true,wep:f.kind==='ringer'?7:1,swing:f.st===2?.1:0});if(f.kind==='claim'){g.fillStyle='#e9dcc0';g.fillRect(x-13,y-22,8,10);g.fillStyle='#2e1f0f';g.fillRect(x-11,y-19,5,1);g.fillRect(x-11,y-16,4,1)}}
  else if(f.kind==='kiln'){person(x,y,col('#a4561f'),(f.fx||x+1)-x,0,t+f.id,{moving:true,wep:5,swing:f.st===2?.1:0});g.fillStyle='#2b1a12';g.fillRect(x-7,y-21,14,13);g.fillStyle='#ffb04a';g.fillRect(x-3,y-17,6,4)}
  else if(is==='beetle'){const c=col(k.c||'#3a3436'),d=(f.fx||x+1)<x?-1:1;shade(x,y+2,22,8);g.strokeStyle='#1d191a';g.lineWidth=3;g.beginPath();for(const l of [-1,1])for(const q of [4,10,15]){g.moveTo(x+l*q*.7,y-7);g.lineTo(x+l*(q+7),y+Math.sin(t*13+q+f.id)*2)}g.stroke();g.lineWidth=1;g.fillStyle='#1d191a';g.beginPath();g.arc(x+d*17,y-9,7,0,7);g.fill();g.fillStyle=c;g.beginPath();g.ellipse(x,y-12,18,13,0,0,7);g.fill();g.strokeStyle=f.st===1?'#ffe08a':'#ff7a2a';g.lineWidth=2.5;g.beginPath();g.moveTo(x,y-24);g.lineTo(x-d*2,y-1);g.moveTo(x-d*4,y-18);g.lineTo(x-d*12,y-11);g.moveTo(x+d*3,y-15);g.lineTo(x+d*11,y-8);g.stroke();g.lineWidth=1;g.fillStyle='#ffe15c';g.fillRect(x+d*19-1,y-12,3,3)}
  else if(is==='bat'){const u=y-26+b*2,w=Math.sin(t*16+f.id)*13,c=col(k.c||'#4a2c33');shade(x,y+2,14,5);g.fillStyle=c;for(const l of [-1,1]){g.beginPath();g.moveTo(x+l*3,u-4);g.quadraticCurveTo(x+l*16,u-18-w,x+l*32,u-6-w);g.lineTo(x+l*23,u+1-w*.3);g.lineTo(x+l*16,u+6-w*.2);g.lineTo(x+l*9,u+3);g.lineTo(x+l*3,u+6);g.fill()}g.fillStyle=col(k.c||'#6b3b3a');g.beginPath();g.ellipse(x,u,7,10,0,0,7);g.fill();g.beginPath();g.moveTo(x-6,u-7);g.lineTo(x-6,u-18);g.lineTo(x,u-10);g.lineTo(x+6,u-18);g.lineTo(x+6,u-7);g.fill();g.fillStyle='#ffb43c';g.fillRect(x-4,u-7,3,3);g.fillRect(x+2,u-7,3,3)}
  else if(is==='sleeper'||f.kind==='mountain'){const big=f.kind==='mountain',z=big?2.3:1,up=f.st===1?8:0;if(big&&f.st<1){const q=g.createRadialGradient(x,y-50,10,x,y-50,120);q.addColorStop(0,'#ff8a2a44');q.addColorStop(1,'#ff5a1a00');g.fillStyle=q;g.fillRect(x-120,y-170,240,240)}g.save();g.translate(x,y);g.scale(z,z);shade(0,3,27,10);const slab=(a,c,w,h,l,hi)=>{g.fillStyle=col(k.c||l);g.beginPath();g.moveTo(a-w,c);g.lineTo(a-w*.85,c-h*.8);g.lineTo(a-w*.2,c-h);g.lineTo(a+w*.8,c-h*.85);g.lineTo(a+w,c);g.fill();g.fillStyle=k.c?'#ffffff2e':hi;g.beginPath();g.moveTo(a-w*.85,c-h*.8);g.lineTo(a-w*.2,c-h);g.lineTo(a+w*.1,c-h*.5);g.lineTo(a-w*.6,c-h*.35);g.fill()};
   slab(-10,2,8,18,'#4b4e58','#6a6e7a');slab(10,2,8,18,'#444751','#626672');slab(0,-12,20,30,'#565a66','#7b8090');slab(-24,-6-up,8,26,'#4b4e58','#6a6e7a');slab(24,-6-up,8,26,'#444751','#626672');slab(0,-40+b*.5,11,16,'#616573','#868b9b');g.fillStyle=big||f.st?'#ff9a3a':'#c9d6ff';g.fillRect(-6,-50+b*.5,4,big?4:2);g.fillRect(3,-50+b*.5,4,big?4:2);if(big){g.strokeStyle='#ff7a2a';g.lineWidth=2;g.beginPath();g.moveTo(-9,-36);g.lineTo(-2,-28);g.lineTo(-6,-18);g.moveTo(-2,-28);g.lineTo(9,-31);g.stroke();g.lineWidth=1}g.restore()}
  else if(f.kind==='bellwright'){g.save();g.translate(x,y);g.scale(2.1,2.1);g.translate(-x,-y);person(x,y,col('#3c3550'),(f.fx||x+1)-x,0,t,{moving:true});g.restore();const d=(f.fx||x+1)<x?-1:1,sw=f.st===1?-1:f.st===2?.9:Math.sin(t*3)*.15;g.save();g.translate(x+d*24,y-44);g.rotate(d*sw);g.fillStyle='#4a3524';g.fillRect(-3,-4,6,30);g.fillStyle=col('#b98a3c');g.beginPath();g.moveTo(-9,22);g.quadraticCurveTo(-12,46,-24,56);g.lineTo(24,56);g.quadraticCurveTo(12,46,9,22);g.closePath();g.fill();g.fillStyle='#f1d08a';g.fillRect(-7,26,4,22);g.fillStyle='#3a2814';g.beginPath();g.arc(0,58,6,0,7);g.fill();g.restore()}
  else if(is==='crab'){const c=col(k.c||'#a8502f'),cl=f.st===1?9:0;shade(x,y+2,20,8);g.strokeStyle=c;g.lineWidth=3;g.beginPath();for(const l of [-1,1])for(const q of [6,11,16]){g.moveTo(x+l*q*.6,y-8);g.lineTo(x+l*(q+7),y-10+Math.sin(t*14+q+f.id)*2);g.lineTo(x+l*(q+9),y)}g.stroke();g.lineWidth=1;g.fillStyle=c;g.beginPath();g.ellipse(x,y-11,16,10,0,0,7);g.fill();g.fillStyle=k.c?'#e4f6f8':'#d1754d';g.beginPath();g.ellipse(x-3,y-14,9,4,0,0,7);g.fill();g.fillStyle=c;for(const l of [-1,1]){g.beginPath();g.arc(x+l*20,y-20-cl,8,l>0?.6:-2.4,l>0?5.2:2.2);g.fill();g.fillRect(x+l*13-2,y-18-cl/2,5,6)}g.fillStyle='#14100f';g.fillRect(x-6,y-24,3,5);g.fillRect(x+3,y-24,3,5)}
  else if(is==='eel'){shade(x,y+2,26,7);const d=(f.fx||x+1)<x?-1:1;g.lineCap='round';for(const [w,c] of [[13,'#1f3a3a'],[10,col('#3f6f68')],[3,'#8fc0a8']]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();for(let i=0;i<8;i++){const a=x+d*(i*7-27),b2=y-8-Math.sin(t*7+i*.9+f.id)*5-(i>5?(i-5)*4:0);i?g.lineTo(a,b2):g.moveTo(a,b2)}g.stroke()}g.lineCap='butt';g.lineWidth=1;g.fillStyle='#ffe15c';g.beginPath();g.arc(x+d*24,y-18-Math.sin(t*7+6.3+f.id)*5,2.2,0,7);g.fill()}
  else if(f.kind==='clinker'){shade(x,y+3,24,10);g.fillStyle=col('#4c4543');for(const [a,c,r] of [[-15,-9,10],[15,-9,10],[0,-22,19],[0,-44+b,11]]){g.beginPath();g.arc(x+a,y+c,r,0,7);g.fill()}g.strokeStyle='#ff8a2a';g.lineWidth=3;g.beginPath();g.moveTo(x-10,y-30);g.lineTo(x-2,y-21);g.lineTo(x-7,y-11);g.moveTo(x-2,y-21);g.lineTo(x+10,y-25);g.stroke();g.lineWidth=1;g.fillStyle='#ffd05c';g.fillRect(x-6,y-47+b,4,4);g.fillRect(x+3,y-47+b,4,4)}
  else if(is==='wyrm'){shade(x,y+8,62,22);g.lineCap='round';g.lineJoin='round';const seg=i=>[x-62+i*13+Math.sin(t*2+i*.7)*7,y-6-Math.sin(i*.55)*16-(i>7?(i-7)*12:0)];for(const [w,c] of [[40,'#3a1712'],[34,col(k.c||'#8a2c1b')],[13,col(k.c?'#8fa39b':'#d9692b')]]){g.strokeStyle=c;g.lineWidth=w;g.beginPath();for(let i=0;i<10;i++){const [a,d]=seg(i);i?g.lineTo(a,d):g.moveTo(a,d)}g.stroke()}g.lineWidth=1;g.lineCap='butt';const [a,d]=seg(9.6);g.fillStyle=col(k.c||'#8a2c1b');g.beginPath();g.ellipse(a+12,d-8,31,20,.25,0,7);g.fill();g.fillStyle='#2a0f0b';g.beginPath();g.moveTo(a+14,d+2);g.lineTo(a+44,d-2);g.lineTo(a+18,d+(f.st?15:7));g.fill();g.fillStyle='#e9dcc0';for(const o of [-14,2]){g.beginPath();g.moveTo(a+o,d-20);g.lineTo(a+o-14,d-46);g.lineTo(a+o+9,d-24);g.fill()}g.fillStyle='#ffe15c';g.beginPath();g.arc(a+18,d-14,4.5,0,7);g.fill()}
  else{const h=is==='hound',c=col(k.c?k.c:h?'#6c6563':'#7b4a33'),dir=(f.fx||x+1)<x?-1:1;shade(x,y+2,s*1.3,s*.5);g.save();g.translate(x,y);g.scale(dir,1);g.fillStyle=c;g.beginPath();g.ellipse(0,-s*.75+b*.4,s*1.25,s*.65,0,0,7);g.fill();g.beginPath();g.ellipse(s*1.1,-s*1.15,s*.62,s*.5,.3,0,7);g.fill();g.beginPath();g.moveTo(s*.8,-s*1.45);g.lineTo(s*.85,-s*2.05);g.lineTo(s*1.25,-s*1.5);g.fill();g.strokeStyle=c;g.lineWidth=h?4:2.5;g.beginPath();g.moveTo(-s,-s*.8);g.quadraticCurveTo(-s*2,-s*1.1,-s*1.9,-s*(h?1.7:.5)+b);for(const l of [-.8,-.3,.4,.8]){g.moveTo(s*l,-s*.5);g.lineTo(s*l+b*(l>0?1:-1),1)}g.stroke();g.lineWidth=1;g.fillStyle='#ffb43c';g.beginPath();g.arc(s*1.25,-s*1.22,h?2.4:1.8,0,7);g.fill();g.restore()}
  if(f.life<k.life){const w=k.boss?110:36,top=y-(is==='wyrm'?110:is==='rider'?118:is==='big'?102:is==='person'||is==='shade'||is==='bat'?56:is==='hound'&&k.boss?118:f.kind==='bellwright'?112:f.kind==='mountain'?142:f.kind==='clinker'?64:is==='sleeper'?66:['red','ringer','claim','kiln'].includes(f.kind)?56:s*2.5);g.fillStyle='#000a';g.fillRect(x-w/2-1,top-1,w+2,6);g.fillStyle='#e2552f';g.fillRect(x-w/2,top,w*Math.max(0,f.life/k.life),4)}}
 // What stands about in the six data lands where the Ashline has dead trees.
 function post(o,t){const {x,y}=o,h=o.s*46,v=o.v,poly=(c,...p)=>{g.fillStyle=c;g.beginPath();for(let i=0;i<p.length;i+=2)g.lineTo(x+p[i],y+p[i+1]);g.fill()};shade(x+3,y,13,5);
  if(look.tree==='flag'){const w=Math.sin(t*5+x)*4;g.fillStyle='#3b3f4f';g.fillRect(x-2,y-h*1.3,4,h*1.3);poly(v>.5?'#c94f3a':'#e0b64a',2,-h*1.3,26,-h*1.18+w,2,-h*.95);poly('#5a647c',-8,0,-5,-9,5,-9,8,0)}
  else if(look.tree==='glass'){poly('#7fb4bbcc',-9,0,-5,-h,1,-h*.6,0,0);poly('#c6ecefcc',-2,0,4,-h*1.3,10,0);poly('#ffffffaa',1,-4,4,-h*1.2,5,-4);poly('#9fd0d6cc',6,0,13,-h*.55,15,0)}
  else if(look.tree==='door'){const c=['#5a3f5c','#3f5570','#6a5334','#44604f'][v*4|0];g.fillStyle='#211d33';g.fillRect(x-15,y-h-8,30,h+8);g.fillStyle=c;g.fillRect(x-11,y-h-3,22,h+3);g.fillStyle='#0003';g.fillRect(x-7,y-h+3,14,h*.35);g.fillRect(x-7,y-h*.48,14,h*.36);g.fillStyle='#e0bf6a';g.fillRect(x+6,y-h*.5,3,4);if(v>.72){g.fillStyle='#ffd98a';g.fillRect(x-11,y-3,22,3)}}
  else if(look.tree==='banner'){g.fillStyle='#2a1214';g.fillRect(x-2,y-h*1.45,4,h*1.45);g.fillRect(x-12,y-h*1.45,24,3);const w=Math.sin(t*2+x)*1.5;poly('#a81e2e',-10,-h*1.4,10,-h*1.4,10+w,-h*.5,w,-h*.62,-10+w,-h*.5);g.fillStyle='#f0c8a0';g.fillRect(x-5,y-h*1.2,10,2);g.fillRect(x-5,y-h*1.08,10,2);g.fillRect(x-5,y-h*.96,6,2)}
  else if(look.tree==='block'){g.fillStyle='#857b67';g.fillRect(x-14,y-h*.5,28,h*.5);g.fillStyle='#b3a88f';g.fillRect(x-14,y-h*.5,28,5);g.fillStyle='#968b75';g.fillRect(x-10+v*6,y-h*.95,20,h*.45);g.fillStyle='#c7bca2';g.fillRect(x-10+v*6,y-h*.95,20,4)}
  else{g.fillStyle='#5a4026';g.fillRect(x-4,y-h*.5,8,h*.5);const w=Math.sin(t*1.4+x)*1.5;for(const [a,b,r,c] of [[-10,-.62,15,'#35522a'],[11,-.66,14,'#3d5e2f'],[0,-.98,17,'#4c7338'],[-5,-1.08,9,'#67913f']]){g.fillStyle=v>.85&&c==='#67913f'?'#b98a34':c;g.beginPath();g.arc(x+a+w*-b,y+h*b,r*o.s,0,7);g.fill()}}}
 function thing(o,t){const {x,y}=o;
  if(o.k===is.ROCK){const s=o.s*19;shade(x+4,y,s*1.1,s*.4);g.fillStyle=look?look.rock[0]:'#2f2829';g.beginPath();g.moveTo(x-s,y);g.lineTo(x-s*.75,y-s*.9);g.lineTo(x-s*.1,y-s*1.5);g.lineTo(x+s*.8,y-s*.8);g.lineTo(x+s,y);g.fill();g.fillStyle=look?look.rock[1]:'#6a5d59';g.beginPath();g.moveTo(x-s*.75,y-s*.9);g.lineTo(x-s*.1,y-s*1.5);g.lineTo(x+s*.15,y-s*.6);g.lineTo(x-s*.45,y-s*.1);g.fill()}
  else if(o.k==='gate'){const to=other(),open=me&&me.job>=to.first;shade(x,y+2,44,9);g.fillStyle='#5b4a37';g.fillRect(x-36,y-74,11,76);g.fillRect(x+25,y-74,11,76);g.fillRect(x-44,y-82,88,13);g.fillStyle='#fff2';g.fillRect(x-44,y-82,88,3);g.fillStyle=open?'#ffc65c':'#4a3c30';g.fillRect(x-31,y-64,5,8);g.fillRect(x+26,y-64,5,8);if(!open){g.fillStyle='#3f3226';g.fillRect(x-26,y-40,52,7);g.fillRect(x-26,y-22,52,7)}tag(x,y-90,to.name,open?'#ffdc98':'#b7a68a')}
  else if(o.k==='bell'){shade(x,y,26,8);g.fillStyle='#4a3a2a';g.fillRect(x-24,y-62,6,62);g.fillRect(x+18,y-62,6,62);g.fillRect(x-28,y-66,56,7);g.fillStyle='#8f6c33';g.beginPath();g.moveTo(x-6,y-59);g.quadraticCurveTo(x-9,y-34,x-17,y-25);g.lineTo(x+17,y-25);g.quadraticCurveTo(x+9,y-34,x+6,y-59);g.fill();g.fillStyle='#b9ab90';g.beginPath();g.ellipse(x,y-24,14,6,0,0,7);g.fill()}
  else if(o.k==='forge'){const q=g.createRadialGradient(x,y-40,10,x,y-20,170);q.addColorStop(0,'#ff8a2a66');q.addColorStop(1,'#ff5a1a00');g.fillStyle=q;g.fillRect(x-170,y-190,340,340);g.fillStyle='#35343b';g.beginPath();g.moveTo(x-112,y);g.lineTo(x-96,y-104);g.lineTo(x-40,y-128);g.lineTo(x+40,y-128);g.lineTo(x+96,y-104);g.lineTo(x+112,y);g.fill();g.fillStyle='#4b4a53';g.fillRect(x-104,y-110,208,9);g.fillRect(x-112,y-8,224,8);for(const [w,c] of [[58,'#1b1113'],[50,'#b8340f'],[36,'#ff8a22'],[20,'#ffe08a']]){const k=w+Math.sin(t*6+w)*2;g.fillStyle=c;g.beginPath();g.moveTo(x-k,y);g.lineTo(x-k,y-k*.7);g.quadraticCurveTo(x,y-k*1.75,x+k,y-k*.7);g.lineTo(x+k,y);g.fill()}}
  else if(o.k===is.TREE&&look)post(o,t);
  else if(o.k===is.TREE&&iron){const h=o.s*40;shade(x+2,y,9,4);g.fillStyle='#26272d';g.fillRect(x-2,y-h,4,h);g.fillRect(x-2,y-h,13,3);const q=g.createRadialGradient(x+10,y-h+11,2,x+10,y-h+11,34);q.addColorStop(0,'#ffc65c77');q.addColorStop(1,'#ffb04a00');g.fillStyle=q;g.fillRect(x-24,y-h-23,68,68);g.fillStyle='#3a3b43';g.fillRect(x+5,y-h+3,10,15);g.fillStyle=o.v>.5?'#ffd277':'#ffb04a';g.fillRect(x+7,y-h+6,6,9)}
  else if(o.k===is.TREE&&sea){const h=o.s*34;shade(x+3,y,11,4);g.fillStyle='#5a4c3c';g.fillRect(x-4,y-h,8,h);g.fillStyle='#786651';g.fillRect(x-4,y-h,3,h);g.fillStyle='#3d5b46';g.beginPath();g.ellipse(x+3,y-h*.35,8,5,.5,0,7);g.fill();if(o.v>.6){g.strokeStyle='#8a7a60';g.beginPath();g.arc(x,y-h*.75,6,0,7);g.stroke()}}
  else if(o.k===is.TREE){const h=o.s*44,l=o.v>.5?1:-1;shade(x+5,y,15,5);g.strokeStyle='#211a1a';g.lineCap='round';g.lineWidth=6;g.beginPath();g.moveTo(x,y);g.quadraticCurveTo(x+3*l,y-h*.5,x-2*l,y-h);g.stroke();g.lineWidth=3;g.beginPath();g.moveTo(x+l,y-h*.5);g.lineTo(x+17*l,y-h*.85);g.moveTo(x,y-h*.7);g.lineTo(x-15*l,y-h*1.08);g.moveTo(x-2*l,y-h);g.lineTo(x+9*l,y-h*1.25);g.stroke();g.lineCap='butt';g.lineWidth=1}
  else if(o.k===is.HOUSE){shade(x+6,y+2,58,12);g.fillStyle='#a58c6b';g.fillRect(x-46,y-48,92,48);g.fillStyle='#0002';g.fillRect(x-46,y-48,30,48);g.fillStyle=(look?look.roof:sea?['#2f5866','#45606a','#3c5a4d','#55505f']:iron?['#4a4d58','#5a4a44','#484f4a','#54484f']:['#6e3324','#4d4a5c','#55603f','#6a4a2c'])[o.i];g.beginPath();g.moveTo(x-56,y-44);g.lineTo(x-34,y-92);g.lineTo(x+34,y-92);g.lineTo(x+56,y-44);g.fill();g.fillStyle='#fff1';for(let i=0;i<4;i++)g.fillRect(x-52+i*3,y-54-i*11,104-i*6,2);g.fillStyle='#3b2618';g.fillRect(x-9,y-31,18,31);const l=news?.last,mood=l&&l.land===W.key?(l.won?1:-1):0;g.fillStyle=mood<0?'#4a3a30':'#ffc45a';g.fillRect(x-35,y-31,15,14);g.fillRect(x+20,y-31,15,14);if(mood>0)for(let i=0;i<7;i++){const a=x-54+i*18,b=y-42+Math.sin(i/6*3.14)*11+Math.sin(t*2+i)*1.5;g.fillStyle=['#ff8a3c55','#ffd27755','#e2552f55'][i%3];g.beginPath();g.arc(a,b,9,0,7);g.fill();g.fillStyle=['#ff8a3c','#ffd277','#e2552f'][i%3];g.beginPath();g.ellipse(a,b,4,5.5,0,0,7);g.fill()}}
  else if(o.k===is.WELL){shade(x,y,24,9);g.fillStyle='#8d8378';g.beginPath();g.ellipse(x,y-8,21,13,0,0,7);g.fill();g.fillStyle=!W.SPOTS.ring||me?.job>8?'#4f9fae':'#16110f';g.beginPath();g.ellipse(x,y-12,15,8,0,0,7);g.fill();g.fillStyle='#5c3d25';g.fillRect(x-20,y-46,4,38);g.fillRect(x+16,y-46,4,38);g.fillRect(x-24,y-49,48,6)}
  else if(o.k==='fire'){g.fillStyle='#5b504a';for(let i=0;i<8;i++){g.beginPath();g.arc(x+Math.cos(i*.785)*16,y+Math.sin(i*.785)*9,5,0,7);g.fill()}for(const [s,c] of [[13,'#e2501c'],[9,'#ff9c2e'],[5,'#ffe487']]){const w=Math.sin(t*9+s)*3;g.fillStyle=c;g.beginPath();g.moveTo(x-s,y);g.quadraticCurveTo(x-s*.8,y-s*1.4,x+w,y-s*2.8);g.quadraticCurveTo(x+s,y-s*1.2,x+s,y);g.fill()}}}
 // Posts and rocks that stand in the sand stand in the water too.
 const under=(x,y)=>{const k=W.GRID[y*N+x];return k===is.TIDE||(k===is.TREE||k===is.ROCK)&&[1,-1,N,-N].filter(d=>W.GRID[y*N+x+d]===is.TIDE).length>1};
 const seeIn=(p,L,U,w,h)=>p.x>L+10&&p.x<L+w-10&&p.y>U+10&&p.y<U+h-10;
 const tag=(x,y,t,c='#f6e6c4')=>{g.font='700 12.5px Georgia,serif';g.textAlign='center';g.lineWidth=3.5;g.strokeStyle='#14100fdd';g.strokeText(t,x,y);g.fillStyle=c;g.fillText(t,x,y);g.lineWidth=1};
 function bubble(x,y,t){g.font='700 14px Georgia,serif';const w=g.measureText(t).width+18;g.fillStyle='#f0deb6';g.beginPath();g.roundRect(x-w/2,y-24,w,25,9);g.fill();g.fillStyle='#2e1f0f';g.textAlign='center';g.fillText(t,x,y-7)}
 function goal(){const j=target();if(j.land!==W.key)return {x:(SPOTS.gate[0]+.5)*T,y:(SPOTS.gate[1]+.5)*T};if(j.who){const p=W.PEOPLE.find(p=>p.id===j.who);return {x:p.at[0]*T,y:p.at[1]*T}}
  if(j.do==='fell'){let b=null,d=520;for(const f of foes)if(f.kind===j.kind&&!f.gone&&dist(f,me)<d){d=dist(f,me);b=f}if(b)return b}
  if(j.do==='pick'){const l=W.ROCKS.filter((r,i)=>!me.got.includes(i)).sort((a,b)=>dist(a,me)-dist(b,me));if(l[0]&&dist(l[0],me)<400)return l[0]}
  return {x:(SPOTS[j.spot][0]+.5)*T,y:(SPOTS[j.spot][1]+.5)*T}}
 function draw(t){
  const dpr=Math.min(2,devicePixelRatio||1),w=root.clientWidth,h=root.clientHeight;if(cv.width!==(w*dpr|0)||cv.height!==(h*dpr|0)){cv.width=w*dpr|0;cv.height=h*dpr|0}
  const z=Math.max(1.05,Math.min(1.7,Math.min(w,h)/380));const tx=me?me.x:W.FIRE[0]*T+Math.sin(t*.12)*200,ty=me?me.y-14:W.FIRE[1]*T;cam.x+=(tx-cam.x)*.16;cam.y+=(ty-cam.y)*.16;
  const vw=w/z,vh=h/z,cx=Math.max(vw/2,Math.min(SIZE-vw/2,cam.x))+(Math.random()-.5)*shake,cy=Math.max(vh/2,Math.min(SIZE-vh/2,cam.y+(me?vh*.04:0)))+(Math.random()-.5)*shake,L=cx-vw/2,U=cy-vh/2;
  g.setTransform(dpr*z,0,0,dpr*z,-L*dpr*z,-U*dpr*z);g.fillStyle=look?look.out:sea?'#1d3138':iron?'#1a1b20':'#2a2223';g.fillRect(L,U,vw,vh);g.drawImage(ground,Math.max(0,L),Math.max(0,U),Math.min(vw,SIZE),Math.min(vh,SIZE),Math.max(0,L),Math.max(0,U),Math.min(vw,SIZE),Math.min(vh,SIZE));
  const wet=sea?tide(Date.now()):0;if(wet>0){for(let y=Math.max(0,U/T|0);y<Math.min(N,(U+vh)/T+1);y++)for(let x=Math.max(0,L/T|0);x<Math.min(N,(L+vw)/T+1);x++)if(under(x,y)){g.fillStyle='rgba(47,104,118,'+(.56*wet).toFixed(2)+')';g.fillRect(x*T,y*T,T,T);if((x*7+y*13)%5===0){g.fillStyle='rgba(214,236,230,'+(.4*wet).toFixed(2)+')';g.fillRect(x*T+6+Math.sin(t+x+y)*5,y*T+14+Math.sin(t*.8+x)*4,15,2)}}}
  const seeIt=o=>o.x>L-90&&o.x<L+vw+90&&o.y>U-30&&o.y<U+vh+120,list=[];
  tall.forEach(o=>seeIt(o)&&list.push([o.y,()=>thing(o,t)]));
  if(me&&here()&&job().do==='pick')W.ROCKS.forEach((r,i)=>{if(!me.got.includes(i)&&seeIt(r))list.push([r.y,()=>{const s=2+Math.sin(t*4+i)*2;g.fillStyle=look?look.thing[1]+'44':sea?'#9fe0d844':iron?'#b9c8e844':'#ff8a2a44';g.beginPath();g.arc(r.x,r.y-5,15+s,0,7);g.fill();g.fillStyle=look?look.thing[0]:sea?'#2f4a46':iron?'#3f4654':'#7b4431';g.beginPath();g.ellipse(r.x,r.y-5,10,7,.3,0,7);g.fill();g.fillStyle=look?look.thing[2]:sea?'#9ccabd':iron?'#cfd9ee':'#ffb04a';g.beginPath();g.ellipse(r.x-2,r.y-7,5,3,.3,0,7);g.fill()}])});
  W.PEOPLE.forEach(p=>{const x=p.at[0]*T,y=p.at[1]*T;list.push([y,()=>{person(x,y,p.coat,(me?.x??x+1)-x,0,t+x);tag(x,y-54,p.name,'#ffdc98')}])});
  foes.forEach(f=>{if(!f.gone&&seeIt(f))list.push([f.y,()=>beast(f,t)])});
  peers.forEach(p=>{if(!p.s||p.s.away)return;const moving=Math.hypot(p.s.x-p.x,p.s.y-p.y)>3,hh=HEROES[p.s.hero];list.push([p.y,()=>{if(me&&isPair(p)&&dist(p,me)<190)glow(p.x,p.y);person(p.x,p.y,hh.coat,p.s.dx,p.s.dy,t,{moving,wep:num(p.s.wep,0,8)|0,swing:p.swing});tag(p.x,p.y-54,hh.name,'#a9dcff');if(p.talk>0)bubble(p.x,p.y-64,p.said)}])});
  if(me){const hh=HEROES[me.hero];list.push([me.y,()=>{const fr=friends().some(isPair);if(fr)glow(me.x,me.y);g.globalAlpha=me.safe>0&&(t*12|0)%2?.5:1;person(me.x,me.y,hh.coat,me.dx,me.dy,t,{moving:me.moved,wep:me.wep,swing:swing});g.globalAlpha=1;if(call&&t-call[2]<4)bubble(me.x,me.y-52,CALLS[call[1]])}])}
  function glow(x,y){const q=g.createRadialGradient(x,y-14,4,x,y-14,54);q.addColorStop(0,'#ffb34a88');q.addColorStop(1,'#ff7a1a00');g.fillStyle=q;g.fillRect(x-54,y-68,108,108)}
  list.sort((a,b)=>a[0]-b[0]).forEach(x=>x[1]());
  bits.forEach(b=>{g.globalAlpha=Math.max(0,b.a/.6);g.fillStyle=b.c;g.fillRect(b.x-2,b.y-2,4,4)});g.globalAlpha=1;
  texts.forEach(o=>{g.globalAlpha=Math.min(1,o.a*2);tag(o.x,o.y,o.t,o.c)});g.globalAlpha=1;
  g.fillStyle=look?look.ember:sea?'#d7ece6':'#ffab4a';for(const e of embers){const x=L+((e.x*vw+t*e.s)%vw+vw)%vw,y=U+((e.y*vh-t*e.s*1.6)%vh+vh)%vh;g.globalAlpha=.25+.35*Math.sin(t*3+e.x*9)**2;g.fillRect(x,y,2,2)}g.globalAlpha=1;
  // Which way to go.
  if(me){const q=goal(),d=Math.hypot(q.x-me.x,q.y-me.y),a=Math.atan2(q.y-me.y,q.x-me.x);if(d>70){const r=52+Math.sin(t*5)*3;g.save();g.translate(me.x+Math.cos(a)*r,me.y-14+Math.sin(a)*r);g.rotate(a);g.fillStyle='#ffc93f';g.strokeStyle='#3b2410';g.lineWidth=2.5;g.beginPath();g.moveTo(14,0);g.lineTo(-7,-10);g.lineTo(-2,0);g.lineTo(-7,10);g.closePath();g.stroke();g.fill();g.restore()}else{g.fillStyle='#ffc93f';g.strokeStyle='#3b2410';g.lineWidth=2;const j=target(),y=q.y-(j.land!==W.key?108:j.who?74:58)+Math.sin(t*5)*4;g.beginPath();g.moveTo(q.x,y+12);g.lineTo(q.x-9,y);g.lineTo(q.x+9,y);g.closePath();g.stroke();g.fill()}}
  if(me&&party)peers.forEach(p=>{if(!p.s||p.s.away||seeIn(p,L,U,vw,vh))return;const a=Math.atan2(p.y-me.y,p.x-me.x),x=me.x+Math.cos(a)*84,y=me.y-14+Math.sin(a)*84;g.save();g.translate(x,y);g.rotate(a);g.fillStyle='#7cc4ff';g.strokeStyle='#10202e';g.lineWidth=2.5;g.beginPath();g.moveTo(11,0);g.lineTo(-6,-8);g.lineTo(-6,8);g.closePath();g.stroke();g.fill();g.restore();tag(x,y+(Math.sin(a)<0?-14:24),HEROES[p.s.hero].name,'#a9dcff')});
  g.setTransform(dpr,0,0,dpr,0,0);const v=g.createRadialGradient(w/2,h/2,Math.min(w,h)*.38,w/2,h/2,Math.max(w,h)*.72);v.addColorStop(0,'#0000');v.addColorStop(1,look?look.edge:sea?'#06121ab0':'#140806b0');g.fillStyle=v;g.fillRect(0,0,w,h);
  if(me?.hurt>0){g.fillStyle='rgba(190,30,15,'+me.hurt+')';g.fillRect(0,0,w,h)}}
 for(let i=0;i<34;i++)embers.push({x:Math.random(),y:Math.random(),s:8+Math.random()*22});

 /* Time */
 const keys=new Set();let stick=null;
 function step(ms){if(dead)return;const now=ms,dt=Math.min(.05,(ms-last)/1000||0),t=ms/1000;last=ms;frame++;
  if(me){let x=0,y=0;if(!page){if(stick){x=stick.x;y=stick.y}x+=(keys.has('d')||keys.has('arrowright'))-(keys.has('a')||keys.has('arrowleft'));y+=(keys.has('s')||keys.has('arrowdown'))-(keys.has('w')||keys.has('arrowup'))}
   const l=Math.hypot(x,y);me.moved=l>.15;if(l>.15){const m=Math.min(1,l);if(swing<=0){me.dx=x/l;me.dy=y/l}x=x/l*m;y=y/l*m}else x=y=0;
   if(me.roll>0){me.roll-=dt;x=me.dx*2.9;y=me.dy*2.9}const slow=sea&&W.tile(me.x,me.y)===is.TIDE?1-.45*tide(Date.now()):1;W.walk(me,x*pace()*slow*dt,y*pace()*slow*dt,8);
   for(const k of ['cd','rollCd','mendCd','hurt'])if(me[k]>0)me[k]-=dt;me.safe-=dt;around(dt);if(holding)strike()}
  if(swing>0)swing-=dt;shake=shake>.3?shake*.86:0;
  const host=hosting(),crowd=[];if(me&&!page)crowd.push({id:'me',x:me.x,y:me.y});peers.forEach((p,id)=>{if(p.s&&!p.s.away)crowd.push({id,x:p.s.x,y:p.s.y})});
  if(host){const was=foes.map(f=>f.st);if(!hostWas)foes.forEach(f=>{if(f.life<=0&&!f.gone)f.life=.1});W.stepFoes(foes,crowd,dt,now).forEach(d=>{d.n=++seq;d.x=Math.round(d.x);d.y=Math.round(d.y);downs=[...downs,d].slice(-8);fell(d);sendSoon()});foes.forEach((f,i)=>{if(f.st===2&&was[i]===1)bite(f)})}
  else foes.forEach(f=>{if(!f.gone&&f.tx!==undefined){f.fx=f.tx>f.x+1?f.x+9:f.tx<f.x-1?f.x-9:f.fx;f.x+=(f.tx-f.x)*Math.min(1,dt*9);f.y+=(f.ty-f.y)*Math.min(1,dt*9)}});hostWas=host;
  foes.forEach(f=>{if(f.flash>0)f.flash-=dt;if(host&&f.st<1&&me&&dist(f,me)<200)f.fx=me.x});
  peers.forEach((p,id)=>{if(now-p.when>GONE&&!link.keeps){peers.delete(id);return}p.x+=(p.s.x-p.x)*Math.min(1,dt*9);p.y+=(p.s.y-p.y)*Math.min(1,dt*9);if(p.talk>0)p.talk-=dt;if(p.swing>0)p.swing-=dt});
  bits=bits.filter(b=>{b.x+=b.vx*dt;b.y+=b.vy*dt;b.vy+=420*dt;return(b.a-=dt)>0});texts=texts.filter(o=>{o.y-=22*dt;return(o.a-=dt)>0});
  if(link&&me&&now-lastSend>SEND+Math.max(0,(link.others||1)-1)*85){const quiet=!me.moved&&!host&&now-lastSend<1000;if(!quiet){lastSend=now;link.send(state())}}
  if(server&&me&&now>newsAt&&!document.hidden)hearNews();
  if(me&&now>saveAt){saveAt=now+4000;store()}
  if(frame%30===0&&me&&party){const el=q('.xp-pals'),h=[...peers.values()].filter(p=>p.s&&!p.s.away).map(p=>{const k=HEROES[p.s.hero];return '<span><img alt="" src="'+(faces[k.face]||faces[0])+'"><i style="width:'+Math.round(num(p.s.life,0,1,1)*100)+'%"></i><b>'+esc(k.name)+'</b></span>'}).join('');if(el.innerHTML!==h){el.innerHTML=h;el.hidden=!h}}
  if(frame%8===0){const el=q('.xp-say');if(t>sayTill){const n=sayQ.shift();if(n){el.textContent=n[0];el.hidden=false;sayTill=t+n[1]}else el.hidden=true}
   if(me){q('.roll').toggleAttribute('data-wait',me.rollCd>0);q('.mend').toggleAttribute('data-wait',me.mendCd>0);if(me.learn>=need()&&me.level<9&&!page&&!asking.grow)grow()}}
  draw(t)}
 const loop=ms=>{if(dead)return;step(ms);requestAnimationFrame(loop)};requestAnimationFrame(loop);

 /* Pages over the game */
 function show(name,html){page=name;holding=false;stick=null;q('.xp-stick').hidden=true;q('.xp-page>div').innerHTML=html;q('.xp-page').hidden=false;q('.xp-page').scrollTop=0;['.xp-top','.xp-acts','.xp-hint'].forEach(s=>q(s).style.visibility=me?'':'hidden')}
 function closePage(){page='';q('.xp-page').hidden=true;q('.xp-page>div').textContent='';['.xp-top','.xp-acts'].forEach(s=>q(s).style.visibility='');if(me?.walked)q('.xp-hint').hidden=true;else q('.xp-hint').style.visibility=''}
 const back='<button type="button" class="xp-sq" data-a="back">← Back to the land</button>';
 function pick(){const s=load();show('pick',(leave?'<button type="button" class="xp-sq" data-a="leave">← Leave</button>':'')+'<h2>The Ninefold Expanse</h2>'+(party?'<p>You’re in party '+Party.show(party)+'. Pick who you are.</p>':'<p>'+W.name+'. Walk it with whoever else is here.</p>')+(move?'<button type="button" class="xp-go" data-a="party">'+(party?'Your party':'Play with friends')+'</button>':'')+(s?'<div class="xp-who"><button type="button" class="xp-pick" data-a="on"><img alt="" src="'+faces[HEROES[s.hero].face]+'"><span><b>Go on as '+esc(HEROES[s.hero].name)+'</b><small>'+esc(E.nameWords({level:num(s.level,1,9,1)}))+'</small></span></button></div><h3>Or start again as somebody else</h3>':'<h3>Who are you?</h3>')+'<div class="xp-who">'+HEROES.map((h,i)=>'<button type="button" class="xp-pick" data-hero="'+i+'"><img alt="" src="'+(faces[h.face]||faces[0])+'"><span><b>'+esc(h.name)+'</b><small>'+esc(h.cls+', '+h.land)+'</small><small>'+esc(h.about)+'</small></span></button>').join('')+'</div>')}
 function bag(){const list=[...peers.values()].filter(p=>p.s&&!p.s.away);show('bag',back+'<h2>'+esc(HEROES[me.hero].name)+'</h2><p>'+esc(E.nameWords({level:me.level}))+'</p><h3>In your hand</h3><p>'+esc(W.WEAPONS[me.wep])+'</p><h3>On your back</h3><p>'+esc(W.COATS[me.coat])+'</p><h3>In your pockets</h3><p>'+(me.rock?'Things the smiths want '+'●'.repeat(Math.min(12,me.rock))+'. They’ll trade you something better for them.':'Nothing but ash.')+'</p><h3>In the land with you</h3><p>'+(list.length?list.map(p=>esc(HEROES[p.s.hero].name)).join(', '):link?'Nobody else just now.':'You’re playing alone.')+'</p><h3>How to play</h3><p>Walk with your left thumb. Hit, and get out of the red circle before it lands. Roll to slip away. Mend helps everyone near you. The fire in town mends you too.</p><p>'+(server?'Your hero is saved on your account.':'Your hero is saved on this phone. Log in to keep one on your account.')+'</p><button type="button" class="xp-sq" data-a="pick">Change hero or leave</button>')}
 /* A party: the code, who is here, and the way in and out. move(code) opens the game again in that party's land, or in the open one. */
 function partyPage(note=''){const list=[...peers.values()].filter(p=>p.s&&!p.s.away);show('party',(me?back:'<button type="button" class="xp-sq" data-a="pick">← Back</button>')+'<h2>'+(party?'Your party':'Play with friends')+'</h2>'+(note?'<p class="xp-note" role="alert">'+esc(note)+'</p>':'')+(party?
  '<p>Send this link. Whoever opens it lands beside you. Up to nine can play.</p><p class="xp-code">'+Party.show(party)+'</p><div class="xp-two"><button type="button" class="xp-go" data-a="send">Send the link</button><button type="button" class="xp-sq" data-a="unparty">Leave the party</button></div>'+(party[0]==='A'?'<p>Everyone needs to be logged in.</p>':'<p>This is a guest party. Heroes stay on each phone.</p>')+(me?'<h3>Here now</h3><p>'+(list.length?list.map(p=>esc(HEROES[p.s.hero].name)).join(', '):'Just you so far.')+'</p>':'')
  :'<p>A party gets a land of its own. Nobody else can walk in without the link or the code.</p><button type="button" class="xp-go" data-a="mkparty">Make a party</button><form class="xp-join"><label for="xpCode">Or type a friend’s code</label><div class="xp-two"><input id="xpCode" maxlength="12" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="A-BCD-FGH"><button type="submit" class="xp-sq">Join</button></div></form>'))}
 async function sendLink(){const url=Party.link(party,W.key);try{if(navigator.share){await navigator.share({title:'The Ninefold Expanse',text:'Come and play with me in the Ninefold Expanse.',url});return}await navigator.clipboard.writeText(url);partyPage('The link is copied. Paste it to your friend.')}catch(e){if(e?.name!=='AbortError')partyPage('Copy this: '+url)}}
 function goParty(c){if(!move){partyPage('Parties need the live app.');return}store();const hero=me?1:0;close();move(c,hero)}
 const calls=()=>show('call',back+'<h2>Call out</h2><p>Everybody near can hear you.</p><div class="xp-calls">'+CALLS.map((c,i)=>'<button type="button" data-call="'+i+'">'+c+'</button>').join('')+'</div>');

 /* Hands */
 let holding=false,holdId=null;
 root.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.hero){if(load()&&!b.dataset.sure){b.dataset.sure=1;b.querySelector('b').textContent='Sure? '+HEROES[load().hero].name+' will be gone. Tap again.'}else be(+d.hero)}else if(d.grow){const s=+d.grow;closePage();levelUp(s)}else if(d.call){call=[++seq,+d.call,performance.now()/1000];closePage();sendSoon()}
  else if(d.a==='on'){if(me)closePage();else be(load().hero,load())}else if(d.a==='bag')bag();else if(d.a==='party')partyPage();else if(d.a==='news')newsPage();else if(d.a==='hunt'){hunting=hunted()?0:news?.now?.id||0;closePage()}else if(d.a==='send')sendLink();else if(d.a==='mkparty')goParty(Party.make(!!server));else if(d.a==='unparty')goParty('');else if(d.a==='call')calls();else if(d.a==='back')closePage();else if(d.a==='pick'){store();pick()}else if(d.a==='leave'){close();leave()}
  else if(e.detail===0){if(b.matches('.hit'))strike();else if(b.matches('.roll'))roll();else if(b.matches('.mend'))mendAll()}});
 root.addEventListener('submit',e=>{e.preventDefault();const c=Party.clean(q('#xpCode')?.value);if(!c){partyPage('That code doesn’t look right. It has seven letters.');return}goParty(c)});
 q('.xp-acts').addEventListener('pointerdown',e=>{const b=e.target.closest('button');if(!b)return;e.preventDefault();if(b.matches('.hit')){holding=true;holdId=e.pointerId;strike()}else if(b.matches('.roll'))roll();else mendAll()});
 const up=e=>{if(stick?.id===e.pointerId){stick=null;q('.xp-stick').hidden=true}if(e.pointerId===holdId){holding=false;holdId=null}};
 cv.addEventListener('pointerdown',e=>{if(!me||page||stick)return;cv.setPointerCapture(e.pointerId);stick={id:e.pointerId,ox:e.clientX,oy:e.clientY,x:0,y:0};const s=q('.xp-stick');s.hidden=false;s.style.left=e.clientX+'px';s.style.top=e.clientY+'px';s.firstChild.style.transform='';me.walked=true;q('.xp-hint').hidden=true});
 cv.addEventListener('pointermove',e=>{if(stick?.id!==e.pointerId)return;let x=(e.clientX-stick.ox)/46,y=(e.clientY-stick.oy)/46,l=Math.hypot(x,y);if(l>1){x/=l;y/=l}stick.x=x;stick.y=y;q('.xp-stick i').style.transform='translate('+x*34+'px,'+y*34+'px)'});
 root.addEventListener('pointerup',up);root.addEventListener('pointercancel',up);
 const down=e=>{const k=e.key.toLowerCase();if(!me||page){if(k==='escape'&&me&&page!=='grow'&&page!=='full')closePage();return}if(k===' '||k==='j'){holding=true;strike();e.preventDefault()}else if(k==='shift'||k==='k')roll();else if(k==='e'||k==='l')mendAll();else if(/^(arrow|[wasd]$)/.test(k)){keys.add(k);e.preventDefault()}},rise=e=>{const k=e.key.toLowerCase();keys.delete(k);if(k===' '||k==='j')holding=false};
 const hide=()=>{keys.clear();holding=false;stick=null;if(me){store();if(link)link.send(state(document.hidden))}};
 addEventListener('keydown',down);addEventListener('keyup',rise);document.addEventListener('visibilitychange',hide);addEventListener('pagehide',hide);
 function close(){if(dead)return;dead=true;if(me)store();link?.close?.();removeEventListener('keydown',down);removeEventListener('keyup',rise);document.removeEventListener('visibilitychange',hide);removeEventListener('pagehide',hide);root.remove();on=null}
 if(server){show('wait','<h2>The Ninefold Expanse</h2><p>Finding your hero…</p>');server('expanse_do',{p_what:'load',p_arg:0}).then(h=>{if(dead)return;kept=h;enter&&h?be(h.hero,h):pick()},e=>{if(dead)return;console.warn(e.message);show('wait',(leave?'<button type="button" class="xp-sq" data-a="leave">← Leave</button>':'')+'<h2>The server didn’t answer</h2><p>Check your signal, then leave and come back in.</p>')})}else if(enter&&load())be(load().hero,load());else pick();
 return on={close,peek:()=>({me,news,goal:me&&goal(),foes,peers,hosting:hosting(),page,job:me&&job()}),step}}
globalThis.Expanse={open,Party,LANDS,supabaseLink,supabaseServer,HEROES,__on:()=>on};
})();
