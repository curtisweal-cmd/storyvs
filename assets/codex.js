// Lore Codex: kinds and names on the left, the open entry on the right, from Curt's picture 02.
// A writer's own entries stay on this device. The owner's own lore is the world_lore table; handover.js shows it under the codex.
(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const KINDS=['Places','People','Creatures','Magic','Faith','History'],MAX=200;
const SIGIL={Places:'M4 21V8h3v2h2V6h6v4h2V8h3v13h-6v-5a2 2 0 0 0-4 0v5z',People:'M12 12a4.500 4.500 0 1 0 0-9 4.500 4.500 0 0 0 0 9zm-8 9c0-4.500 3.500-7 8-7s8 2.500 8 7z',Creatures:'M3 5l5 3h8l5-3-2 8-4 7h-6l-4-7zm6 6a1.300 1.300 0 1 0 0 .1zm6 0a1.300 1.300 0 1 0 0 .1z',Magic:'M12 2l2.200 7.800L22 12l-7.800 2.200L12 22l-2.200-7.800L2 12l7.800-2.200z',Faith:'M12 2c3 4 5 6 5 10a5 5 0 0 1-10 0c0-4 2-6 5-10zM6 19h12v3H6z',History:'M5 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2zm3 4v2h8V7zm0 4v2h8v-2zm0 4v2h5v-2z'};
let samples=[],kind='Places',at=null,edit=null,sure=false,owner=()=>false;
const uid=()=>typeof me!=='undefined'&&me?me.id:null;
const key=()=>uid()?'sv_codex_'+uid():'sv_codex';
const mine=()=>{try{const v=JSON.parse(localStorage.getItem(key()));return Array.isArray(v)?v.filter(e=>e&&typeof e.name==='string'&&KINDS.includes(e.kind)):[]}catch(e){return []}};
const keep=l=>{try{localStorage.setItem(key(),JSON.stringify(l));return true}catch(e){window.showToast?.('Could not save on this device. Your words are still here.');return false}};
const all=()=>[...mine().map(e=>({...e,own:true,key:'m'+e.id})),...samples];
function draw(){
 const box=$('loreBody'),list=all().filter(e=>e.kind===kind),e=list.find(x=>x.key===at)||list[0];at=e?.key??null;
 box.innerHTML='<div class="cx"><div class="cx-side"><div class="cx-kinds" role="group" aria-label="Kinds of lore">'+KINDS.map(k=>'<button type="button" data-kind="'+k+'" aria-pressed="'+(k===kind)+'">'+k+'</button>').join('')+'</div><div class="cx-names" role="group" aria-label="'+kind+'">'+list.map(x=>'<button type="button" data-at="'+esc(x.key)+'" aria-pressed="'+(x===e)+'">'+esc(x.name)+'</button>').join('')+'</div></div><article class="cx-page">'+
 (edit?form():e?'<div class="cx-sig"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="'+SIGIL[e.kind]+'"/></svg></div><h3>'+esc(e.name)+'</h3>'+esc(e.body).split(/\n+/).map(p=>'<p>'+p+'</p>').join('')+([e.fact1,e.fact2].some(Boolean)?'<div class="nt-rule"></div>'+[e.fact1,e.fact2].filter(Boolean).map(f=>'<p class="cx-fact">'+esc(f)+'</p>').join(''):'')+(e.own?'<div class="cx-own"><button type="button" class="nt-pale" data-do="edit">Change</button><button type="button" class="nt-rm" data-do="remove">'+(sure?'Tap again to remove':'Remove')+'</button></div>':'<p class="cx-note">Sample lore</p>'):'<div class="cx-sig"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="'+SIGIL[kind]+'"/></svg></div><p class="cx-none">Nothing here yet. Tap Add an entry.</p>')+'</article></div>';
 $('codexBtns').hidden=!!edit;
}
const row=(k,label,max,hint)=>'<label>'+label+'<input data-f="'+k+'" maxlength="'+max+'" autocomplete="off" placeholder="'+hint+'" value="'+esc(edit[k]||'')+'"></label>';
const form=()=>'<form class="cx-form"><h3>'+(edit.id?'Change entry':'New entry')+'</h3>'+row('name','Name',80,'')+'<label>Kind<select data-f="kind">'+KINDS.map(k=>'<option'+(k===edit.kind?' selected':'')+'>'+k+'</option>').join('')+'</select></label><label>What is true about it<textarea data-f="body" rows="6" maxlength="2000">'+esc(edit.body||'')+'</textarea></label>'+row('fact1','Fact',120,'Founded: year 112')+row('fact2','Another fact',120,'Ruled by: nobody')+'<button type="submit" class="nt-gold">Save entry</button><button type="button" class="nt-pale" data-do="cancel">Cancel</button></form>';
function add(){
 if(owner()&&window.svMyLore?.make())return; // The owner's pieces go to the owner's own lore, where they wait to be added.
 if(mine().length>=MAX){window.showToast?.('Your codex is full. Remove an entry first.');return}
 edit={kind};draw();$('loreBody').querySelector('input').focus();
}
function typed(){$('loreBody').querySelectorAll('[data-f]').forEach(f=>{edit[f.dataset.f]=f.value.trim()})}
function save(ev){
 ev.preventDefault();typed();
 if(!edit.name){window.showToast?.('Give it a name first.');$('loreBody').querySelector('input').focus();return}
 const list=mine(),e={...edit,id:edit.id||Date.now()},i=list.findIndex(x=>x.id===e.id);if(i<0)list.unshift(e);else list[i]=e;
 if(!keep(list))return;
 kind=e.kind;at='m'+e.id;edit=null;draw();window.showToast?.('Saved in your codex.');
}
function tap(ev){
 const b=ev.target.closest('button');if(!b||b.type==='submit')return;const was=sure;sure=false;
 if(b.dataset.kind){if(edit)return keepWords();kind=b.dataset.kind;at=null}
 else if(b.dataset.at){if(edit)return keepWords();at=b.dataset.at}
 else if(b.dataset.do==='cancel')edit=null;
 else if(b.dataset.do==='edit')edit={...mine().find(e=>'m'+e.id===at)};
 else if(b.dataset.do==='remove'){if(!was)sure=true;else if(keep(mine().filter(e=>'m'+e.id!==at)))at=null}
 draw();
}
const keepWords=()=>window.showToast?.('Save your entry first, or tap Cancel.');
/** The Owl reads the open story against the writer's lore. It only tells; it changes nothing. */
async function check(){
 const say=m=>window.showToast?.(m),story=currentStoryContext(),facts=[...mine(),...(owner()?window.svMyLore?.added()||[]:[])];
 if(!facts.length){say(owner()?'There is nothing in your lore to check against yet.':'Add an entry of your own first. The sample lore is not checked.');return}
 if(!story.manuscript.trim()){say('Open a story on the Writing page first.');return}
 if(!aiReady())return;
 // Newest first, and only as much as fits beside the story.
 let lore='',used=0;for(const e of facts){const line='- '+e.name+' ('+e.kind+'): '+[e.body,e.fact1,e.fact2].filter(Boolean).join(' ')+'\n';if(lore.length+line.length>5000)break;lore+=line;used++}
 if(!await askFirst('Check my story?','The Owl reads “'+story.title+'” against '+(used<facts.length?'your newest '+used+' of '+facts.length+' entries':used===1?'your 1 entry':'your '+used+' entries')+' and tells you what does not match. Your story is not changed. This uses 1 credit.','Check it'))return;
 if(!aiReady())return;
 const b=$('codexCheck');b.disabled=true;b.textContent='Checking…';aiBusy('The Owl is checking your lore…');
 try{showResult('The Owl checked your lore',[['',await askAI({about:story,mode:'assist',action:'check the story against the lore',section:'Your short report',words:250,content:'(empty)',ask:'THIS IS TRUE IN THE AUTHOR’S WORLD:\n'+lore+'\nRead the manuscript and tell the author, in plain words and 200 words at most, each place where it says something different from this list. Name the entry and quote the few words that clash. If nothing clashes, say so. Do not rewrite anything and do not make anything up.'})]])}
 catch(e){aiFailed(e)}
 finally{aiBusy('');b.disabled=false;b.textContent='Check my story'}
}
window.svCodex={
 html:'<section id="lore" class="page hv-page night"><div class="nt-pil l"></div><div class="nt-pil r"></div><div class="nt-hero"><button type="button" class="nt-back" onclick="go(\'home\')">← Home</button><h2>Lore Codex</h2><p class="nt-tag">Everything true in your world, in one place.</p></div><div id="loreBody"></div><div id="codexBtns"><div class="nt-btns"><button type="button" class="nt-gold" id="codexAdd">Add an entry</button><button type="button" class="nt-pale" id="codexCheck">Check my story</button></div><p class="cx-where">Your entries are kept on this device only.</p></div><div id="myLore" hidden></div></section>',
 start(lore,isOwner){samples=lore.map((e,i)=>({name:e[0],kind:e[1],body:e[2],fact1:e[3],fact2:e[4],key:'s'+i}));owner=isOwner;$('loreBody').onclick=tap;$('loreBody').onsubmit=save;$('codexAdd').onclick=add;$('codexCheck').onclick=check},
 // Coming back to the page keeps a half-written entry.
 draw(){if(edit&&$('loreBody').querySelector('form'))return;sure=false;draw();document.querySelector('.cx-where').hidden=owner()},
 // Another person logged in: nothing half-written may stay on the screen.
 reset(){edit=null;at=null}
};
})();
