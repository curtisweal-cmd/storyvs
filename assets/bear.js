// Boss Bear, for the owner only: a round button above the Owl's. Tell the Bear what to write, and the Bear writes it.
// The words are only shown until the owner taps a button. They count in the same daily and monthly limits as the bots.
(()=>{
const make=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text)e.textContent=text;return e};
const PARTS=4; // A whole chapter comes in this many pieces, because the server writes about 700 words at a time.
const bear=make('button','as-bubble bear','🐻');bear.type='button';bear.id='bearBubble';bear.setAttribute('aria-label','Open Boss Bear');document.body.append(bear);
const menu=make('div','writer-float-menu bear-help');menu.id='bearMenu';menu.style.display='none';menu.setAttribute('role','dialog');menu.setAttribute('aria-label','Boss Bear');
menu.innerHTML='<div class="assistant-top"><div class="assistant-head"><div><strong>🐻 Boss Bear</strong><div class="small" id="bearFor"></div></div><button class="assistant-close" type="button" id="bearShut">Minimize</button></div></div>'+
'<div class="assistant-chat"><div class="chat-log" id="bearLog" role="log" aria-label="What Boss Bear wrote"></div><div class="chat-ask"><textarea class="field" id="bearText" rows="3" maxlength="1000" aria-label="What should Boss Bear write?" placeholder="Tell me what to write"></textarea></div></div>'+
'<div class="assistant-page active"><button class="assistant-action" type="button" data-bear="short"><span>Short piece · 1 credit</span></button><button class="assistant-action" type="button" data-bear="chapter"><span>Whole chapter · '+(PARTS+1)+' credits</span></button><button class="assistant-action" type="button" data-bear="book"><span>Write in a bot book</span></button></div>';
document.body.append(menu);
const log=$('bearLog'),box=$('bearText');
const line=(cls,text)=>{const e=make('div',cls,text);log.append(e);log.hidden=false;log.scrollTop=e.offsetTop-log.offsetTop-4;return e};
line('theirs','I agree or disagree with where the Owl takes each story. I can also write for you. Tell me what you want.');
const show=on=>{
 if(on){if(isAdmin!==true)return;toggleWriterMenu(false);document.querySelectorAll('.bot-help').forEach(m=>{m.style.display='none'});const t=$('storyTitle').value.trim(),has=$('storyBody').value.trim();$('bearFor').textContent=has?'For '+(t||'the story you have open'):'No story is open, so this starts a new one'}
 menu.style.display=on?'block':'none';if(!on&&menu.contains(document.activeElement))document.activeElement.blur();
};
bear.onclick=()=>show(true);$('bearShut').onclick=()=>show(false);
const owner=()=>{const yes=isAdmin===true;document.body.classList.toggle('is-owner',yes);if(!yes)show(false)};
const checkBase=checkAdmin;checkAdmin=async function(){try{return await checkBase()}finally{owner()}};
const goBase=go;go=function(...a){show(false);goBase(...a);owner()};
sb?.auth.onAuthStateChange(()=>setTimeout(owner,0));owner();

function offer(text,by,from){
 const card=line('change bear-piece','');card.append(make('b','','Boss Bear wrote this'));if(by!=='glm')card.append(make('p','small','Boss Bear was busy or out of money for now, so another AI wrote all or part of it.'));
 for(const p of text.split(/\n{2,}/))card.append(make('p','',p));
 const add=make('button','btn','Add to my story'),copy=make('button','btn secondary','Copy');add.type=copy.type='button';card.append(add,copy);
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(text);showToast('Copied.')}catch(e){showToast('Your phone did not let me copy. Hold your finger on the words instead.')}};
 add.onclick=()=>{
  const ta=$('storyBody');
  if(ta.readOnly||aiWorking){showToast('The AI is still working on your story.');return}
  if(from.open!==storyOpens&&String(from.id)!==String(editingId)){showToast('You opened another story, so nothing was added. Copy still works.');return}
  if(!$('write').classList.contains('active'))go('write');
  keepBeforeAI();addAiText(ta.value,text);picked=null;activeEditId='storyBody';refreshHistory();autosaveWorkingText().catch(e=>console.warn('Post-Bear autosave:',e));
  add.disabled=true;add.dataset.used='1';add.textContent='Added';show(false);showToast('Added to the end of your story. Tap Undo to take it back.');
 };
 log.scrollTop=card.offsetTop-log.offsetTop-4;return card;
}
async function write(parts){
 const want=box.value.trim();if(!want){showToast('Tell Boss Bear what to write first.');box.focus();return}
 if(!aiReady())return;
 const from={open:storyOpens,id:editingId},about=currentStoryContext(),start=about.manuscript||'',mine=line('mine',want),wait=line('theirs','Writing…'),got=[];let by='glm',bad=null;
 box.value='';box.blur();const busy=on=>{aiBusy(on?'Boss Bear is writing…':'');menu.querySelectorAll('.assistant-action').forEach(b=>{b.disabled=on})};busy(true);
 try{
  for(let i=1;i<=parts;i++){
   if(parts>1)wait.textContent='Writing part '+i+' of '+parts+'…';
   const story=[start,...got].filter(s=>s.trim()).join('\n\n');
   const ask='THE AUTHOR ASKS YOU TO WRITE THIS: '+want+'\n'+(parts===1?'Write it as one finished piece.':'This is one new chapter, written in '+parts+' parts. Write part '+i+' only.'+(i===1?' Open the chapter with a strong hook.':' Go on from the last sentence.')+(i<parts?' Do not end the chapter yet.':' End the chapter now, on a hook that makes the reader want the next one.'))+' Return only the story text.';
   const text=await askAI({about:{...about,manuscript:story},writer:'bear',ask,words:700,...(story.trim()?{mode:'assist',action:'continue',section:'Entire manuscript',content:story.slice(-6000)}:{mode:'write'})});
   if(askAI.by!=='glm')by=askAI.by;got.push(text);
  }
 }catch(e){bad=e}
 const text=got.join('\n\n');busy(false);
 if(!text){wait.remove();mine.remove();box.value=want;aiFailed(bad);return}
 wait.remove();offer(text,by,from);
 if(bad){line('theirs','I stopped after '+got.length+' of '+parts+' parts. '+(bad.message||''));return}
 if(parts===1)return;
 // Someone other than the Bear reads the Bear's chapter: the Owl.
 const check=line('theirs','The Owl is checking it…');log.scrollTop=0;log.scrollTop=log.scrollHeight;busy(true);
 try{check.textContent='The Owl says: '+await askAI({about:{...about,manuscript:[start,text].filter(Boolean).join('\n\n')},mode:'assist',action:'check the newest chapter',section:'Your short report',words:150,content:'(empty)',ask:'Read only the newest chapter, at the end of the manuscript. Reply to the author in plain words, 80 words at most: is it good enough to keep, does it open and end on a strong hook, and does anything clash with the story before it? Do not rewrite anything.'})}
 catch(e){check.textContent='The Owl could not check this one. '+(e.message||'')}
 finally{busy(false)}
}
menu.addEventListener('click',e=>{
 const what=e.target.closest('[data-bear]')?.dataset.bear;if(!what)return;
 if(what==='short')write(1);else if(what==='chapter')write(PARTS);
 else{const said=box.value.trim();box.value='';go('bots');window.bearWritesBook?.(said)}
});
})();
