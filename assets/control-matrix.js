/* Control Matrix settings page (admin-only groups stay hidden for everyone else) and the bot relay rules panel. */
(function(){
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const admin=()=>typeof isAdmin!=='undefined'&&isAdmin===true;
const KEY='sv_control_matrix';
const load=()=>{try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return {}}};
const store=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){window.showToast?.('Could not save on this device.')}};

// type: select | toggle | fixed (always on, shown but cannot be changed)
const GROUPS=[
 {id:'writing',t:'Writing preferences',who:'all',note:'Your style, point of view and chapter length.',f:[
  {k:'genre',l:'Primary genre',type:'select',o:['Fantasy / D&D adventuring','Grimdark narrative','Classic mythic tale','Steampunk and lore']},
  {k:'pov',l:'Point of view',type:'select',o:['Third person limited (past)','First person','Third person omniscient']},
  {k:'words',l:'Chapter length',type:'select',o:['1,200 to 1,800 words','1,800 to 2,500 words','2,500 to 3,500 words']}]},
 {id:'audio',t:'Audio',who:'all',note:'Listen voice and speed.',f:[
  {k:'voice',l:'Voice',type:'select',o:['Narrator (classic bard)','Mage (deep baritone)','Scholar (warm alto)']},
  {k:'speed',l:'Speed',type:'select',o:['1.0x normal','0.9x deliberate','1.15x flowing','1.25x fast']},
  {k:'buffer',l:'Load the next paragraph ahead of time',type:'toggle',d:true}]},
 {id:'credit',t:'Credits and access',who:'all',note:'Credit rules that never change.',f:[
  {k:'refund',l:'A failed AI action is never charged',type:'fixed'}]},
 {id:'memory',t:'Memory and continuity',who:'all',note:'What the AI may treat as true about your story.',f:[
  {k:'source',l:'Facts come from',type:'select',o:['My Lore Codex only','Lore Codex and approved chapters']},
  {k:'strict',l:'Never invent facts that are not established',type:'fixed'}]},
 {id:'safety',t:'Content and safety',who:'admin',note:'Filtering before anything is saved.',f:[
  {k:'language',l:'Language policy',type:'select',o:['Strict clean-language filter','Standard story moderation']},
  {k:'onflag',l:'When something is flagged',type:'select',o:['Reject and report (no credit charge)','Hold for admin review']},
  {k:'precheck',l:'Always run the safety check before saving',type:'fixed'}]},
 {id:'naming',t:'Naming and originality',who:'admin',note:'Names of characters, places and lore must be original.',f:[
  {k:'namegen',l:'Name source',type:'select',o:['Original name generator','Protect my Lore Codex names']},
  {k:'flagnames',l:'Flag recycled or unoriginal names',type:'toggle',d:true},
  {k:'xref',l:'Check against my map and codex',type:'toggle',d:true}]},
 {id:'chapters',t:'Chapter generation',who:'admin',note:'How the bots take turns.',f:[
  {k:'relay',l:'Relay mode',type:'select',o:['Six-chapter relay','Single assignment']},
  {k:'scope',l:'Assistant checks',type:'select',o:['All prior chapters and the Lore Codex','Last 4 chapters and the outline']},
  {k:'approve',l:'The author approves every chapter',type:'fixed'}]},
 {id:'format',t:'Proper format',who:'admin',note:'Quotes, headings and paragraphs.',f:[
  {k:'quotes',l:'Quotation marks',type:'select',o:['Curly quotes','Straight quotes']},
  {k:'heading',l:'Chapter heading',type:'select',o:['CHAPTER N: TITLE','N. TITLE']},
  {k:'breaks',l:'Standard paragraph breaks',type:'toggle',d:true}]}
];
const RELAY=[
 ['1','Bot A','Draft chapter 1'],['2','Bot B','Draft chapter 2'],['3','Bot C','Draft chapter 3'],
 ['4','Bot D','Draft chapter 4'],['5','Assistant','Originality and continuity check'],['6','Bot A','Draft chapter 6']
];
const GUARDS=['Ownership','Memory','Continuity','Non-destructive editing','Owner-only publishing','Privacy','Safety check first','Honest errors','No charge on failed actions'];

function field(f,s){
 const id='cm_'+f.k;
 if(f.type==='fixed')return '<div class="cm-row"><span>'+esc(f.l)+'</span><b class="cm-lock">Always on</b></div>';
 if(f.type==='toggle'){const on=s[f.k]??f.d;return '<div class="cm-row"><span>'+esc(f.l)+'</span><button type="button" class="cm-tog" role="switch" data-k="'+f.k+'" aria-checked="'+on+'" aria-label="'+esc(f.l)+'"></button></div>'}
 const cur=s[f.k]??f.o[0];
 return '<div class="cm-row"><label for="'+id+'">'+esc(f.l)+'</label><select class="field" id="'+id+'" data-k="'+f.k+'">'+f.o.map(o=>'<option'+(o===cur?' selected':'')+'>'+esc(o)+'</option>').join('')+'</select></div>';
}
function render(){
 const body=$('matrixBody');if(!body)return;
 const s=load(),isA=admin();
 body.innerHTML='<p class="cm-rule">The author keeps final approval. Always in force: '+GUARDS.map(esc).join(', ')+'.</p>'+
  GROUPS.filter(g=>g.who==='all'||isA).map(g=>'<section class="cm-card"><header><h3>'+esc(g.t)+'</h3><span class="cm-who'+(g.who==='admin'?' adm':'')+'">'+(g.who==='admin'?'Admin only':'Everyone')+'</span></header><p class="small">'+esc(g.note)+'</p>'+g.f.map(f=>field(f,s)).join('')+'</section>').join('');
 body.querySelectorAll('select[data-k]').forEach(e=>e.onchange=()=>{const v=load();v[e.dataset.k]=e.value;store(v)});
 body.querySelectorAll('.cm-tog').forEach(b=>b.onclick=()=>{const on=b.getAttribute('aria-checked')!=='true';b.setAttribute('aria-checked',on);const v=load();v[b.dataset.k]=on;store(v)});
}
function renderRelay(){
 const host=$('relayRules');if(!host)return;
 host.innerHTML='<h3>Six-chapter relay</h3><p class="small">Nothing is saved until you approve it.</p><ol class="cm-relay">'+
  RELAY.map(r=>'<li><i>'+r[0]+'</i><div><b>'+esc(r[1])+'</b><span>'+esc(r[2])+'</span></div><em>Waits for your approval</em></li>').join('')+'</ol>';
}
function mount(){
 const main=document.querySelector('main');if(!main||$('matrix'))return;
 main.insertAdjacentHTML('beforeend','<section id="matrix" class="page hv-page"><div class="section-head"><h2>Control Matrix</h2><button type="button" class="btn ghost" onclick="go(\'settings\')">← Account</button></div><div id="matrixBody"></div></section>');
 const places=document.querySelector('#sideMenu .set.places');
 if(places)places.insertAdjacentHTML('beforeend','<button type="button" data-ic="shield" onclick="go(\'matrix\')">Control matrix</button>');
 const bots=$('bots');
 if(bots&&!$('relayRules'))bots.insertAdjacentHTML('afterbegin','<div class="cm-card" id="relayRules"></div>');
 renderRelay();
}
function wrap(){
 const orig=window.go;if(!orig||orig.cm)return;
 const w=function(page,back){const r=orig.call(this,page,back);if(page==='matrix')render();if(page==='bots')renderRelay();return r};
 w.cm=true;
 // Keep earlier wrappers (handover.js) by wrapping whatever go is now.
 window.go=w;
}
function init(){mount();wrap()}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(init,0));else setTimeout(init,0);
})();
