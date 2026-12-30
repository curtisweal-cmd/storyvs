// Opens Storyvs where it was left. Android closes the app soon after it is put away, and it used to come back on Home
// with half-filled boxes empty. The story itself is saved by index.html; this keeps the screen, the spot and the boxes.
(()=>{
const PLACE='sv_place',BOXES='sv_boxes',HOURS=12,at=k=>load(k,null);
const LATE=['bots','live','admin','templates','matrix']; // Owner screens. They open only once the owner is known.
const KEEP=['forgeName','forgeRace','forgeClass','forgeBg','ideaText','collabPostTitle','collabPostBody','artTitle','cmpTask'];
const write=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
let ready=false;
function save(){
 if(!ready)return;
 const p=document.querySelector('.page.active');if(!p)return;
 const b=$('storyBody'),w=p.id==='write';
 write(PLACE,{page:p.id,view:p.dataset.view||'',story:p.id==='read'?currentId:w?editingId:null,y:Math.round(scrollY),
  caret:w?b.selectionStart:0,top:w?b.scrollTop:0,length:w?b.value.length:0,when:Date.now()});
 const boxes={};KEEP.forEach(i=>{const v=$(i)?.value;if(v)boxes[i]=v});
 const forge=window.svForge?.get();if(forge)boxes.forge=forge;
 write(BOXES,boxes);
}
function fill(){
 const boxes=at(BOXES)||{};
 KEEP.forEach(i=>{const el=$(i);if(el&&!el.value&&typeof boxes[i]==='string')el.value=boxes[i]});
 if(boxes.forge)window.svForge?.set(boxes.forge);
}
async function back(){
 const p=at(PLACE);let touched=false;
 const touch=()=>{touched=true};['pointerdown','keydown'].forEach(e=>addEventListener(e,touch,{capture:true,once:true}));
 const until=async ok=>{for(let i=0;i<60&&!touched;i++){if(ok())return true;await new Promise(r=>setTimeout(r,200))}return false};
 // The link in the "ready" text. The page opens once the owner is known, and for nobody else.
 if(/[?&]page=bots\b/.test(location.search)){if(await until(()=>isAdmin))go('bots');return}
 if(!p||!$(p.page)?.classList.contains('page')||Date.now()-p.when>HOURS*36e5)return;
 if(/[?&](page|story|move|membership|credits)=|#./.test(location.search+location.hash))return; // A link asked for its own page.
 if(LATE.includes(p.page)&&!await until(()=>isAdmin))return;
 if(p.page==='read'){if(!await until(()=>findStory(p.story)))return;openStory(p.story)}
 else if(p.page!=='home'&&document.querySelector('.page.active')?.id!==p.page)go(p.page);
 if(p.view&&p.view!=='home'&&$(p.page).dataset.view!==p.view)showView(p.page,p.view);
 if(p.page==='write'){
  const b=$('storyBody');
  if(!await until(()=>String(editingId)===String(p.story)&&b.value.length===p.length))return;
  b.setSelectionRange(p.caret,p.caret);b.scrollTop=p.top;
 }
 // The page can still be filling in, so wait until it is long enough to hold the spot.
 if(p.y&&await until(()=>document.documentElement.scrollHeight>=p.y+innerHeight))scrollTo(0,p.y);
}
function start(){
 fill();const kept=back();
 Promise.race([kept,new Promise(r=>setTimeout(r,12500))]).catch(e=>console.warn('Keeping your place:',e)).then(()=>{ready=true});
 ['pointerdown','keydown'].forEach(e=>addEventListener(e,()=>{ready=true},{capture:true,once:true}));
 let t=0;const soon=()=>{clearTimeout(t);t=setTimeout(save,500)};
 ['input','click','scroll'].forEach(e=>document.addEventListener(e,soon,{capture:true,passive:true}));
 document.addEventListener('visibilitychange',()=>{if(document.hidden)save()});addEventListener('pagehide',save);
 // On a shared phone the next person must not find these.
 document.addEventListener('click',e=>{if(!e.target.closest?.('[data-logout]'))return;KEEP.forEach(i=>{if($(i))$(i).value=''});window.svForge?.set(null);localStorage.removeItem(BOXES)});
}
const later=()=>setTimeout(start,50);
if(document.readyState==='complete')later();else addEventListener('load',later);
})();
