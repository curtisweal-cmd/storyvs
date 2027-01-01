/* The Ninefold Expanse: the doors, the heroes, the play screen and the saved games. dungeon-engine.js has the rules and
   dungeon-tale.js the opening adventure, which needs no login. After it the Game Master (an AI, on the server) takes over. */
(()=>{
const E=DungeonEngine,TALE=DungeonTale,$=id=>document.getElementById(id);
// Every hand-written adventure. A saved game names its own; games saved before there were two are the Salted Hart's.
const TALES=[DungeonTale,globalThis.NinefoldTale].filter(Boolean),NINE=globalThis.NinefoldTale;
const taleOf=g=>TALES.find(t=>t.id===g?.tale)||TALE;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const read=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){toast('Could not save on this device.');return false}};
const toast=m=>window.showToast?.(m);
// me and sb are top-level names in index.html, so they are not window properties.
const uid=()=>typeof me!=='undefined'&&me?me.id:null,client=()=>typeof sb!=='undefined'?sb:null;
const face=n=>'./assets/ui/night/p'+([0,1,2,3,4].includes(n)?n:0)+'.webp';
const KEEP=8; // Opening adventures kept on one device.
const d9=()=>1+Math.floor(Math.random()*9),roll=()=>[d9(),d9(),d9()];
const blank=()=>({name:'',land:'',cls:'',face:0,about:''});let make=blank(); // The hero being made.
let view='doors',rules=read('sv_dungeon_rules','full')==='story'?'story':'full',game=null,busy=false,sure=null,hero=null,mine=[],mineFor=null,mineState='',ask=0,unsent='',trouble=null,paying=''; // unsent: typed words the Game Master has not answered yet. trouble: why the last scene did not come. paying: said when credits pay for a Plus member.

/* ---------- Saved games. The opening adventure is kept on this device; the Game Master's games are on the account. ---------- */
const key=()=>'sv_dungeon'+(uid()?'_'+uid():'');
const good=g=>g&&typeof g==='object'&&g.id&&g.state&&taleOf(g).nodes[g.node]&&Array.isArray(g.log)&&g.log.length;
const here=()=>{const l=read(key(),[]);return (Array.isArray(l)?l:[]).filter(good).map(g=>({...g,state:E.clean(g.state)}))};
function keep(){if(!game||game.cloud||game.owner!==uid())return;game.when=Date.now();write(key(),[game,...here().filter(g=>g.id!==game.id)].slice(0,KEEP))}
const fromCloud=g=>({cloud:true,id:g.id,title:g.title,turn:g.turn,state:E.clean(g.state),scene:g.scene||{text:'',choices:[]},when:Date.parse(g.updated_at)||Date.now(),owner:uid()});
async function loadMine(){
 const u=uid(),c=client();if(!u||!c){mine=[];mineFor=null;mineState='';return}
 if(mineFor!==u){mine=[];mineState='loading';mineFor=u}
 const {data,error}=await c.from('dungeon_games').select('id,title,turn,state,scene,updated_at').order('updated_at',{ascending:false}).limit(20);
 if(uid()!==u)return;
 if(error){console.warn('Dungeon games:',error.message);mineState='error'}else{mine=data.map(fromCloud);mineState='ready'}
 if(view==='doors')draw();
}
async function past(id){
 const {data}=await client().from('dungeon_turns').select('n,did,text').eq('game_id',id).order('n',{ascending:false}).limit(30);
 return (data||[]).reverse().map(t=>({did:t.did||'',text:t.text}))}

/* ---------- The opening adventure ---------- */
const byGrade=(o,g)=>o===undefined?undefined:typeof o==='string'?o:g==='great'?o.great??o.good:g==='good'?o.good:g==='cost'?o.cost??o.good:o.bad??o.cost??o.good;
const pick=a=>Array.isArray(a)&&a.length?a[Math.floor(Math.random()*a.length)]:'';
const named=(t,g)=>String(t||'').replaceAll('{name}',()=>g.state.hero.name);
function enter(g,node,did,lead){
 const n=taleOf(g).nodes[node];g.node=node;const r=E.apply(g.state,n.fx);g.state=r.state;
 g.log.push({did,text:named([lead,n.text].filter(Boolean).join('\n\n'),g)});return r.events}
function begin(h,tale=TALE){
 game={id:'t'+Date.now(),owner:uid(),tale:tale.id,title:tale.title,state:E.newGame(h,rules),node:tale.start,log:[]};
 enter(game,tale.start,'','');keep();show('play')}
function taleTurn(c){
 const n=taleOf(game).nodes[game.node],foe=game.state.foes[0]?.name||'',r=E.act(game.state,c,roll()),ev=r.events;
 const inFight=c.act==='strike'&&foe;
 // In a fight the round's own line comes first, and the choice's line only when the last foe is down.
 const line=[inFight?pick(n.round?.[r.grade]).replaceAll('{foe}',()=>foe):'',!inFight||ev.includes('cleared')?byGrade(c.say,r.grade):''].filter(Boolean).join(' ');
 game.state=r.state;
 if(ev.includes('fell'))enter(game,n.fell||byGrade(c.to,'bad'),c.t,line);
 else if(inFight&&r.state.foes.length||c.act==='flee'&&!ev.includes('away')&&r.state.foes.length)game.log.push({did:c.t,text:named(line||'It isn’t over.',game)});
 else enter(game,byGrade(c.to,r.grade),c.t,line);
 game.log=game.log.slice(-60);keep();return ev}

/* ---------- The Game Master ---------- */
async function dm(body){
 const c=client();if(!c)throw new Error('The Game Master isn’t here right now.');
 const {data,error}=await c.functions.invoke('dungeon-master',{body});
 if(!error)return data;
 let b={};try{b=await error.context.json()}catch(e){}
 const status=error.context?.status;
 throw Object.assign(new Error(b.error||(status===404?'The Game Master isn’t awake yet.':'The Game Master didn’t answer. Try again in a minute.')),{game:b.game,status})}
const payingWords=d=>d.plusMember&&d.plusRemaining===0&&Number.isInteger(d.credits)?'This month’s Plus AI uses are used up, so each scene now uses one of your own credits. '+(d.credits?'You have '+d.credits+' left.':'That was your last one.'):'';
/** Runs one request. The screen it started from may be gone when the answer comes, so the answer is only shown if it is still wanted. */
async function askDm(body,did,log){
 const mineAsk=++ask,who=uid();busy=true;trouble=null;draw();
 try{
  const d=await dm(body);window.loadWallet?.(true);
  if(who!==uid())return;
  const g=fromCloud(d.game);g.log=[...log,...(body.action==='grow'?[]:[{did,text:g.scene.text}])];
  mine=[g,...mine.filter(x=>x.id!==g.id)];
  if(mineAsk!==ask)return;
  if(body.action!=='grow')paying=payingWords(d);
  game=g;busy=false;unsent='';show('play',body.action!=='grow');said(d.events||[]);
 }catch(e){
  if(mineAsk!==ask||who!==uid())return;
  busy=false;
  if(e.game){const l=await past(e.game.id);if(mineAsk!==ask)return;game={...fromCloud(e.game),log:l.length?l:log};toast('That turn was already played.')}else trouble={text:e.message,credits:e.status===402};
  draw();$('dungeon').querySelector('.dg-trouble')?.scrollIntoView({block:'center'});
 }}
const recent=()=>game.log.slice(-6);
function freshTale(h){
 if(!uid()){needLogin();return}
 game={cloud:true,id:'',title:'A new tale',state:E.newGame(h,rules),scene:{text:'',choices:[]},log:[],owner:uid()};view='play';
 askDm({action:'start',state:game.state},'',[]).then(()=>{if(game&&!game.id&&!busy){const t=trouble;show('doors');trouble=t;draw()}})}
function carryOn(){
 if(!uid()){needLogin();return}
 const last=game.log.at(-1);
 askDm({action:'start',title:game.title,state:game.state,scene:{text:last.text,choices:[]},past:recent()},'',recent())}
function needLogin(){toast('Log in first, so the Game Master can save your game.');window.go?.('settings')}
async function open(id){
 const g=here().find(x=>x.id===id)||mine.find(x=>x.id===id);if(!g)return;
 if(!g.cloud){game=g;show('play');return}
 const mineAsk=++ask,l=await past(id);if(mineAsk!==ask)return;
 game={...g,log:l.length?l:[{did:'',text:g.scene.text}]};show('play')}
async function forget(id){
 if(sure!==id){sure=id;draw();$('dungeon').querySelector('[data-forget="'+CSS.escape(id)+'"]')?.focus();return}
 sure=null;const g=mine.find(x=>x.id===id);
 if(g){const {error}=await client().from('dungeon_games').delete().eq('id',id);if(error){toast('Could not remove that game.');draw();return}mine=mine.filter(x=>x.id!==id)}
 else write(key(),here().filter(x=>x.id!==id));
 draw()}

/* ---------- Playing ---------- */
const lastNode=()=>!game.cloud&&taleOf(game).nodes[game.node]?.last;
const options=()=>E.growing(game.state)?E.growth(game.state):game.state.over?[]:game.cloud?game.scene.choices:taleOf(game).nodes[game.node].choices||[];
function choose(i){
 const c=options()[i];if(!c||busy)return;
 hush();
 if(c.act==='grow'){
  if(game.cloud){askDm({action:'grow',game:game.id,turn:game.turn,pick:i},'',game.log);return}
  game.state=E.act(game.state,c,[9,9,9]).state;keep();said(['grew']);draw();return}
 if(game.cloud){askDm({action:'act',game:game.id,turn:game.turn,choice:i},c.t,game.log);return}
 const ev=taleTurn(c);show('play',true);said(ev)}
function say(e){e.preventDefault();const t=$('dgSay').value.trim();if(!t||busy)return;hush();unsent=t;askDm({action:'act',game:game.id,turn:game.turn,say:t},t,game.log)}
function said(ev){if(ev.includes('grew'))toast('Something in you has changed.');else if(ev.includes('gained'))toast('You’re carrying something new.')}
// Read aloud with the phone's own voice.
const voice=window.speechSynthesis;let reading=false;
function hush(){if(reading){reading=false;voice.cancel();const b=$('dgListen');if(b)b.textContent='Listen'}}
function listen(){
 if(reading){hush();return}
 const all=game.log.at(-1).text.split('\n\n').concat(options().map((c,i)=>(i+1)+'. '+c.t));reading=true;$('dgListen').textContent='Stop';voice.cancel();
 all.forEach((t,i)=>{const u=new SpeechSynthesisUtterance(t);if(i===all.length-1)u.onend=()=>hush();voice.speak(u)})}

/* ---------- Drawing ---------- */
const paras=t=>String(t).split(/\n{2,}/).map(p=>'<p>'+esc(p).replace(/\n/g,'<br>')+'</p>').join('');
const portrait=(n,c='')=>'<span class="nt-por '+c+'"><img class="nt-face" src="'+face(n)+'" alt=""><img class="nt-ring" src="./assets/ui/night/ring.webp" alt=""></span>';
const kindOf=h=>[h.kind,h.cls].filter(Boolean).join(' · ');
const head=(title,tag,back)=>'<div class="nt-hero"><button type="button" class="nt-back" data-do="'+back[0]+'">← '+back[1]+'</button><h2 tabindex="-1">'+title+'</h2><p class="nt-tag">'+tag+'</p></div>';
const troubleBox=()=>trouble&&!busy?'<div class="dg-trouble" role="alert"><p>'+esc(trouble.text)+'</p>'+(trouble.credits?'<button type="button" class="nt-pale" data-do="credits">See my credits</button>':'')+'</div>':'';
const card=inner=>'<div class="nt-card"><div class="nt-in">'+inner+'</div></div>';
function doors(){
 const all=[...here(),...mine].sort((a,b)=>b.when-a.when);
 const saved=all.map(g=>'<div class="dg-save"><button type="button" class="dg-open" data-open="'+esc(g.id)+'">'+portrait(g.state.hero.face)+'<span><b>'+esc(g.state.hero.name)+'</b><small>'+esc(g.title)+(g.state.place?' · '+esc(g.state.place):'')+'</small><small>'+(g.state.over?'The tale is told':E.healthWords(g.state))+' · '+(g.cloud?'on your account':'on this device')+'</small></span></button><button type="button" class="nt-rm" data-forget="'+esc(g.id)+'" aria-label="'+(sure===g.id?'Tap again to remove ':'Remove ')+esc(g.state.hero.name)+'’s game">'+(sure===g.id?'Sure?':'Remove')+'</button></div>').join('');
 return head('The Ninefold Expanse','Nine lands. One of them is yours.',['home','Home'])+card(troubleBox()+
  (saved?'<h3 class="dg-h">Carry on</h3>'+saved+'<div class="nt-rule"></div>':'')+(mineState==='error'?'<p class="nt-help">The games on your account couldn’t be opened just now.</p>':'')+
  '<h3 class="dg-h">'+(saved?'Or start again':'Come in')+'</h3>'+
  '<button type="button" class="dg-door" data-do="quick"><b>Quick play</b><span>Pick someone ready-made. You’re in the tavern in a moment.</span></button>'+
  '<button type="button" class="dg-door" data-do="own"><b>Play your own</b><span>Pick a land, a class and a name.</span></button>'+
  (globalThis.Expanse?'<button type="button" class="dg-door" data-do="expanse"><b>Walk the nine lands</b><span>The shared world. Fight, find things and take on the big ones with whoever else is there. No login.</span></button>':'')+
  (NINE?'<button type="button" class="dg-door" data-do="ninefold"><b>'+esc(NINE.title)+'</b><span>Two heroes, one phone. Take turns choosing. Free, no login.</span></button>':'')+
  '<fieldset class="dg-dial"><legend>How should it go?</legend>'+[['full','Luck counts','Things can go wrong. So can you.'],['story','Pure story','Your choices decide it, never chance.']].map(r=>'<label><input type="radio" name="dgRules" value="'+r[0]+'"'+(rules===r[0]?' checked':'')+'><span><b>'+r[1]+'</b><small>'+r[2]+'</small></span></label>').join('')+'</fieldset>')}
function people(list,tag){
 return head('Who are you?',tag,['doors','Back'])+card(list.map((h,i)=>'<button type="button" class="dg-who" data-hero="'+i+'">'+portrait(h.face)+'<span><b>'+esc(h.name)+'</b><small>'+esc(kindOf(h))+'</small>'+(h.line?'<em>'+esc(h.line)+'</em>':'')+'</span></button>').join(''))}
// The characters from Character Forge. They are kept under the same names as in handover.js.
const forged=()=>{const l=read(uid()?'sv_party_'+uid():'sv_party',[]);return Array.isArray(l)?l.filter(c=>c&&c.name).map(c=>E.heroFromForge(c)):[]};
const heroes=()=>E.HEROES.map(h=>({...h,line:h.about}));
const pickOne=(name,title,list,key,sub)=>'<fieldset class="dg-dial dg-nine"><legend>'+title+'</legend>'+list.map(x=>'<label><input type="radio" name="'+name+'" value="'+esc(x[key])+'"'+(make[key]===x[key]?' checked':'')+'><span><b>'+esc(x[key])+'</b><small>'+esc(sub(x))+'</small></span></label>').join('')+'</fieldset>';
/** A land, a class and a name. Somebody from Character Forge fills in the name, the face and the story behind them. */
function making(){
 const l=forged();
 return head('Who are you?','A land, a class and a name.',['doors','Back'])+card(
  (l.length?'<h3 class="dg-h">Bring someone from your party</h3><div class="dg-bring">'+l.map((h,i)=>'<button type="button" class="nt-pale" data-bring="'+i+'">'+esc(h.name)+'</button>').join('')+'</div>'+(make.about?'<p class="nt-help">What you wrote about '+esc(make.name||'them')+' comes along. Their class decides what they’re good at here.</p>':''):'')+
  '<form id="dgMake" class="dg-say"><label for="dgName">Your name</label><input id="dgName" maxlength="60" autocomplete="off" value="'+esc(make.name)+'">'+
  '<fieldset class="dg-faces"><legend>Your face</legend>'+[0,1,2,3,4].map(n=>'<label><input type="radio" name="dgFace" value="'+n+'" aria-label="Face '+(n+1)+'"'+(make.face===n?' checked':'')+'>'+portrait(n)+'</label>').join('')+'</fieldset>'+
  pickOne('dgLand','Where are you from?',E.LANDS,'land',x=>x.kind+'. '+x.about)+pickOne('dgClass','What do you do?',E.CLASSES,'cls',x=>x.about)+
  '<button type="submit" class="nt-gold dg-wide">This is me</button></form>')}
function bring(i){const h=forged()[i];if(!h)return;make={...make,name:h.name,face:[0,1,2,3,4].includes(h.face)?h.face:0,about:h.about};draw();$('dgName').focus({preventScroll:true})}
function made(){
 make.name=$('dgName').value.trim();
 const miss=!make.name?['Give yourself a name.','#dgName']:!make.land?['Pick a land.','[name=dgLand]']:!make.cls?['Pick a class.','[name=dgClass]']:null;
 if(miss){toast(miss[0]);const f=$('dungeon').querySelector(miss[1]);f.focus({preventScroll:true});(f.closest('fieldset')||f).scrollIntoView({block:'center'});return}
 hero={...E.makeHero(make),own:true};show('where')}
function where(){
 return head(esc(hero.name),'Where does it start?',[hero.own?'own':'quick','Back'])+card(
  '<button type="button" class="dg-door" data-do="tale"><b>'+esc(TALE.title)+'</b><span>A tavern, a losing fire, and a woman watching the door. Free, no login.</span></button>'+
  '<button type="button" class="dg-door" data-do="fresh"><b>Somewhere new</b><span>The Game Master makes up a tale just for you. '+(uid()?'':'Log in first. ')+'Each scene uses one AI credit.</span></button>')}
function play(){
 const s=game.state,h=s.hero,n=game.log.length,now=game.log[n-1],grow=E.growing(s),opts=options(),end=s.over||(lastNode()&&!grow);
 const status='<div class="dg-me">'+portrait(h.face)+'<span><b>'+esc(h.name)+'</b><small>'+(s.over==='lost'?'Gone, and remembered':E.healthWords(s))+' · '+E.nameWords(s)+'</small>'+(s.place?'<small>'+esc(s.place)+'</small>':'')+'</span>'+(voice&&now?'<button type="button" class="nt-pale" id="dgListen" data-do="listen">Listen</button>':'')+'</div>';
 const things=[['Trying to',s.quest],['Carrying',s.items.join(', ')],['With you',s.friends.join(', ')]].filter(x=>x[1]).map(x=>'<p><b>'+x[0]+':</b> '+esc(x[1])+'</p>').join('');
 const before=n>1?'<details class="dg-before"><summary>What came before</summary>'+game.log.slice(0,-1).map(l=>(l.did?'<p class="dg-did">'+esc(l.did)+'</p>':'')+paras(l.text)).join('')+'</details>':'';
 const foes=s.foes.length&&!s.over?'<p class="dg-foes">'+s.foes.map(f=>'<span><b>'+esc(f.name)+'</b> '+E.foeWords(f)+'</span>').join('')+'</p>':'';
 let below='';
 if(busy)below='<p class="dg-wait" role="status">The Game Master is thinking…</p>';
 else if(end)below='<div class="dg-end">'+(s.over?'<p class="nt-help">'+(s.over==='won'?'And that is the end of it. A good one.':'That is the end of this one.')+'</p>':'<p class="nt-help">The story can go on from here. The Game Master remembers all of it. Each scene uses one AI credit.</p><button type="button" class="nt-gold" data-do="carry">Go on with the Game Master</button>')+'<button type="button" class="nt-pale" data-do="doors">Back to the doors</button></div>';
 else below='<h3 class="dg-h">'+(grow?'Something in you has changed. What is it?':'What do you do?')+'</h3><ol class="dg-opts">'+opts.map((c,i)=>'<li><button type="button" data-pick="'+i+'"><i aria-hidden="true">'+(i+1)+'</i><span>'+esc(c.t)+'</span></button></li>').join('')+'</ol>'+
  (game.cloud&&!grow?'<form class="dg-say" id="dgForm"><label for="dgSay">Or do something else</label><div><input id="dgSay" maxlength="300" autocomplete="off" placeholder="Say it in your own words"><button type="submit" class="nt-gold">Do it</button></div></form>':'');
 return head(esc(game.title||'Your tale'),s.quest?esc(s.quest):'',['doors','Leave the table'])+card(status+before+'<div class="dg-scene" id="dgScene" tabindex="-1">'+(now?(now.did?'<p class="dg-did">'+esc(now.did)+'</p>':'')+paras(now.text):'')+'</div>'+foes+troubleBox()+below+(paying&&!busy?'<p class="nt-help">'+esc(paying)+'</p>':'')+(things?'<details class="dg-things"><summary>What you have</summary>'+things+'</details>':''))}
function draw(){
 const p=$('dungeon');if(!p)return;const typed=$('dgSay')?.value;
 if(view==='play'&&!game||view==='where'&&!hero)view='doors';
 $('dgBody').innerHTML=view==='play'?play():view==='where'?where():view==='quick'?people(heroes(),'Nine at the bar. One of them is you.'):
  view==='own'?making():doors();
 p.dataset.dg=view;if($('dgSay'))$('dgSay').value=typed||unsent}
function show(v,scene){
 if(v!=='play'){hush();ask++;busy=false;unsent='';paying=''}
 trouble=null;
 if(scene&&$('dgSay'))$('dgSay').value='';
 view=v;sure=null;draw();
 if(!$('dungeon').classList.contains('active'))return;
 if(scene){const s=$('dgScene');s.focus({preventScroll:true});s.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'auto':'smooth'})}
 else{scrollTo(0,0);$('dgBody').querySelector('h2')?.focus({preventScroll:true})}
 if(v==='doors')loadMine()}
/* The shared world. A party's code is kept on this device until the player leaves the party. */
const party=()=>globalThis.Expanse?.Party.clean(read('sv_expanse_party',''))||'';
function walk(code='',enter=0,land=read('sv_expanse_land','ashline')){
 if(!Object.hasOwn(Expanse.LANDS,land)||land==='all')land='ashline';write('sv_expanse_land',land);
 if(code[0]==='A'&&!uid()){toast('Log in first. Then open the game again and you’ll be in the party.');window.go?.('settings');return}
 const c=client(),inside=!!uid()&&!!c&&code[0]!=='E'; // A guest party is played with the hero on the phone, logged in or not.
 Expanse.open({land,party:code,enter,link:c?Expanse.supabaseLink(c,land+(inside?'-in':'')+(code?'-party':''),code):null,server:inside?Expanse.supabaseServer(c):null,key:'sv_expanse'+(uid()?'_'+uid():''),leave:()=>show('doors'),
  move:(next,again,to)=>{write('sv_expanse_party',next);walk(next,again,to)}})}
/** Somebody opened a friend's link: storyvs.ca/?party=CODE, with &land= when the friend is further on. Who is logged in is known only once Supabase has looked. */
async function invited(){
 const raw=new URLSearchParams(location.search).get('party'),land=new URLSearchParams(location.search).get('land')||'ashline';if(raw===null||!globalThis.Expanse)return;
 const u=new URL(location.href);u.searchParams.delete('party');u.searchParams.delete('land');history.replaceState(history.state,'',u);
 const code=Expanse.Party.clean(raw);if(!code){toast('That invitation doesn’t work. Ask for a new one.');return}
 write('sv_expanse_party',code);try{await client()?.auth.getSession()}catch(e){}
 setTimeout(()=>{window.go?.('dungeon');walk(code,0,land)},400)}
const DO={home:()=>window.go?.('home'),expanse:()=>walk(party()),doors:()=>show('doors'),quick:()=>show('quick'),own:()=>show('own'),tale:()=>begin(hero),ninefold:()=>NINE&&begin({...NINE.hero,stats:[...NINE.hero.stats]},NINE),fresh:()=>freshTale(hero),carry:carryOn,listen,credits:()=>window.go?.('settings')};
function click(e){
 const b=e.target.closest('button');if(!b)return;const d=b.dataset;
 if(d.do)DO[d.do]?.();else if(d.open)open(d.open);else if(d.forget)forget(d.forget);else if(d.pick)choose(+d.pick);
 else if(d.bring)bring(+d.bring);else if(d.hero){hero=heroes()[+d.hero];show('where')}}

function init(){
 const main=document.querySelector('main');if(!main||$('dungeon'))return;
 main.insertAdjacentHTML('beforeend','<section id="dungeon" class="page hv-page night"><div class="nt-pil l"></div><div class="nt-pil r"></div><div id="dgBody"></div></section>');
 const p=$('dungeon');p.addEventListener('click',click);p.addEventListener('submit',e=>{if(e.target.id==='dgMake'){e.preventDefault();made()}else say(e)});
 p.addEventListener('input',e=>{if(e.target.id==='dgName')make.name=e.target.value});
 p.addEventListener('change',e=>{if(e.target.name==='dgRules'){rules=e.target.value==='story'?'story':'full';write('sv_dungeon_rules',rules)}else if(e.target.name==='dgLand')make.land=e.target.value;else if(e.target.name==='dgClass')make.cls=e.target.value;else if(e.target.name==='dgFace')make.face=+e.target.value});
 const go=window.go;
 if(go)window.go=function(page,fromBack){
  const r=go.call(this,page,fromBack);
  if(p.classList.contains('active')){if(page==='dungeon'){draw();loadMine()}document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page==='home'))}else hush();
  return r};
 // Another person on the same phone must not land in this one's game. The wait lets index.html note who is logged in first.
 let who=uid();
 client()?.auth.onAuthStateChange(()=>setTimeout(()=>{if(uid()===who)return;who=uid();if(game&&game.owner!==who){game=null;ask++;busy=false;if(view==='play')view='doors'}make=blank();mine=[];mineFor=null;draw();loadMine()},0));
 addEventListener('pagehide',hush);draw();invited()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
