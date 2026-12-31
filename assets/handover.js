/* Writing School, Character Forge, Party, Campaign board, Lore Codex, the two assistants and the admin-only story templates. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))??d}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){window.showToast?.('Could not save on this device.')}};
const toast=m=>window.showToast?.(m);
// isAdmin and sb are top-level let/const in index.html, so they are not window properties.
const admin=()=>typeof isAdmin!=='undefined'&&isAdmin===true;
const client=()=>typeof sb!=='undefined'?sb:null;

/* ---------- Writing School ---------- */
const LESSONS=[
 {id:'show',t:"Show, don't tell",b:'Let the reader see it. Instead of "She was angry", write what her hands did.',tip:'Pick one feeling in your passage and replace its name with an action or a detail.'},
 {id:'pov',t:'Point of view',b:'Decide whose eyes the reader borrows, and stay there until a clear break.',tip:'Read one scene and check that every thought belongs to the same person.'},
 {id:'dialogue',t:'Dialogue that moves',b:'Each line should want something, reveal something, or push the scene on.',tip:'Cut any line of dialogue that only says hello.'},
 {id:'pacing',t:'Pacing and hooks',b:'Slow down for moments that matter, and end chapters on a question.',tip:'End your chapter one beat earlier, on the open question.'}
];
const lessonDone=()=>load('sv_lessons',[]);
function renderSchool(){
 const done=lessonDone(),pct=Math.round(done.length/LESSONS.length*100);
 $('schoolBody').innerHTML='<div class="hv-prog"><span class="pill">'+done.length+' of '+LESSONS.length+' lessons</span><div class="hv-bar"><i style="width:'+pct+'%"></i></div></div>'+
 LESSONS.map(l=>'<article class="hv-card"><h3>'+esc(l.t)+'</h3><p>'+esc(l.b)+'</p><p class="small">Try it now: '+esc(l.tip)+'</p><button type="button" class="btn '+(done.includes(l.id)?'secondary':'')+'" data-lesson="'+l.id+'">'+(done.includes(l.id)?'Done ✓ (undo)':'Mark as done')+'</button></article>').join('');
 $('schoolBody').querySelectorAll('[data-lesson]').forEach(b=>b.onclick=()=>{let d=lessonDone();const id=b.dataset.lesson;d=d.includes(id)?d.filter(x=>x!==id):[...d,id];save('sv_lessons',d);renderSchool()});
}

/* ---------- Character Forge and Party ---------- */
const STATS=['Might','Agility','Wits','Will','Charm'];
// Logged out, characters live on this phone (sv_party). Logged in, they live on the account, with a copy here for when
// there is no connection. "unsaved" marks one the account does not have yet; sv_party_gone_ lists ones still to delete there.
const uid=()=>typeof me!=='undefined'&&me?me.id:null;
const partyKey=()=>uid()?'sv_party_'+uid():'sv_party';
const listAt=k=>{const v=load(k,[]);return Array.isArray(v)?v:[]};
const put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
const PARTY_MAX=100;
let partyState='';
function claimGuests(){
 const guests=uid()?listAt('sv_party'):[];if(!guests.length)return;
 const mine=listAt(partyKey()),have=new Set(mine.map(c=>c.id));
 if(put(partyKey(),[...mine,...guests.filter(c=>!have.has(c.id)).map(c=>({...c,unsaved:true}))]))put('sv_party',[]);
}
function party(){claimGuests();return listAt(partyKey())}
let partySync=null,partyAgain=false;
function syncParty(){
 if(partySync){partyAgain=true;return partySync}
 partySync=(async()=>{do{partyAgain=false;await syncOnce()}while(partyAgain)})().finally(()=>{partySync=null;if($('party')?.classList.contains('active'))renderParty()});
 return partySync;
}
async function syncOnce(){
 const u=uid(),db=client();if(!u||!db){partyState='';return}
 claimGuests();
 const key='sv_party_'+u,goneKey='sv_party_gone_'+u,table=()=>db.from('account_characters');
 try{
  const gone=listAt(goneKey);
  if(gone.length){const {error}=await table().delete().eq('user_id',u).in('id',gone);if(error)throw error;put(goneKey,listAt(goneKey).filter(id=>!gone.includes(id)))}
  const fresh=listAt(key).filter(c=>c.unsaved);
  if(fresh.length){
   const rows=fresh.map(({unsaved,...c})=>({user_id:u,id:c.id,character:c}));
   const {error}=await table().upsert(rows,{onConflict:'user_id,id',ignoreDuplicates:true});if(error)throw error;
  }
  const {data,error}=await table().select('id,character').eq('user_id',u).order('id');if(error)throw error;
  // Read again: something may have been added or removed while we waited.
  const sent=new Set(fresh.map(c=>c.id)),nowGone=listAt(goneKey),later=listAt(key).filter(c=>c.unsaved&&!sent.has(c.id));
  put(key,[...data.filter(x=>!nowGone.includes(x.id)).map(x=>({...x.character,id:x.id})),...later]);
  partyState=later.length||nowGone.length?'waiting':'saved';
 }catch(e){partyState='waiting';console.warn('Characters not saved to the account yet:',e)}
}
// Portraits a character can roll. A saved character keeps its number, so only ever add to the end.
const FACES=[0,1,2,3,4].map(n=>'./assets/ui/night/p'+n+'.webp');
const NOTES=[['strengths','Strengths','What are they good at?'],['flaws','Flaws','What gets them in trouble?'],['secret','Secret','What are they hiding?'],['goal','Goal','What do they want most?']];
let forgeStats=null,forgeFace=0,forgeNotes={},forgeOpen=null,forgeBusy=false;
const stillMotion=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
const replay=(el,c)=>{el.classList.remove(c);void el.offsetWidth;el.classList.add(c)};
function rollFace(){forgeFace=(forgeFace+1+Math.floor(Math.random()*(FACES.length-1)))%FACES.length;$('forgeFace').src=FACES[forgeFace];replay($('forgeFace'),'nt-flip')}
function rollStats(){
 if(forgeBusy)return;
 forgeStats=STATS.map(()=>1+Math.floor(Math.random()*20));
 if(stillMotion()){showStats(STATS.length);return}
 forgeBusy=true;replay($('forgeDie'),'nt-spin');let n=0;showStats(0);
 const t=setInterval(()=>{showStats(++n);if(n>=STATS.length){clearInterval(t);forgeBusy=false}},190);
}
function showStats(n){
 $('forgePips').innerHTML=STATS.map((_,i)=>'<i'+(forgeStats&&i<n?' class="on"':'')+'></i>').join('');
 $('forgeStats').innerHTML=forgeStats?STATS.map((s,i)=>'<div><b>'+(i<n?forgeStats[i]:'–')+'</b><span>'+s+'</span></div>').join(''):'';
}
function showNotes(){
 $('forgeChips').querySelectorAll('button').forEach(b=>{b.setAttribute('aria-expanded',String(b.dataset.note===forgeOpen));b.classList.toggle('has',!!(forgeNotes[b.dataset.note]||'').trim())});
 const n=NOTES.find(x=>x[0]===forgeOpen);$('forgeMore').hidden=!n;
 if(n){$('forgeNoteLabel').textContent=n[1];$('forgeNote').placeholder=n[2];$('forgeNote').value=forgeNotes[n[0]]||''}
}
function renderForge(){if(!forgeBusy)showStats(STATS.length);$('forgeFace').src=FACES[forgeFace];showNotes()}
// The half-made character, for keep-place.js.
window.svForge={
 get:()=>forgeStats||Object.values(forgeNotes).some(v=>v)?{stats:forgeStats,face:forgeFace,notes:forgeNotes}:null,
 set:f=>{const ok=Array.isArray(f?.stats)&&f.stats.length===STATS.length&&f.stats.every(Number.isFinite);
  forgeStats=ok?f.stats:null;forgeFace=FACES[f?.face]?f.face:0;forgeNotes={};
  NOTES.forEach(([k])=>{if(typeof f?.notes?.[k]==='string')forgeNotes[k]=f.notes[k]});renderForge()}
};
function addCharacter(){
 if(forgeBusy)return;
 const name=$('forgeName').value.trim();if(!name){toast('Give your character a name.');$('forgeName').focus();return}
 if(party().length>=PARTY_MAX){toast('Your party is full. Remove someone first.');return}
 if(!forgeStats){toast('Roll the dice first.');$('forgeRoll').focus();return}
 const list=party(),c={id:Date.now(),name,race:$('forgeRace').value.trim(),cls:$('forgeClass').value.trim(),bg:$('forgeBg').value.trim(),stats:forgeStats,face:forgeFace};
 NOTES.forEach(([k])=>{const v=(forgeNotes[k]||'').trim();if(v)c[k]=v});
 if(uid())c.unsaved=true;
 list.push(c);
 // Keep what was typed if this phone refuses to save.
 if(!put(partyKey(),list)){toast('Could not save on this device.');return}
 forgeStats=null;forgeNotes={};forgeOpen=null;['forgeName','forgeRace','forgeClass','forgeBg'].forEach(i=>$(i).value='');renderForge();partyAt=c.id;toast(name+' joined your party.');window.go('party');
}
let partyAt=null,partySure=false;
function renderParty(){
 const list=party();let c=list.find(x=>x.id===partyAt);
 if(!c){c=list[0];partyAt=c?c.id:null;partySure=false}
 $('partyWhere').textContent=!uid()?'Saved on this device only. Log in to keep them on your account.':partyState==='saved'&&!list.some(x=>x.unsaved)?'Saved to your account.':partyState==='waiting'?'Not on your account yet. Storyvs will try again.':'Saving to your account…';
 $('partyFaces').innerHTML=list.map(x=>'<button type="button" data-id="'+esc(x.id)+'" aria-pressed="'+(x===c)+'"><span class="nt-por"><img class="nt-face" src="'+(FACES[x.face]||FACES[0])+'" alt=""><img class="nt-ring" src="./assets/ui/night/ring.webp" alt=""></span><b>'+esc(x.name)+'</b></button>').join('');
 $('partyList').innerHTML=c?'<div class="nt-rule"></div><p class="nt-who">'+esc([c.race,c.cls].filter(Boolean).join(' · ')||'No race or class yet')+'</p><div class="nt-rows">'+STATS.map((n,i)=>{const v=+(c.stats||[])[i]||0;return '<div>'+n+'<span class="nt-pips">'+[0,1,2,3,4].map(k=>'<i'+(k<Math.ceil(v/4)?' class="on"':'')+'></i>').join('')+'<em>'+(v||'–')+'</em></span></div>'}).join('')+'</div>'+
  '<div class="nt-info">'+[['bg','Background'],...NOTES].filter(n=>c[n[0]]).map(n=>'<p><b>'+n[1]+':</b> '+esc(c[n[0]])+'</p>').join('')+'</div><button type="button" class="nt-rm" id="partyRemove">'+(partySure?'Tap again to remove ':'Remove ')+esc(c.name)+'</button>':'<p class="nt-who">No one at the table yet. Tap Add a member to make your first character.</p>';
}
function openMember(e){
 const b=e.target.closest('button');if(!b)return;
 const x=$('partyFaces').scrollLeft,c=party().find(m=>String(m.id)===b.dataset.id);if(!c)return;
 partyAt=c.id;partySure=false;renderParty();$('partyFaces').scrollLeft=x;$('partyFaces').querySelector('[aria-pressed=true]')?.focus({preventScroll:true});
}
function removeMember(e){
 if(!e.target.closest('#partyRemove'))return;
 if(!partySure){partySure=true;renderParty();$('partyRemove').focus();return}
 const id=partyAt,left=party().filter(c=>c.id!==id);
 if(uid()&&!put('sv_party_gone_'+uid(),[...new Set([...listAt('sv_party_gone_'+uid()),id])])){toast('Could not save on this device.');return}
 save(partyKey(),left);partyAt=null;partySure=false;renderParty();syncParty();
}

/* ---------- Campaign board ---------- */
const campaign=()=>load('sv_campaign',{chapters:[{t:'Chapter 1',tasks:[]}]});
let chap=0;
function renderCampaign(){
 const c=campaign();if(chap>=c.chapters.length)chap=0;
 const all=c.chapters.flatMap(x=>x.tasks),pct=all.length?Math.round(all.filter(t=>t.done).length/all.length*100):0;
 const ch=c.chapters[chap];
 $('campaignBody').innerHTML='<div class="hv-chips">'+c.chapters.map((x,i)=>'<button type="button" class="pill'+(i===chap?' on':'')+'" data-ch="'+i+'">'+esc(x.t)+'</button>').join('')+'<button type="button" class="pill" id="cmpAddCh">＋ Chapter</button></div>'+
 '<div class="hv-prog"><span class="pill">'+pct+'% done</span><div class="hv-bar"><i style="width:'+pct+'%"></i></div></div>'+
 '<div>'+(ch.tasks.length?ch.tasks.map((t,i)=>'<label class="hv-task"><input type="checkbox" data-t="'+i+'"'+(t.done?' checked':'')+'> <span>'+esc(t.text)+'</span></label>').join(''):'<div class="empty">No tasks in this chapter.</div>')+'</div>'+
 '<input class="field" id="cmpTask" maxlength="200" placeholder="Add a task…"><button type="button" class="btn" id="cmpAddTask">Add task</button>';
 $('campaignBody').querySelectorAll('[data-ch]').forEach(b=>b.onclick=()=>{chap=+b.dataset.ch;renderCampaign()});
 $('campaignBody').querySelectorAll('[data-t]').forEach(b=>b.onchange=()=>{const d=campaign();d.chapters[chap].tasks[+b.dataset.t].done=b.checked;save('sv_campaign',d);renderCampaign()});
 $('cmpAddCh').onclick=()=>{const d=campaign();d.chapters.push({t:'Chapter '+(d.chapters.length+1),tasks:[]});save('sv_campaign',d);chap=d.chapters.length-1;renderCampaign()};
 $('cmpAddTask').onclick=()=>{const v=$('cmpTask').value.trim();if(!v)return;const d=campaign();d.chapters[chap].tasks.push({text:v,done:false});save('sv_campaign',d);renderCampaign()};
}

/* ---------- The owner's own lore: read it, change it, add it. The bots only ever read what was added. ---------- */
const LORE_WORLD='The Ninefold Expanse',KINDS={location:'Place',character:'Character',faction:'People',religion:'God or belief',magic:'Magic',item:'Thing',event:'History',language:'Language'};
let loreWorld=null,loreAsk=0;
function loreCard(r){
 const d=document.createElement('details');d.className='hv-card lr';
 const draw=()=>{
  d.innerHTML='<summary><b></b><small></small></summary><label>Name<input class="field" data-f="name" maxlength="120"></label><label>Kind<select class="field" data-f="category">'+
  Object.entries(KINDS).map(k=>'<option value="'+k[0]+'">'+k[1]+'</option>').join('')+'</select></label><label>What it says<textarea class="field" data-f="body" rows="7" maxlength="2000"></textarea></label>'+
  '<div class="lr-b">'+(r.approved?'<button type="button" class="btn" data-do="save">Save changes</button><button type="button" class="btn secondary" data-do="out">Take out of the lore</button>'
   :'<button type="button" class="btn" data-do="add">Add to lore</button>'+(r.id?'<button type="button" class="btn secondary" data-do="save">Save, add later</button>':''))+
  '<button type="button" class="btn secondary" data-do="gone">'+(r.id?'Delete':'Never mind')+'</button></div><p class="small" role="status"></p>';
  for(const k of ['name','category','body'])d.querySelector('[data-f='+k+']').value=r[k];
  d.querySelector('b').textContent=r.name||'New piece';d.querySelector('small').textContent=KINDS[r.category]||'';
 };
 const act=async(what,b)=>{
  const say=t=>{d.querySelector('[role=status]').textContent=t};
  if(what==='gone'){
   if(!r.id){d.remove();return}
   if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Tap again to delete';return}
  }
  const v={};d.querySelectorAll('[data-f]').forEach(f=>{v[f.dataset.f]=f.value.trim()});
  if(what!=='gone'&&!v.name){say('Give it a name first.');return}
  if(what==='add')v.approved=true;if(what==='out')v.approved=false;
  d.querySelectorAll('button').forEach(x=>{x.disabled=true});say('Saving…');
  const t=client().from('world_lore');let res;
  try{res=await(what==='gone'?t.delete().eq('id',r.id).select('id'):r.id?t.update(v).eq('id',r.id).select():t.insert({...v,world_id:loreWorld}).select())}catch(e){res={error:e}}
  if(res.error||!res.data?.length){
   d.querySelectorAll('button').forEach(x=>{x.disabled=false});
   say(res.error?.code==='23505'?'You already have a piece with that name and kind.':'That did not save. Your words are still here. Try again.');return}
  if(what==='gone'){d.remove();loreCount();return}
  const moved=res.data[0].approved!==r.approved||!r.id;Object.assign(r,res.data[0]);draw();
  if(moved){d.open=false;$(r.approved?'lrIn':'lrNew').prepend(d)}
  loreCount();toast(what==='add'?'Added to your lore.':what==='out'?'Taken out. It waits under New lore.':'Saved.');
 };
 d.onclick=e=>{const b=e.target.closest('[data-do]');if(b)act(b.dataset.do,b)};
 draw();return d;
}
function loreCount(){for(const [id,none] of [['lrNew','Nothing new right now.'],['lrIn','Nothing added yet.']]){const n=$(id).children.length;$(id+'N').textContent=n?'('+n+')':'';$(id+'0').textContent=n?'':none}}
async function myLore(){
 const box=$('myLore');box.hidden=!admin();if(!admin()||!client()){box.replaceChildren();return}
 if(box.querySelector('details[open]'))return; // Something is being changed. Leave it alone.
 const ask=++loreAsk;if(!box.children.length)box.innerHTML='<p class="small" role="status">Opening your lore…</p>';
 let w,l;
 try{w=await client().from('worlds').select('id').eq('name',LORE_WORLD).maybeSingle();
  if(!w.error&&w.data)l=await client().from('world_lore').select('*').eq('world_id',w.data.id).order('id',{ascending:false}).limit(500)}catch(e){w={error:e}}
 if(ask!==loreAsk||box.querySelector('details[open]'))return;
 if(w.error||!w.data||l.error){
  const off=['PGRST205','42P01'].includes(w.error?.code)||(!w.error&&!w.data);
  box.innerHTML='<div class="hv-card"><h3>'+LORE_WORLD+'</h3><p>'+(off?'Your lore is not switched on yet. When it is, every new piece waits here for you to read, change and add.':'Your lore could not load. Nothing is lost.')+'</p>'+(off?'':'<button type="button" class="btn" id="lrAgain">Try again</button>')+'</div>';
  if(!off)$('lrAgain').onclick=myLore;return}
 loreWorld=w.data.id;
 box.innerHTML='<h3>'+LORE_WORLD+'</h3><p class="small">Only you can see this. The bots use a piece only after you tap Add to lore.</p><button type="button" class="btn secondary" id="lrMake">Write a new piece</button>'+
 '<h3>New lore <span id="lrNewN"></span></h3><p class="small" id="lrNew0"></p><div id="lrNew"></div><h3>In your lore <span id="lrInN"></span></h3><p class="small" id="lrIn0"></p><div id="lrIn"></div><h3>Sample lore already in the app</h3>';
 for(const r of l.data||[])$(r.approved?'lrIn':'lrNew').append(loreCard(r));
 $('lrMake').onclick=()=>{const d=loreCard({name:'',category:'location',body:'',approved:false});d.open=true;$('lrNew').prepend(d);d.querySelector('input').focus()};
 loreCount();
}

/* ---------- Lore Codex ---------- */
const LORE=[
 ['The Gilded Keep','Places','The last dry cliff, now the capital. Gold outside, salt rot underneath. The Nine Houses rule from it; none will say which one brokered the bargain.','Founded: year 112 of the Salt','Ruled by: the Nine Houses'],
 ['The Salt Marshes','Places','The drowned lowlands. At low tide the rooftops show.','Founded: the drowning','Ruled by: nobody'],
 ['The Lantern Roads','Places','Causeways between drowned towns, lit by lanterns nobody remembers lighting. Safe if you keep moving and never step off the stones.','Founded: before the bargain','Ruled by: the lantern-keepers'],
 ['The Nine Houses','People','The ruling families, each holding a different version of what was traded.','Founded: year 1 of the Salt','Ruled by: the Compact'],
 ['Wandering Wolves','People','Houses that lost their cliff. Not literal wolves. An insult and a compliment at once.','Founded: scattered','Ruled by: the road'],
 ['The Patient','Creatures','What waits in the water beside the Lantern Roads is only ever called the Patient.','Named: never','Counted: unknown'],
 ['Ember Magic','Magic','The only magic that works near the sea. The practitioner burns something they will miss, a memory, a name, a year, and while the ember holds, they can do the impossible.','Cost: memory, name, years','Taught by: the Reader\'s Guild'],
 ['The Old Compact','History','The bargain, written on something that is not paper. Each generation a reader goes down and returns with one more clause.','Written: on no paper','Read by: one a generation'],
 ['The Blank','Places','Beyond the surveyed edge there is no ground and no sky, just a grey nothing.','Named: by the Guild','Counted: unmappable'],
 ['The Signing Floor','Places','The Guild\'s hall, where new land becomes real.','Founded: year 1 of the Survey','Ruled by: the Guild'],
 ['Sable Reach','Places','A trading town unmade when its page was struck from the master map. Nobody outside the Guild remembers it.','Founded: a trade, now unmade','Ruled by: nobody'],
 ['The Cartographers\' Guild','People','Holds the map, and therefore holds reality. Signed land is solid; it has weather, roads and laws.','Founded: the first survey','Ruled by: the Master Map'],
 ['Blank-touched','People','People who walked into the Blank and came back with something missing beyond memory. They see things not yet surveyed.','Named: the half-seen','Counted: unknown'],
 ['Surveyor\'s Ink','Magic','Made from places, pressed and bottled. Ink from a great city draws grander terrain than one from a hedgerow.','Cost: a place you knew','Sold by: the ink-houses'],
 ['The Debt','Magic','To draw something new, a cartographer gives up something already mapped. You buy a mile of new coast by surrendering a mile you knew.','Cost: one mile for one mile','Recorded in: the ledger-stone'],
 ['The Predrawn Page','History','A place drawn before it was discovered. Either the map predicts, or someone is selling the future.','Written: before the survey','Read by: one apprentice']
];
let loreAt=0,loreCat='All';
function renderLore(){
 const cats=['All',...new Set(LORE.map(e=>e[1]))];
 const shown=LORE.map((e,i)=>[e,i]).filter(([e])=>loreCat==='All'||e[1]===loreCat);
 if(!shown.some(([,i])=>i===loreAt))loreAt=shown[0][1];
 const e=LORE[loreAt];
 $('loreBody').innerHTML='<div class="hv-chips">'+cats.map(c=>'<button type="button" class="pill'+(c===loreCat?' on':'')+'" data-cat="'+esc(c)+'">'+esc(c)+'</button>').join('')+'</div>'+
 '<div class="hv-chips">'+shown.map(([x,i])=>'<button type="button" class="pill'+(i===loreAt?' on':'')+'" data-e="'+i+'">'+esc(x[0])+'</button>').join('')+'</div>'+
 '<article class="hv-parch"><h3>'+esc(e[0])+'</h3><p class="small">'+esc(e[1])+'</p><p>'+esc(e[2])+'</p><p><b>'+esc(e[3])+'</b></p><p><b>'+esc(e[4])+'</b></p></article>';
 $('loreBody').querySelectorAll('[data-cat]').forEach(b=>b.onclick=()=>{loreCat=b.dataset.cat;renderLore()});
 $('loreBody').querySelectorAll('[data-e]').forEach(b=>b.onclick=()=>{loreAt=+b.dataset.e;renderLore()});
}

/* ---------- The Bear, for the owner only. The Owl is the assistant itself: the round button on the Writing and Bot pages. ---------- */
const OWL=[["Show, don't tell","Swap one named feeling in this passage for something the reader can see."],["Cut the filler","Look for 'just', 'very' and 'really'. Most can go."],["End on a question","Stop the chapter one beat early, on the open question."]];
/** The tips the old coach gave, inside the Owl's menu. They cost nothing. */
function owlTips(){
 const page=document.querySelector('#writerFloatMenu .assistant-page');if(!page)return;let n=0;
 page.insertAdjacentHTML('beforeend','<button class="assistant-action" type="button"><span>A writing tip</span><small>Free. Tap again for another</small></button>');
 const b=page.lastElementChild;b.onclick=()=>{const t=OWL[n++%OWL.length];b.children[0].textContent=t[0];b.children[1].textContent=t[1]};
}
function bearHelp(){
 const key='sv_assistant_bear',on=localStorage.getItem(key)!=='0';
 const el=document.createElement('aside');el.className='hv-assist bear';el.id='botKeeper';
 el.innerHTML='<button type="button" class="hv-disc" aria-label="Boss Bear">🐻</button><label class="hv-tog"><input type="checkbox"'+(on?' checked':'')+'> <span>Bear</span></label><div class="hv-bubble" hidden></div>';
 const bubble=el.querySelector('.hv-bubble'),cb=el.querySelector('input');
 const sync=()=>{bubble.hidden=true;el.classList.toggle('off',!cb.checked);localStorage.setItem(key,cb.checked?'1':'0')};
 cb.onchange=sync;sync();
 el.querySelector('.hv-disc').onclick=()=>{if(!cb.checked)return;
  bubble.innerHTML='<b>Boss Bear</b><br>The Owl picks where each story goes, and I have to agree before the bots write it. The Owl\'s notes are on each book.';
  bubble.hidden=!bubble.hidden};
 document.body.appendChild(el);return el;
}
function placeAssistants(page){
 const bear=$('botKeeper');
 if(bear)bear.style.display=(page==='bots'&&admin())?'':'none';
}

/* ---------- Admin-only story templates ---------- */
let templates=[],tplAt=0;
async function loadTemplates(){
 if(!admin()||!client()){$('templatesBody').innerHTML='';return}
 const {data,error}=await client().rpc('admin_list_story_templates');
 if(error){$('templatesBody').innerHTML='<div class="empty">Could not load templates.</div>';return}
 templates=data||[];tplAt=0;renderTemplates();
}
function renderTemplates(){
 if(!templates.length){$('templatesBody').innerHTML='<div class="empty">No templates.</div>';return}
 const t=templates[tplAt];
 $('templatesBody').innerHTML='<div class="toolbar"><button type="button" class="btn secondary" id="tplNext">Next template ↻</button><span class="small">'+(tplAt+1)+' of '+templates.length+'</span></div>'+
 '<article class="hv-card"><h3>'+esc(t.title)+'</h3><p class="small">'+esc(t.subtitle)+' · '+esc(t.genre)+'</p>'+
 '<ol>'+t.arcs.map(a=>'<li><b>'+esc(a.title)+'</b>'+(a.hours?' ('+esc(a.hours)+' h)':'')+'<br><span class="small">'+esc(a.what)+'</span></li>').join('')+'</ol>'+
 '<h4>Must stay consistent</h4><ul>'+t.world_rules.map(r=>'<li class="small">'+esc(r)+'</li>').join('')+'</ul>'+
 '<button type="button" class="btn" id="tplSeed">Start a story from this</button></article>';
 $('tplNext').onclick=()=>{tplAt=(tplAt+1)%templates.length;renderTemplates()};
 $('tplSeed').onclick=async()=>{
  const b=$('tplSeed');b.disabled=true;
  const {error}=await client().rpc('admin_seed_story_from_template',{p_template_id:t.id});
  b.disabled=false;
  if(error){toast('Could not start the story: '+error.message);return}
  toast('Private story created from the template.');await window.refreshLibrary?.();window.go('stories');
 };
}

/* ---------- Pages, menu and navigation ---------- */
function mount(){
 const main=document.querySelector('main');if(!main||$('school'))return;
 const sec=(id,title,inner)=>'<section id="'+id+'" class="page hv-page"><div class="section-head"><h2>'+title+'</h2><button type="button" class="btn ghost" onclick="go(\'home\')">← Home</button></div>'+inner+'</section>';
 main.insertAdjacentHTML('beforeend',
  sec('school','Writing School','<div id="schoolBody"></div>')+
  '<section id="forge" class="page hv-page night"><div class="nt-pil l"></div><div class="nt-pil r"></div>'+
  '<div class="nt-hero"><button type="button" class="nt-back" onclick="go(\'home\')">← Home</button><h2>Character Forge</h2><p class="nt-tag">Build someone worth writing about.</p></div>'+
  '<div class="nt-card"><div class="nt-in"><div class="nt-two"><div><div class="nt-por"><img class="nt-face" id="forgeFace" src="'+FACES[0]+'" alt="Character portrait"><img class="nt-ring" src="./assets/ui/night/ring.webp" alt=""></div><button type="button" class="nt-sbtn" id="forgePortrait">Roll a portrait</button></div>'+
  '<div class="nt-f">'+[['forgeName','Name',60],['forgeRace','Race',60],['forgeClass','Class',60],['forgeBg','Background',500]].map(f=>'<input id="'+f[0]+'" aria-label="'+f[1]+'" placeholder="'+f[1]+'" maxlength="'+f[2]+'" autocomplete="off">').join('')+'</div></div>'+
  '<button type="button" class="nt-dice" id="forgeRoll"><img id="forgeDie" src="./assets/ui/night/die.webp" alt=""><span><b>Roll the dice</b><span class="nt-pips" id="forgePips"></span></span></button><div class="nt-st" id="forgeStats" aria-live="polite"></div>'+
  '<div class="nt-chips" id="forgeChips">'+NOTES.map(n=>'<button type="button" data-note="'+n[0]+'" aria-controls="forgeMore">'+n[1]+'</button>').join('')+'</div>'+
  '<div class="nt-more" id="forgeMore" hidden><label for="forgeNote" id="forgeNoteLabel"></label><textarea id="forgeNote" rows="3" maxlength="500"></textarea></div></div></div>'+
  '<button type="button" class="nt-big" id="forgeAdd">Forge my character</button></section>'+
  '<section id="party" class="page hv-page night"><div class="nt-pil l"></div><div class="nt-pil r"></div>'+
  '<div class="nt-hero"><button type="button" class="nt-back" onclick="go(\'home\')">← Home</button><h2>The Party</h2><p class="nt-tag">Your table, gathered.</p></div>'+
  '<div class="nt-card"><div class="nt-in"><p class="nt-help">The characters you make in Character Forge.<br><small id="partyWhere" role="status"></small></p><div class="nt-mem" id="partyFaces"></div><div id="partyList"></div>'+
  '<div class="nt-btns"><button type="button" class="nt-gold" onclick="go(\'forge\')">Add a member</button><button type="button" class="nt-pale" onclick="go(\'campaign\')">Campaign board</button></div></div></div></section>'+
  sec('campaign','Campaign board','<div id="campaignBody"></div>')+
  sec('lore','Lore Codex','<div id="myLore" hidden></div><div id="loreBody"></div>')+
  sec('templates','Story templates','<p class="small">Owner only. A story started from a template is a private copy and is not linked back.</p><div id="templatesBody"></div>'));
 $('partyFaces').onclick=openMember;$('partyList').onclick=removeMember;$('forgePortrait').onclick=rollFace;$('forgeRoll').onclick=rollStats;
 $('forgeChips').onclick=e=>{const b=e.target.closest('button');if(!b)return;forgeOpen=forgeOpen===b.dataset.note?null:b.dataset.note;showNotes();if(forgeOpen)$('forgeNote').focus()};
 $('forgeNote').oninput=e=>{forgeNotes[forgeOpen]=e.target.value;$('forgeChips').querySelector('[data-note="'+forgeOpen+'"]').classList.toggle('has',!!e.target.value.trim())};
 $('forgeAdd').onclick=addCharacter;
 const places=document.querySelector('#sideMenu .set.places');
 if(places){const add=(ic,id,label,extra)=>places.insertAdjacentHTML('beforeend','<button type="button" data-ic="'+ic+'" '+(extra||'')+' onclick="go(\''+id+'\')">'+label+'</button>');
  add('open','school','Writing School');add('people','forge','Character Forge');add('people','party','The Party');add('open','campaign','Campaign board');add('open','lore','Lore Codex');add('shield','templates','Story templates','id="sideTemplates" hidden')}
 bearHelp();owlTips();
}
function wrapGo(){
 const orig=window.go;if(!orig||orig.hv)return;
 const wrapped=function(page,fromBack){
  if(page==='templates'&&!admin()){window.showToast?.('Admins only.');page='settings'}
  const r=orig.call(this,page,fromBack);
  if(page==='art')document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page==='art'));
  if(page==='forge')document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page==='write'));
  if(page==='party')document.querySelectorAll('.nav button').forEach(b=>b.classList.toggle('active',b.dataset.page==='community'));
  placeAssistants(page);
  if(page==='school')renderSchool();
  if(page==='forge')renderForge();
  if(page==='party'){renderParty();syncParty()}
  if(page==='campaign')renderCampaign();
  if(page==='lore'){renderLore();myLore()}
  if(page==='templates')loadTemplates();
  const side=$('sideTemplates');if(side)side.hidden=!admin();
  return r;
 };
 wrapped.hv=true;window.go=wrapped;
}
function init(){
 mount();wrapGo();placeAssistants(document.querySelector('.page.active')?.id);
 // The wait lets index.html note who is logged in first.
 client()?.auth.onAuthStateChange(()=>setTimeout(()=>{partyAt=null;partyState='';if($('party').classList.contains('active'))renderParty();syncParty()},0));
 window.addEventListener('online',()=>syncParty());
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);else init();
})();
