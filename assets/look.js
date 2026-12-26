// The Writing page's story strip and Saved button, kept in step with the open story.
{
const stripSync=()=>{
 const title=$('storyTitle').value.trim(),first=$('chapterTitle').value.trim(),genre=$('storyGenre').value||'Fantasy';
 // The page is headed by the story's title. A first chapter with a name of its own keeps it on a small line below.
 const name=title||'Name your story',page=$('pageTitle');$('pageName').textContent=name;$('pageName').className=(name.length>34?'longer':name.length>17?'long':'')+(title?'':' none');
 if(document.activeElement!==page)page.value=$('storyTitle').value;
 if(document.activeElement!==$('chapterTitle'))$('chapterTitle').hidden=!first||/^chapter\s+[\w-]+\W*$/i.test(first);
 $('stripGenre').textContent=genre;
 const art=coverArt(genre,editingId??'new');if($('stripArt').getAttribute('src')!==art)$('stripArt').src=art;
};
// Long titles shrink to fit the strip before they are cut short.
const fit=(el,size,least)=>{if(!el.clientWidth)return;do el.style.setProperty('--fit',size+'px');while(el.scrollWidth>el.clientWidth&&(size-=.5)>=least)};
// An iPhone zooms the page when a box with text under 16px is tapped, so there the title stays at 16.
const iPhone=!!window.CSS?.supports?.('-webkit-touch-callout','none');
const fitStrip=()=>{fit($('storyTitle'),iPhone?16:14.5,iPhone?16:11)};
new ResizeObserver(fitStrip).observe(document.querySelector('.strip'));document.fonts?.ready.then(fitStrip);
const stripBase=refreshWriteStrip;refreshWriteStrip=function(words){stripBase(words);stripSync();fitStrip();savedNow()};
for(const [id,ev] of [['chapterTitle','input'],['storyGenre','change']])$(id).addEventListener(ev,()=>refreshWriteStrip());
const savedNow=()=>{
 const t=$('autosaveStatus').textContent,state=/not sent|pending|could not|failed|error/i.test(t)?'warn':/saving…/i.test(t)?'busy':editingId===null&&!$('storyBody').value.trim()&&!$('storyTitle').value.trim()?'empty':!me&&authChecked&&hasWriting(captureWritingSnapshot())?'phone':'ok';
 $('hdSave').dataset.state=state;$('hdSave').querySelector('span').textContent={ok:'Saved',busy:'Saving…',warn:'Not sent',empty:'Empty',phone:'On phone'}[state];
};
new MutationObserver(savedNow).observe($('autosaveStatus'),{childList:true,characterData:true,subtree:true});
refreshWriteStrip();savedNow();
// The heights of the top strip and the bottom bar change with the phone's letter size, so the Writing page is told the real ones.
const bars=()=>{for(const [name,el] of [['--head-h',document.querySelector('header')],['--nav-h',document.querySelector('.nav')]])if(el.offsetHeight)document.documentElement.style.setProperty(name,el.offsetHeight+'px')};
const barsWatch=new ResizeObserver(bars);barsWatch.observe(document.querySelector('header'));barsWatch.observe(document.querySelector('.nav'));bars();
}
// The three dots on the Writing page: things to do with the open story.
function storyDots(){
 const back=document.createElement('div'),live=$('storyPublish').checked;back.className='story-menu-backdrop';
 const item=(act,label)=>'<button type="button" class="wide" data-act="'+act+'">'+label+'</button>';
 back.innerHTML='<div class="story-menu" role="dialog" aria-modal="true" aria-label="Story menu"><h3>'+escapeHtml($('storyTitle').value.trim()||'New story')+'</h3><p>'+(live?'Published. Anyone can read it in the Library.':'Private. Only you can see it.')+'</p><div class="story-menu-grid">'+item('publish',live?'Make it private again':'Publish to everyone')+item('save',$('saveBtn').textContent)+item('chapters','Auto chapters')+item('app','Go to another page')+item('close','Close')+'</div></div>';
 back.addEventListener('click',async e=>{
  const act=e.target.dataset.act;if(e.target!==back&&!act)return;back.remove();
  if(act==='save')saveStory();
  if(act==='app')sideMenu(true);
  if(act==='chapters')autoChapters();
  if(act==='publish'){
   if(!sb||!me){showToast(sb?'Log in to publish a story.':'Connect to the internet to publish.');if(sb)openCredits();return}
   if(!live&&!await askYes('Publish to everyone?','Anyone can read this story in the Library. You can make it private again here.','Yes, publish it','Not yet'))return;
   $('storyPublish').checked=!live;saveStory();
  }
 });
 document.body.append(back);back.querySelector('button').focus({preventScroll:true});
}
