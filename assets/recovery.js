// Recovery bin: a deleted story and its saved versions can be brought back for 30 days.
// Account stories are kept by the database (sv_recovery_list, sv_restore_story). Stories saved only on this
// phone are kept on this phone. If the database has no bin yet, deleting says plainly that it is final.
(()=>{
const DAYS=30,KEY='sv_deleted_stories';
let serverBin=null,serverItems=[],serverError='',asked=0,open=false;
const phoneItems=()=>{
 const all=load(KEY,[]),kept=(Array.isArray(all)?all:[]).filter(x=>x?.story&&Date.parse(x.expiresAt)>Date.now());
 if(kept.length!==all.length)store(KEY,kept);
 return kept;
};
const wordsOf=t=>(String(t||'').match(/\S+/g)||[]).length;
const daysLeft=t=>{const n=Math.max(1,Math.ceil((Date.parse(t)-Date.now())/864e5));return n+(n===1?' day':' days')+' left'};
function ask(title,text,yes,no){
 return new Promise(done=>{
  const back=document.createElement('div');back.className='story-menu-backdrop';
  back.innerHTML='<div class="story-menu" role="alertdialog" aria-modal="true"><h3></h3><p></p><button type="button" data-no></button><button type="button" class="danger" data-yes></button></div>';
  const [h,p,n,y]=['h3','p','[data-no]','[data-yes]'].map(q=>back.querySelector(q));
  h.textContent=title;p.textContent=text;n.textContent=no;y.textContent=yes;
  const end=v=>{back.remove();removeEventListener('keydown',esc);done(v)},esc=e=>{if(e.key==='Escape')end(false)};
  back.addEventListener('click',e=>{if(e.target===y)end(true);else if(e.target===n||e.target===back)end(false)});
  addEventListener('keydown',esc);document.body.append(back);n.focus();
 });
}
async function refresh(){
 const turn=++asked,who=me?.id;
 if(!sb||!who){serverBin=null;serverItems=[];serverError='';draw();return}
 let r;try{r=await sb.rpc('sv_recovery_list')}catch(e){r={error:e}}
 if(turn!==asked||me?.id!==who)return;
 serverError='';
 if(!r.error){serverBin=true;serverItems=r.data||[]}
 else{
  serverItems=[];
  if(r.error.code==='PGRST202'||r.error.code==='42883')serverBin=false;
  else{serverBin=null;serverError='Your account’s deleted stories could not load. Check your connection.'}
 }
 draw();
}
// This phone's own copies of a story that was deleted, so nothing can bring it back.
function forgetCopies(id,which){
 saveQueue.delete(id);const drafts=load('sv_story_drafts',{});let changed=false;
 for(const k of Object.keys(drafts))if((k===id||k.startsWith('recovery-'+id+'-'))&&which(drafts[k])){delete drafts[k];changed=true}
 if(changed)store('sv_story_drafts',drafts);
}
async function removeStory(id,after){
 const s=findStory(id);if(!s)return;
 if(!canEdit(s)){showToast('Only the story owner can delete this story.');return}
 const name='“'+(s.title||'Untitled story')+'”';let keep=true;
 if(s.cloud){
  if(!sb||!me||s.user_id!==me.id){showToast('Only the story owner can delete this story.');return}
  await refresh();
  if(serverBin===null){showToast('Could not reach your Recovery bin, so nothing was deleted. Try again.');return}
  keep=serverBin;
 }
 if(!await ask('Delete '+name+'?',keep?'It goes to your Recovery bin with its saved versions. You can bring it back for '+DAYS+' days.':'This also deletes its saved versions. This cannot be undone.',keep?'Yes, move it to the bin':'Yes, delete it for good','Keep it'))return;
 try{
  if(s.cloud){
   const {error}=await sb.from('stories').delete().eq('id',s.dbId).eq('user_id',me.id);if(error)throw error;
   cloud=cloud.filter(x=>String(x.id)!==String(s.id));forgetCopies(String(s.id),x=>x.synced||x.body===s.cloudText);
  }else{
   const now=Date.now(),vkey='sv_story_versions_'+String(s.id),at=new Date(now).toISOString();
   store(KEY,[{story:s,versions:load(vkey,[]),deletedAt:at,expiresAt:new Date(now+DAYS*864e5).toISOString()},...phoneItems()]);
   // A full phone can refuse the copy. Never remove the only one without saying so.
   if(!phoneItems().some(x=>String(x.story.id)===String(s.id)&&x.deletedAt===at)){
    keep=false;
    if(!await ask('No room to keep a copy',name+' does not fit in the Recovery bin on this phone. Delete it for good?','Yes, delete it for good','Keep it'))return;
   }
   stories=stories.filter(x=>String(x.id)!==String(s.id));store('sv_stories',stories);
   try{localStorage.removeItem(vkey)}catch(_){}
  }
  store('sv_library_selected',selectedLibraryIds().filter(x=>x!==String(s.id)));
  if(String(editingId)===String(s.id))clearEditor();
  after?.(s);renderStories();showToast(keep?'Moved to your Recovery bin.':'Story deleted.');refresh();
 }catch(e){showToast('Could not delete: '+(e.message||'try again.'))}
}
async function restore(from,id){
 try{
  if(from==='account'){
   const {error}=await sb.rpc('sv_restore_story',{p_story_id:Number(id)});if(error)throw error;
   await loadCloud();
  }else{
   const items=phoneItems(),x=items.find(i=>String(i.story.id)===id);if(!x)throw new Error('It is no longer in the bin.');
   if(!stories.some(s=>String(s.id)===id)){stories.unshift(x.story);store('sv_stories',stories)}
   if(!load('sv_stories',[]).some(s=>String(s.id)===id)){stories=stories.filter(s=>String(s.id)!==id);throw new Error('There is no room on this phone. The copy is still in the bin.')}
   if(x.versions?.length)store('sv_story_versions_'+id,x.versions);
   store(KEY,items.filter(i=>i!==x));
  }
  renderStories();showToast('Your story is back in the Library'+(from==='account'?', set to private.':'.'));
 }catch(e){showToast('Could not bring it back: '+(e.message||'try again.'))}
 refresh();
}
async function forGood(from,id,title){
 if(!await ask('Delete “'+title+'” for good?','This removes it and its saved versions now. This cannot be undone.','Yes, delete it for good','Keep it in the bin'))return;
 try{
  if(from==='account'){const {error}=await sb.rpc('sv_delete_story_for_good',{p_story_id:Number(id)});if(error)throw error;forgetCopies('db'+id,()=>true)}
  else store(KEY,phoneItems().filter(i=>String(i.story.id)!==id));
  showToast('Deleted for good.');
 }catch(e){showToast('Could not delete: '+(e.message||'try again.'))}
 refresh();
}
const box=document.createElement('section');box.id='recoveryBin';box.className='card';box.style.cssText='padding:14px;margin-top:16px;scroll-margin-top:16px';
box.innerHTML='<button type="button" class="btn secondary" id="recoveryToggle" aria-expanded="false" aria-controls="recoveryBody" style="width:100%"></button><div id="recoveryBody" hidden><p class="small" id="recoveryNote" style="margin:12px 0"></p><div id="recoveryList"></div></div>';
$('storyList').after(box);
// The bin sits at the very bottom, so its stories open below the edge of the screen. Move the page to them,
// and once more when the account's list arrives, unless the reader has scrolled or closed it meanwhile.
const showBin=()=>{box.scrollIntoView({block:'start'});return scrollY};
$('recoveryToggle').onclick=async()=>{open=!open;draw();if(!open)return;const at=showBin();await refresh();if(open&&Math.abs(scrollY-at)<2)showBin()};
function row(from,id,title,genre,words,versions,expires){
 const el=document.createElement('div');el.className='recovery-row';el.style.cssText='padding:12px 0;border-top:1px solid #ffffff22';
 el.innerHTML='<b></b><div class="small" style="margin:4px 0 10px"></div><div style="display:flex;gap:10px;flex-wrap:wrap"><button type="button" class="btn">Bring it back</button><button type="button" class="btn ghost">Delete for good</button></div>';
 el.querySelector('b').textContent=title;
 el.querySelector('.small').textContent=[genre||'Other',words.toLocaleString()+' words',versions+(versions===1?' saved version':' saved versions'),daysLeft(expires)].join(' · ');
 const [back,gone]=el.querySelectorAll('button');
 const once=fn=>async()=>{back.disabled=gone.disabled=true;try{await fn()}finally{back.disabled=gone.disabled=false}};
 back.onclick=once(()=>restore(from,id));gone.onclick=once(()=>forGood(from,id,title));
 return el;
}
function draw(){
 const phone=phoneItems(),n=phone.length+serverItems.length;
 $('recoveryToggle').textContent='Recovery bin'+(n?' ('+n+')':'');$('recoveryToggle').setAttribute('aria-expanded',String(open));$('recoveryBody').hidden=!open;
 const rows=[...serverItems.map(x=>({at:x.deleted_at,el:row('account',String(x.story_id),x.title||'Untitled story',x.genre,x.words,x.versions,x.expires_at)})),
  ...phone.map(x=>({at:x.deletedAt,el:row('phone',String(x.story.id),x.story.title||'Untitled story',x.story.genre,wordsOf(x.story.editedBody||x.story.body),(x.versions||[]).length,x.expiresAt)}))]
  .sort((a,b)=>Date.parse(b.at)-Date.parse(a.at)).map(x=>x.el);
 $('recoveryNote').textContent=me&&serverBin===false?'Only stories saved on this phone come here, for '+DAYS+' days. Deleting a story from your account is still final.':'Deleted stories stay here for '+DAYS+' days with their saved versions.';
 const say=t=>{const p=document.createElement('p');p.className='small';p.textContent=t;return p};
 if(serverError)rows.unshift(say(serverError));else if(!rows.length)rows.push(say('Nothing here.'));
 $('recoveryList').replaceChildren(...rows);
}
deleteStoryFromMenu=async()=>{
 const id=contextStoryId;closeStoryMenu();
 await removeStory(id,s=>{if(String(currentId)===String(s.id)){stopReading();go('stories')}});
};
const menuAction=storyMenuAction;
storyMenuAction=async(action,...rest)=>{
 if(action!=='delete')return menuAction(action,...rest);
 const id=storyMenuId;closeStoryMenu();await removeStory(id);
};
const cloudLoaded=loadCloud;loadCloud=async(...a)=>{const r=await cloudLoaded(...a);refresh();return r};
draw();refresh();
})();
