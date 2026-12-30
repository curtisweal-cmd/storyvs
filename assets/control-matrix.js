/* Control Matrix: the owner's rules for the bots, in Bot tools on the Bots page. They are saved on the server, where every bot reads them. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Only rules the bots really follow. A new one needs its part in supabase/functions/_shared/bot-rules.ts first.
const RULES=[
 {k:'words',l:'Chapter length',o:[[3000,'About 3,000 words'],[3500,'About 3,500 words'],[4000,'About 4,000 words']]},
 {k:'pov',l:'Who tells a new book',o:[['book','The bots pick'],['first','The hero, as I'],['limited','Close to one person'],['omniscient','A storyteller']]},
 {k:'language',l:'Language',o:[['standard','Normal'],['clean','Clean, no swearing']]},
 {k:'quotes',l:'Quotation marks',o:[['asis','As written'],['curly','Curly “ ”'],['straight','Straight " "']]},
 {k:'new_names',l:'New character names in every new book',on:true}
];
const ALWAYS=['8 chapters at most, then the bots wait for your yes','A different bot checks every chapter','Only you publish what they write','No credits are used for your bots'];
let rules=null,problem='',saving=false;

function row(r){
 if(r.on)return '<div class="cm-row"><span id="cm_'+r.k+'_l">'+esc(r.l)+'</span><button type="button" class="cm-tog" role="switch" data-k="'+r.k+'" aria-checked="'+!!rules[r.k]+'" aria-labelledby="cm_'+r.k+'_l"></button></div>';
 return '<div class="cm-row"><label for="cm_'+r.k+'">'+esc(r.l)+'</label><select class="field" id="cm_'+r.k+'" data-k="'+r.k+'">'+r.o.map(([v,n])=>'<option value="'+esc(v)+'"'+(v===rules[r.k]?' selected':'')+'>'+esc(n)+'</option>').join('')+'</select></div>';
}
function render(note){
 const body=$('matrixBody');if(!body)return;
 body.innerHTML='<p class="small">Your rules for all the bots. A change counts from the next thing they write.</p>'+
  (rules?RULES.map(row).join(''):'')+
  ALWAYS.map(t=>'<div class="cm-row"><span>'+esc(t)+'</span><b class="cm-lock">Always</b></div>').join('')+
  '<p class="small" id="cmNote" role="status">'+esc(note||(rules?'':problem||'Loading your rules…'))+'</p>'+
  (problem&&!rules?'<button type="button" class="btn secondary" id="cmAgain">Try again</button>':'');
 body.querySelectorAll('select[data-k]').forEach(e=>e.onchange=()=>save(e.dataset.k,e.dataset.k==='words'?Number(e.value):e.value));
 body.querySelectorAll('.cm-tog').forEach(b=>b.onclick=()=>save(b.dataset.k,b.getAttribute('aria-checked')!=='true'));
 if($('cmAgain'))$('cmAgain').onclick=load;
}
async function load(){
 if(typeof isAdmin==='undefined'||!isAdmin)return;
 problem='';render();
 const r=await botCall({action:'rules'});
 if(r.data?.rules){rules=window.botRules=r.data.rules;window.renderBotWheel?.()}
 else problem=r.status===401?'Your sign-in has run out. Log out and back in.':'Your rules could not load. The bots still follow the last ones you saved.';
 render();
}
async function save(k,v){
 if(saving)return;saving=true;
 const before=rules;rules={...rules,[k]:v};render('Saving…');
 const r=await botCall({action:'save_rules',rules});
 // What the server says it kept is what shows, so this page never claims a rule the bots do not have.
 if(r.data?.rules){rules=window.botRules=r.data.rules;window.renderBotWheel?.();render('Saved. The bots follow this from now on.')}
 else{rules=before;render('That was not saved, so nothing changed. '+(r.status===401?'Log out and back in, then try again.':'Try again in a minute.'))}
 saving=false;$('cm_'+k)?.focus({preventScroll:true});
}
const box=$('matrixBox');
if(box)box.addEventListener('toggle',()=>{if(box.open&&!rules)load()});
// The old settings page kept these on one phone, where no bot could read them.
try{localStorage.removeItem('sv_control_matrix')}catch(e){}
})();
