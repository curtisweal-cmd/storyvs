// Collaboration Hub, Writing and Account screens.
// Numbers here are always worked out from real stories and real writing days. Nothing is made up.
const ICON={heart:'<path d="M12 21S3 14.500 3 8.700C3 5.500 5.300 3.500 7.800 3.500c1.800 0 3.300 1 4.200 2.500.9-1.500 2.400-2.500 4.200-2.500 2.500 0 4.800 2 4.800 5.200C21 14.500 12 21 12 21z"/>',exit:'<path d="M3 2h10v3H6v14h7v3H3zM15 6.500L21.500 12 15 17.500V14H9v-4h6z"/>',castle:'<path fill-rule="evenodd" d="M2 22V9h2v2h2V9h2v3h2V5h1V1.500l4 1.500-3 1.200V5h2v7h2V9h2v2h2V9h2v13h-8v-4a2 2 0 0 0-4 0v4z"/>',trophy:'<path d="M6 2h12v2h4v3c0 3-2 5-4.700 5.300A6 6 0 0 1 13.200 15v3H17v3H7v-3h3.800v-3a6 6 0 0 1-4.100-2.700C4 12 2 10 2 7V4h4zM4 6v1c0 1.500.8 2.600 2 3.100V6zM18 6v4.100c1.200-.5 2-1.600 2-3.100V6z"/>',plus:'<path d="M11 4h2v7h7v2h-7v7h-2v-7H4v-2h7z"/>',people:'<circle cx="12" cy="8" r="3.500"/><circle cx="4.500" cy="10" r="2.300"/><circle cx="19.500" cy="10" r="2.300"/><path d="M6 20c0-4 2-6.500 6-6.500s6 2.500 6 6.500zM.5 19c0-3.500 1.300-5 4-5l1.200.2C4.800 15.500 4.300 17 4.300 19zM23.500 19c0-3.500-1.300-5-4-5l-1.200.2c.9 1.300 1.400 2.800 1.400 4.800z"/>',chat:'<path d="M9 3C4.500 3 1 5.800 1 9.300c0 2 1.100 3.700 2.900 4.900L3 17l3.600-1.700c.8.200 1.600.3 2.400.3 4.500 0 8-2.800 8-6.300S13.500 3 9 3z"/><path d="M19 9.500c0 4.300-4 7.700-9 8 1.300 1.500 3.500 2.500 6 2.500.8 0 1.600-.1 2.300-.3L21.500 21l-.8-2.500c1.400-1 2.300-2.500 2.300-4.100 0-2.100-1.600-4-4-4.900z"/>',bulb:'<path d="M12 5a6 6 0 0 0-3.500 10.900V18h7v-2.100A6 6 0 0 0 12 5zM9 19.500h6V21H9zM11.200 0h1.600v3h-1.600zM2.800 3.900l1.100-1.100 2 2-1.100 1.100zM20.100 2.800l1.100 1.100-2 2-1.100-1.100zM0 10.200h3.500v1.600H0zM20.500 10.200H24v1.600h-3.500z"/>',folder:'<path d="M2 5c0-.8.700-1.500 1.500-1.500H9l2 2.500h9.500c.8 0 1.500.7 1.500 1.500v11c0 .8-.7 1.500-1.500 1.500h-17C2.700 20 2 19.300 2 18.500z"/>',gear:'<path fill-rule="evenodd" d="M10 1h4l.6 3 2 .9L19.300 3.200l2.500 2.600-1.700 2.600.8 2 3.100.6v3.400l-3.100.7-.8 2 1.700 2.600-2.500 2.500-2.700-1.700-2 .8L14 23h-4l-.6-2.700-2-.8-2.700 1.700-2.500-2.500 1.700-2.600-.8-2L0 14.400V11l3.100-.6.8-2-1.700-2.600 2.500-2.600L7.400 4.900l2-.9zM12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z"/>',bolt:'<path d="M14 1L4 14h6l-2 9 11-14h-7z"/>',mail:'<path d="M2 5h20l-10 8zM2 7.500V20h20V7.500l-10 8z"/>',sprout:'<path d="M11 21v-8C5 13 2 10 2 5c5 0 8.500 2 9.800 5.500C13 7 16 5 22 5c0 5-3.500 8-9 8v8z"/>',user:'<circle cx="12" cy="7.500" r="4.500"/><path d="M3 21c0-5 3.500-7.500 9-7.500s9 2.500 9 7.500z"/>',bell:'<path d="M12 2a6 6 0 0 0-6 6v6l-2 3v1h16v-1l-2-3V8a6 6 0 0 0-6-6zM9.500 19.500a2.500 2.500 0 0 0 5 0z"/>',open:'<path d="M11 6C8.500 4.300 5.500 4 2 4v14c3.500 0 6.500.3 9 2zM13 6c2.500-1.700 5.500-2 9-2v14c-3.500 0-6.500.3-9 2z"/>',palette:'<path fill-rule="evenodd" d="M12 2a10 10 0 0 0 0 20c1.500 0 2.200-1 1.700-2.300-.6-1.500.3-2.700 1.800-2.700H18c2.500 0 4-1.700 4-4.500C22 6.500 17.500 2 12 2zM7 13.500a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zM9.500 8.500a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3zM15 8.500a1.500 1.500 0 1 1 0-3 1.500 1.500 0 0 1 0 3z"/>',lock:'<path fill-rule="evenodd" d="M7 10V7a5 5 0 0 1 10 0v3h2v11H5V10zm2 0h6V7a3 3 0 0 0-6 0z"/>',card:'<path d="M2 5h20v3H2zM2 10.500h20V19H2z"/>',help:'<path fill-rule="evenodd" d="M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zM11 16h2v2.200h-2zm0-1.500c0-3 2.800-3 2.800-5 0-1-.7-1.700-1.800-1.700s-1.800.7-1.900 1.900H8C8.100 7.300 9.700 6 12 6s3.900 1.300 3.900 3.400c0 2.700-2.900 3.100-2.900 5.100z"/>',out:'<path d="M3 3h9v2H5v14h7v2H3zM15 7l6 5-6 5v-4H9v-2h6z"/>',flame:'<path fill-rule="evenodd" d="M13 1c.5 4-5 6-7 10.500C3.500 17 7 23 12 23s8.500-4 8-9c-.4-3.500-2.500-5-3-7.500-1.200 1-1.700 2-1.600 3.500C14 8 15.500 4 13 1zm-.8 11c2.500 2 3.300 3.700 3.300 5.500 0 2-1.500 3.500-3.500 3.500s-3.500-1.500-3.500-3.400c0-2.300 2.500-3.100 3.700-5.600z"/>',medal:'<path fill-rule="evenodd" d="M12 1a7.500 7.500 0 1 0 0 15 7.500 7.500 0 0 0 0-15zm0 3a4.500 4.500 0 1 1 0 9 4.500 4.500 0 0 1 0-9zM7 16.500l5 1.500 5-1.500V23l-5-2.500L7 23z"/>',clock:'<path fill-rule="evenodd" d="M12 1.500a10.500 10.500 0 1 0 0 21 10.500 10.500 0 0 0 0-21zM11 6h2v5.500l4 2.300-1 1.700-5-3z"/>',feather:'<path d="M21 2C12 2 6 7 5 15l-3 7h2l2.500-5C14 17 20 12 21 2zM8 14l7-7-5.500 8z"/>',shield:'<path fill-rule="evenodd" d="M12 1l9 3v7c0 6-3.500 10-9 12-5.500-2-9-6-9-12V4zm-1.200 15l6-6-1.500-1.500-4.500 4.500-2-2L7.300 12.500z"/>',star:'<path d="M12 1.500l3.200 6.800 7.300.9-5.400 5.100 1.400 7.300L12 18l-6.500 3.600 1.400-7.300L1.500 9.200l7.300-.9z"/>',coin:'<circle cx="12" cy="12" r="10"/>',pencil:'<path d="M16.500 2.500l5 5L8 21l-6 1 1-6z"/>',wand:'<path d="M3 19L14 8l2 2L5 21zM17 1l1 3 3 1-3 1-1 3-1-3-3-1 3-1zM20.500 10l.7 1.800 1.800.7-1.800.7-.7 1.800-.7-1.800-1.800-.7 1.800-.7zM9 2l.7 1.800 1.800.7-1.800.7L9 7l-.7-1.800-1.800-.7 1.800-.7z"/>',quote:'<path fill-rule="evenodd" d="M2 3h20v14h-9l-5 5v-5H2zm4 5v2h12V8zm0 4v2h8v-2z"/>',play:'<path d="M6 3l15 9-15 9z"/>'};
const ico=(n,c='')=>`<svg class="ic ${c}" viewBox="0 0 24 24" aria-hidden="true">${ICON[n]||''}</svg>`;
document.querySelectorAll('[data-ic]').forEach(e=>e.insertAdjacentHTML('afterbegin',ico(e.dataset.ic,e.dataset.icc||'')));
const wordsIn=t=>{t=String(t||'').trim();return t?t.split(/\s+/).length:0};
const myStories=()=>[...new Map([...cloud.filter(s=>me&&s.user_id===me.id),...stories].map(s=>[String(s.id),s])).values()].filter(canEdit);
const dayKey=(d=new Date())=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
const ago=t=>{const m=Math.max(0,Math.round((Date.now()-new Date(t))/6e4));return m<1?'Just now':m<60?m+'m ago':m<1440?Math.floor(m/60)+'h ago':m<2880?'Yesterday':Math.floor(m/1440)+'d ago'};

/* ---- One page, several views (hub, forums, account panels). Phone Back steps out of a view. ---- */
function showView(page,view,fromBack){
 const p=$(page);p.dataset.view=view;
 if(page==='community')p.classList.toggle('night',view==='tavern'||view==='forum');
 p.querySelectorAll(':scope>[data-v]').forEach(e=>{e.hidden=!e.dataset.v.split(' ').includes(view)});
 if(page==='settings'&&view==='home')renderAccount();
 if(!fromBack)history.pushState({storyVersePage:page,view},'',location.href);
 window.scrollTo(0,0);
}
const goBase=go;
go=function(page,fromBack=false){
 sideMenu(false);
 goBase(page,fromBack);
 const on=document.querySelector('.page.active')?.id;
 if(on==='community')showView('community',location.hash==='#suggestions'?'ideas':'home',true);
 if(on==='settings')showView('settings','home',true);
};
window.addEventListener('popstate',e=>{const s=e.state;if(s?.view&&$(s.storyVersePage)?.classList.contains('active'))showView(s.storyVersePage,s.view,true)});

/* ---- Menu that slides in from the left. Pull or tap the gold tab. On the Writing page it is in the three dots. ---- */
function sideMenu(open){
 const d=$('sideMenu'),was=d.classList.contains('on');open=open===undefined?!was:open;if(open===was)return;
 d.classList.toggle('on',open);d.inert=!open;$('sideShade').hidden=!open;$('sideAdmin').hidden=!isAdmin;$('sideLogout').hidden=!me;$('sideLogin').hidden=!!me;
 $('sideTab').setAttribute('aria-expanded',String(open));
 if(open){initAIProvider();wsDrawer();toggleWriterMenu(false);d.querySelector('.set button').focus({preventScroll:true})}
}
// Settings live here and nowhere else. Each one opens in place, one at a time.
function sideSetting(key,open=$('setBox_'+key).hidden){
 document.querySelectorAll('.side-box').forEach(b=>{const on=open&&b.id==='setBox_'+key;b.hidden=!on;$(b.id.replace('Box','Row')).setAttribute('aria-expanded',String(on))});
 if(open)$('setRow_'+key).scrollIntoView({block:'start'});
}
$('sideMenu').querySelector('.set').addEventListener('click',()=>sideMenu(false),true);
{let from=null;
 const drag=(el,dir)=>{el.addEventListener('pointerdown',e=>{from=e.clientX});el.addEventListener('pointermove',e=>{if(from!==null&&(e.clientX-from)*dir>24){from=null;sideMenu(dir>0)}});['pointerup','pointercancel'].forEach(t=>el.addEventListener(t,()=>{from=null}))};
 drag($('sideTab'),1);drag($('sideMenu'),-1);$('sideTab').addEventListener('click',()=>sideMenu(true));
 document.addEventListener('keydown',e=>{if(e.key==='Escape')sideMenu(false)});
}

/* ---- Writing days: kept on this phone only ---- */
const DAILY_GOAL=250;
let typedFrom=null,counted={text:'',n:0};
// The count after one letter is the count before the next, so a long story is counted once a letter, not twice.
const countBody=()=>{const text=$('storyBody').value;if(text!==counted.text)counted={text,n:wordsIn(text)};return counted.n};
$('storyBody').addEventListener('beforeinput',()=>{typedFrom=countBody()});
$('storyBody').addEventListener('input',e=>{
 if(!e.isTrusted||typedFrom===null)return;
 const d=load('sv_write_days',{}),k=dayKey(),diff=countBody()-typedFrom;typedFrom=null;
 d[k]=Math.max(0,(d[k]||0)+diff);store('sv_write_days',d);
});
function streak(){
 const d=load('sv_write_days',{}),t=new Date();let n=0;
 if(!(d[dayKey(t)]>0))t.setDate(t.getDate()-1);
 while(d[dayKey(t)]>0){n++;t.setDate(t.getDate()-1)}
 return {n,today:d[dayKey()]||0};
}
/* ---- Collaboration Hub ---- */
// The forum buttons sit on the hub itself. Join opens the co-writing forum, where people say what help they need.
async function openForums(join){
 if(!$('community').classList.contains('active'))go('community');
 // Load the room list before opening the Tavern if it has not arrived yet.
 if(!collaborationForums.length)await loadCollaboration();
 const f=join&&collaborationForums.find(x=>x.slug==='co-writing');if(f){openForum(f.id);return}
 if(join){showToast('The co-writing room is not available right now.');return}
 showView('community','tavern');
}
function openSuggestion(){
 const back=document.createElement('div');back.className='story-menu-backdrop';
 back.innerHTML='<div class="story-menu" role="dialog" aria-modal="true" aria-label="Add a suggestion"><h3>Improve Storyvs</h3><p>What should we add or fix?</p><textarea class="field" id="appSuggestion" rows="4" aria-label="Your suggestion"></textarea><p>Saved on this phone for now. Sending it to the Storyvs team is coming soon.</p><button type="button" data-ok>Save suggestion</button><button type="button" data-no>Cancel</button></div>';
 back.addEventListener('click',e=>{if(e.target===back||e.target.dataset.no!==undefined)back.remove();if(e.target.dataset.ok!==undefined){const v=$('appSuggestion').value.trim();if(!v){showToast('Write your suggestion first.');return}store('sv_app_suggestions',[{text:v,at:Date.now()},...load('sv_app_suggestions',[])]);back.remove();showToast('Suggestion saved on this phone.')}});
 document.body.append(back);$('appSuggestion').focus();
}

/* ---- Account ---- */
function renderHeader(){const n=$('displayName').value.trim()||(me?myName():'Guest');$('hdName').textContent=n;$('coinCount').classList.toggle('on',!!me)}
function renderAccount(){
 renderHeader();$('acHello').textContent=me?'Welcome back, '+$('hdName').textContent:'Welcome to Storyvs';const mine=myStories(),st=streak(),tw=mine.reduce((n,s)=>n+wordsIn(s.editedBody||s.body),0),pc=Math.min(100,Math.round(st.today/DAILY_GOAL*100));
 $('stStories').textContent=mine.length;$('stWords').textContent=tw.toLocaleString();
 $('acStreak').innerHTML=`${ico('flame')}<div><b>${st.n} ${st.n===1?'day':'days'}</b><p>${st.today?'Keep it going!':st.n?'Write today to keep it going.':'Write today to start a streak.'}</p><div class="bar f"><i style="width:${pc}%"></i></div><p class="small">Today: ${st.today} of ${DAILY_GOAL} words · ${pc}%</p></div>`;
}
const soon=what=>showToast(what+' is coming soon.');
const saveProfileBase=saveProfile;saveProfile=async function(){await saveProfileBase();renderHeader()};
const renderAcctBase=renderAcct;renderAcct=function(){renderAcctBase();renderHeader();renderAccount()};

/* ---- Writing page ---- */
const histBase=refreshHistory;refreshHistory=function(){histBase();$('fmUndo').disabled=$('editorUndo').disabled;$('fmRedo').disabled=$('editorRedo').disabled};refreshHistory();
// Keep the phone keyboard up and the highlight in place when a bar button is tapped.
document.querySelector('.dock').addEventListener('pointerdown',e=>{if(e.target.closest('.fmt button'))e.preventDefault()});
document.querySelector('.dock').addEventListener('mousedown',e=>{if(e.target.closest('.fmt button'))e.preventDefault()});
function replaceRange(a,b,text,selA,selB){
 const ta=$('storyBody'),before=ta.value,top=ta.scrollTop;ta.value=before.slice(0,a)+text+before.slice(b);recordEdit('storyBody',before,ta.value);
 ta.dispatchEvent(new Event('input',{bubbles:true}));ta.focus({preventScroll:true});ta.setSelectionRange(selA,selB);ta.scrollTop=top; // stay where the writer was looking
}
// Bold, italic and underline are saved as **, * and __ around each sentence, and drawn properly in the reader.
function formatText(mark){
 const ta=$('storyBody');let a=ta.selectionStart,b=ta.selectionEnd;while(a<b&&/\s/.test(ta.value[a]))a++;while(b>a&&/\s/.test(ta.value[b-1]))b--;
 if(a===b){showToast('Highlight some words first.');return}
 const t=ta.value.slice(a,b),lead=(t.match(/^\*+/)||[''])[0].length;
 const has=mark==='**'?lead>=2:mark==='*'?lead%2===1:t.startsWith('__');
 const wrap=x=>x.replace(/^(\s*)([^]*?)(\s*)$/,(_,l,m,r)=>m?l+mark+m+mark+r:l+r);
 const out=!has?t.split(/(\n+)/).map(p=>splitAiSentences(p).map(wrap).join('')||p).join('')
  :mark==='__'?t.replace(/__/g,''):t.replace(/\*+/g,m=>'*'.repeat(Math.max(0,m.length-(mark==='**'?(m.length>1?2:0):m.length%2))));
 replaceRange(a,b,out,a,a+out.length);
}
// Is the typing place on the part of the page that shows? A copy of the text in the same box says how far down it is.
function caretInView(){
 const ta=$('storyBody');if(document.activeElement!==ta)return false;
 const css=getComputedStyle(ta),copy=document.createElement('div');
 for(const k of ['boxSizing','fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','textIndent','textAlign','paddingTop','paddingRight','paddingLeft'])copy.style[k]=css[k];
 copy.style.cssText+=';position:absolute;visibility:hidden;left:0;top:0;white-space:pre-wrap;overflow-wrap:break-word;width:'+ta.clientWidth+'px';
 copy.textContent=ta.value.slice(0,ta.selectionStart);const mark=copy.appendChild(document.createElement('span'));mark.textContent='|';
 document.body.append(copy);const y=mark.offsetTop-ta.scrollTop,line=mark.offsetHeight;copy.remove();
 return y>-line&&y<ta.clientHeight;
}
function listText(){
 // Never add a dot to a part of the story that can't be seen.
 if($('storyBody').selectionStart===$('storyBody').selectionEnd&&!caretInView()){showToast('Tap the line you want as a list, then tap this button.');return}
 const ta=$('storyBody'),v=ta.value,a=v.lastIndexOf('\n',ta.selectionStart-1)+1;let b=v.indexOf('\n',ta.selectionEnd);if(b<0)b=v.length;
 const L=v.slice(a,b).split('\n'),on=L.filter(x=>x.trim()).every(x=>x.startsWith('• '))&&L.some(x=>x.trim());
 const out=L.map(x=>on?x.replace(/^• /,''):x.trim()||L.length===1?'• '+x:x).join('\n');replaceRange(a,b,out,a+out.length,a+out.length);
 showToast(on?'The list dots are off.':'List dots added. Tap again to take them off.');
}
const alignBox=()=>$($('formatLayout').value==='Printed book'?'formatPrintAlignment':'formatScreenAlignment');
function alignText(){const s=alignBox();s.value=s.value==='Justified'?'Left':'Justified';s.dispatchEvent(new Event('change',{bubbles:true}));showAlign();showToast(s.value==='Justified'?'Page lined up on both sides.':'Page lined up on the left.')}
function showAlign(){const j=alignBox().value==='Justified';$('fmAlign').setAttribute('aria-pressed',String(j));$('fmAlign').querySelector('path').setAttribute('d',j?'M3 5h18M3 10h18M3 15h18M3 20h18':'M3 5h18M3 10h11M3 15h18M3 20h8');$('storyBody').style.textAlign=j?'justify':'left'}
$('formatLayout').addEventListener('change',showAlign);
const planBase=writeStoryPlan;writeStoryPlan=function(p){planBase(p);showAlign()};
const drawMarks=h=>h.replace(/\*\*([^*]+(?:\*[^*]+\*[^*]*)*)\*\*/g,'<b>$1</b>').replace(/\*([^*\s](?:[^*]*[^*\s])?)\*/g,'<i>$1</i>').replace(/__([^_]+)__/g,'<u>$1</u>');
const plainMarks=t=>t.replace(/\*\*([^*]+(?:\*[^*]+\*[^*]*)*)\*\*/g,'$1').replace(/\*([^*\s](?:[^*]*[^*\s])?)\*/g,'$1').replace(/__([^_]+)__/g,'$1');
const readerBase=buildReader;buildReader=function(s){readerBase(s);const f=s.plan?.format||{},b=$('readBody');b.classList.toggle('book-page',f.layout!=='Plain page');b.style.fontFamily=MANUSCRIPT_FONTS[f.font]||'';b.style.fontSize=f.screenSize?f.screenSize+'px':'';document.querySelectorAll('#readBody span').forEach(e=>{e.innerHTML=drawMarks(e.innerHTML)});chunks=chunks.map(plainMarks)};
const splitBase=splitSentences;const readDraftBase=readDraftAloud;
readDraftAloud=function(){const was=splitSentences;splitSentences=t=>splitBase(plainMarks(t));try{readDraftBase()}finally{splitSentences=was}};

renderHeader();showAlign();
