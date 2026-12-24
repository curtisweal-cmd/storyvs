// The Writing page's story strip and Saved button, kept in step with the open story.
{
const stripSync=()=>{
 const text=$('chapterTitle').value.trim()||'Chapter 1',m=text.match(/^(chapter\s+[\w-]+)\s*[:.|\-–—]*\s*(.*)$/i),genre=$('storyGenre').value||'Fantasy';
 $('stripCh').textContent=m?m[1]:text;$('stripName').textContent=m?m[2]:'';
 if(!$('stripName').textContent)$('wsChapters').textContent=$('wsChapters').textContent.replace(/^ · /,'');
 // The strip carries the number, so the page heading shows the name alone. Tapping it edits the whole line.
 const name=m&&m[2]||text;$('pageName').textContent=name;$('pageName').className=name.length>34?'longer':name.length>17?'long':'';
 $('stripGenre').textContent=genre;
 const art=coverArt(genre,editingId??'new');if($('stripArt').getAttribute('src')!==art)$('stripArt').src=art;
};
// Long titles shrink to fit the strip before they are cut short.
const fit=(el,size,least)=>{if(!el.clientWidth)return;do el.style.setProperty('--fit',size+'px');while(el.scrollWidth>el.clientWidth&&(size-=.5)>=least)};
const fitStrip=()=>{fit($('storyTitle'),14.5,11);fit($('stripName').parentElement,12.5,10);fit($('stripCh'),14.5,11)};
new ResizeObserver(fitStrip).observe(document.querySelector('.strip'));document.fonts?.ready.then(fitStrip);
const stripBase=refreshWriteStrip;refreshWriteStrip=function(words){stripBase(words);stripSync();fitStrip()};
for(const [id,ev] of [['chapterTitle','input'],['storyGenre','change']])$(id).addEventListener(ev,()=>refreshWriteStrip());
const savedNow=()=>{
 const t=$('autosaveStatus').textContent,state=/not sent|pending|could not|failed|error/i.test(t)?'warn':/saving…/i.test(t)?'busy':'ok';
 $('hdSave').dataset.state=state;$('hdSave').querySelector('span').textContent={ok:'Saved',busy:'Saving…',warn:'Not sent'}[state];
};
new MutationObserver(savedNow).observe($('autosaveStatus'),{childList:true,characterData:true,subtree:true});
refreshWriteStrip();savedNow();
}
// The three dots on the Writing page: things to do with the open story.
function storyDots(){
 const back=document.createElement('div'),live=$('storyPublish').checked;back.className='story-menu-backdrop';
 const item=(act,label)=>'<button type="button" class="wide" data-act="'+act+'">'+label+'</button>';
 back.innerHTML='<div class="story-menu" role="dialog" aria-modal="true" aria-label="Story menu"><h3>'+escapeHtml($('storyTitle').value.trim()||'New story')+'</h3><p>'+(live?'Published. Anyone can read it in the Library.':'Private. Only you can see it.')+'</p><div class="story-menu-grid">'+item('publish',live?'Make it private again':'Publish to everyone')+item('save',$('saveBtn').textContent)+item('app','Go to another page')+item('close','Close')+'</div></div>';
 back.addEventListener('click',async e=>{
  const act=e.target.dataset.act;if(e.target!==back&&!act)return;back.remove();
  if(act==='save')saveStory();
  if(act==='app')sideMenu(true);
  if(act==='publish'){
   if(!sb||!me){showToast(sb?'Log in to publish a story.':'Connect to the internet to publish.');if(sb)openCredits();return}
   if(!live&&!await askYes('Publish to everyone?','Anyone can read this story in the Library. You can make it private again here.','Yes, publish it','Not yet'))return;
   $('storyPublish').checked=!live;saveStory();
  }
 });
 document.body.append(back);back.querySelector('button').focus({preventScroll:true});
}
