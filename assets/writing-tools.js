// Writing tools: the assistant, plot help, story boxes and chapter numbers.
// Every AI answer is based on the story that is open, and nothing is replaced without a way back.

/* ---- Questions and results in the page. The browser's own pop-ups are blocked in some places. ---- */
function askFirst(title,text,yes='Continue'){
 putHighlightAway();
 return new Promise(done=>{
  const back=document.createElement('div');back.className='story-menu-backdrop';
  back.innerHTML='<div class="story-menu" role="dialog" aria-modal="true" aria-label="'+escapeHtml(title)+'"><h3>'+escapeHtml(title)+'</h3><p>'+escapeHtml(text)+'</p><button type="button" data-ok>'+escapeHtml(yes)+'</button><button type="button" data-no>Cancel</button></div>';
  const end=v=>{back.remove();removeEventListener('keydown',esc);done(v)},esc=e=>{if(e.key==='Escape')end(false)};
  back.addEventListener('click',e=>{if(e.target.dataset.ok!==undefined)end(true);else if(e.target===back||e.target.dataset.no!==undefined)end(false)});
  addEventListener('keydown',esc);document.body.append(back);back.querySelector('[data-ok]').focus();
 });
}
function showResult(title,parts,yes,onYes,no='Close'){
 // Stays open until a button is tapped, so a paid answer is never lost to a stray tap.
 const back=document.createElement('div');back.className='story-menu-backdrop';
 back.innerHTML='<div class="story-menu" role="dialog" aria-modal="true" aria-label="'+escapeHtml(title)+'"><h3>'+escapeHtml(title)+'</h3>'+parts.map(([name,text])=>(name?'<b>'+escapeHtml(name)+'</b>':'')+'<div class="ai-out">'+escapeHtml(text)+'</div>').join('')+(yes?'<button type="button" data-ok>'+escapeHtml(yes)+'</button>':'')+'<button type="button" data-no>'+escapeHtml(no)+'</button></div>';
 back.addEventListener('click',e=>{if(e.target.dataset.ok!==undefined){back.remove();onYes()}else if(e.target.dataset.no!==undefined)back.remove()});
 document.body.append(back);
}

/* ---- One way to ask the AI ---- */
let storyOpens=0,aiWorking=false,aiStop=false;
const planOpenBase=writeStoryPlan;writeStoryPlan=function(p){
 storyOpens++;picked=null;writingOwn.clear();planOpenBase(p);$('wsExtra').open=['planIdea','planChapters'].some(id=>$(id).value.trim());
 chaptersSeen=chapterLines($('storyBody').value).length;refreshBoxes();showFontSample();
};
function aiReady(){
 if(!sb){showToast('The AI could not be reached. Check your connection.');return false}
 if(!me){showToast('Log in to use AI writing.');openCredits();return false}
 if(aiWorking){showToast('The AI is still working on your last request.');return false}
 return true;
}
function aiBusy(text,canStop){
 aiWorking=!!text;$('aiBusy').hidden=!text;$('aiBusyText').textContent=text||'';$('aiBusyStop').hidden=!canStop;if(!text)aiStop=false;
 document.querySelectorAll('.ai-row button:not(.ai-play,[data-ws-open]),.assistant-action,#chatGo,.chat-log .change .btn:not([data-used])').forEach(b=>{b.disabled=!!text});
}
async function askAI({ask,about,...body}){
 // The server reads the plan with every request, so what the author asked for travels at the top of it.
 const c=about||currentStoryContext(),plan={}; // about: a bot's chapter, which is not on the Writing page.
 if(ask)plan['WHAT THE AUTHOR WANTS FROM YOU NOW (follow this first)']=ask;
 if(c.manuscript.length>12000)plan['Opening pages of the book']=c.manuscript.slice(0,2900);
 Object.assign(plan,c.plan);delete plan.format;
 const {data,error}=await sb.functions.invoke('story-ai',{body:{title:c.title,genre:c.genre,description:c.description,story:c.manuscript,storyContext:c,instruction:ask,words:350,provider:getAIProvider(),...body,plan}});
 const note=j=>{
  if(Number.isInteger(j?.credits))setCredits(j.credits);if(!j?.plusMember||!Number.isInteger(j.plusRemaining))return;
  const own=j.plusRemaining===0&&Number.isInteger(j.credits);
  setAiStatus('Storyvs Plus: '+(own?'this month’s AI uses are used up, so each request uses one of your own credits.':j.plusRemaining+' AI generations left this billing period.'));
  // Said once a visit, and after the message about the answer itself, which would cover it.
  if(own&&j.credits&&!askAI.told){askAI.told=true;setTimeout(()=>showToast('This month’s AI uses are used up. Your credits pay now. You have '+j.credits+' left.'),3400)}
 };
 if(error){
  let j=null;const status=error.context?.status;try{j=await error.context.json()}catch(_){}note(j);
  const e=new Error(j?.error||(status===402?'You are out of AI credits.':status===401?'Please log in to use AI writing.':'Could not reach the AI. Check your connection and try again.'));
  e.signIn=status===402||status===401;throw e;
 }
 note(data);askAI.by=data?.provider||'';const text=String(data?.text||'').trim();if(!text)throw new Error(data?.error||'The AI returned an empty answer.');
 return text;
}
function aiFailed(e,kept='Your story is unchanged.'){showToast((e.message||'AI writing failed.')+' '+kept);if(e.signIn)openCredits()}
function keepBeforeAI(){
 const body=$('storyBody').value;queueAiSafetySave(body);
 store(aiSnapshotKey(),{id:editingId,title:$('storyTitle').value||'Untitled',genre:$('storyGenre').value,desc:$('storyDesc').value,body,plan:readStoryPlan(),savedAt:new Date().toISOString()});
}
function toWritingPage(){
 // The assistant also opens over the reader. Work on the story being read, not on another one.
 if($('write').classList.contains('active'))return true;
 if($('read').classList.contains('active')){
  const s=findStory(currentId);if(!canEdit(s)){showToast('You can only use AI writing on your own stories.');return false}
  if(String(editingId)!==String(s.id)){editStory(s.id);return true}
 }
 if(editingId===null)keepBlank=true; // Never bring up an old story under an AI tool that was meant for a blank page.
 go('write');return true;
}

/* ---- Assistant choices. Each one closes the menu. ---- */
const NEXT_PART='Write the next thing that happens as a real scene, not a summary. The author’s story boxes, pacing and format decide where this goes and how it sounds. Keep the voice, point of view and tense the manuscript already has. Work out which part of the plot the story has reached, and move toward the next. Someone wants something specific, something gets in the way, and the situation is different by the last line. Use the names and places of this story only. No recap, no speeches explaining the plot, no neat moral at the end.';
async function runBookAI(action){
 toggleWriterMenu(false);if(!toWritingPage())return;closeAskBar();
 if(action==='edit')return editAllMyWork();
 if(!aiReady())return;
 const c=currentStoryContext(),body=c.manuscript;
 if(!body.trim()&&!$('storyTitle').value.trim()&&!PLAN_BOXES.some(([id])=>$(id).value.trim().length>12)){showToast('Add a title or a few plan notes first.');return}
 if(!await askFirst('Continue writing?','The AI writes the next part of “'+c.title+'”. This uses 1 credit. Your story is saved first, and Undo takes it back out.','Continue writing · 1 credit'))return;
 const open=storyOpens;keepBeforeAI();aiBusy('Writing the next part…');
 try{
  const tidy=tidyAiText(await askAI({mode:'write',ask:NEXT_PART}),body);
  if(tidy.bad)throw new Error('The AI mostly repeated itself, so nothing was added. Try again.');
  if(open!==storyOpens){showResult('Your next part is ready',[['You opened another story, so it was not added. Copy it from here.',tidy.text]]);return}
  addAiText($('storyBody').value,tidy.text);autosaveWorkingText().catch(e=>console.warn('Post-AI autosave:',e));
  showToast('Added to the end of your story. Tap Undo to take it back out.');
 }catch(e){aiFailed(e)}finally{aiBusy('')}
}
function editParts(body){
 // Passages small enough for the AI to return whole. Chapter lines and breaks are never sent.
 const out=[];let text='';
 const flush=()=>{const m=text.match(/^(\s*)([^]*?)(\s*)$/);if(m[1])out.push({t:m[1]});if(m[2])out.push({t:m[2],edit:/\p{L}/u.test(m[2])});if(m[3])out.push({t:m[3]});text=''};
 for(const line of body.split(/(\n+)/)){
  if(CHAPTER_LINE.test(line)||/^\s*(?:[*#~-]\s*){3,}$/.test(line)){flush();out.push({t:line});continue}
  for(const piece of line.length>4500||wordsIn(line)>420?splitAiSentences(line):[line]){
   if(text.trim()&&(text.length+piece.length>5000||wordsIn(text)+wordsIn(piece)>430))flush();
   text+=piece;
  }
 }
 flush();return out;
}
async function editAllMyWork(){
 const ta=$('storyBody'),body=ta.value;if(!body.trim()){showToast('Write or open some story text first.');return}
 if(!aiReady())return;
 const parts=editParts(body),todo=parts.filter(p=>p.edit),n=todo.length,cost=n+' credit'+(n===1?'':'s');
 if(!n){showToast('There is no story text to edit yet.');return}
 const left=membershipActive?null:lastCreditsFor(me.id);
 if(left!==null&&left<n){showToast('Editing all of it needs '+cost+' and you have '+left+'. Highlight a part and edit that instead.');return}
 if(!await askFirst('Edit all my work?',(n===1?'The AI fixes grammar, clarity and flow in the whole story.':'Your story is '+wordsIn(body).toLocaleString()+' words, so the AI edits it in '+n+' parts, one credit each.')+' It keeps your plot, names and voice. One tap on Undo brings everything back.','Edit all · '+cost))return;
 const open=storyOpens;keepBeforeAI();ta.readOnly=true;let done=0,skipped=0,problem=null;
 try{
  for(const p of todo){
   if(aiStop||open!==storyOpens)break;
   aiBusy(n===1?'Editing your story…':'Editing part '+(done+skipped+1)+' of '+n+'…',n>1);
   const words=wordsIn(p.t);
   const text=tidyAiText(await askAI({mode:'assist',action:'improve',section:'Story passage '+(done+skipped+1)+' of '+n,content:p.t,words:words>230?700:350,ask:'Edit this passage only. Fix grammar, spelling, clumsy sentences, repetition and weak rhythm. Keep every event, name, fact, line of dialogue and the author’s own voice. Keep the same paragraphs and about the same length. Do not add new plot.'}));
   // A short or repeated answer would lose the author's words, so that passage stays as it was.
   if(text.bad||wordsIn(text.text)<words*.6){skipped++;continue}
   p.new=text.text;done++;
  }
 }catch(e){problem=e}
 finally{
  const stopped=aiStop;ta.readOnly=!!ta.dataset.waiting;aiBusy('');
  const next=parts.map(p=>p.new??p.t).join('');
  if(open!==storyOpens){if(done)showResult('Your edit is ready',[['You opened another story, so it was not put in. Copy it from here.',next]])}
  else{
   if(done){recordEdit('storyBody',body,next);ta.value=next;ta.dispatchEvent(new Event('input',{bubbles:true}));autosaveWorkingText().catch(e=>console.warn('Post-AI autosave:',e))}
   if(problem)aiFailed(problem,done?done+' of '+n+' parts were edited. The rest is unchanged.':undefined);
   else if(!done)showToast(stopped?'Stopped. Your story is unchanged.':'The AI’s edit left too much out, so your story is unchanged.');
   else showToast((done===n?'Your story is edited.':done+' of '+n+' parts edited. The rest is unchanged.')+' Tap Undo to go back.');
  }
 }
}

/* ---- Edit highlighted text: a small bar, so the page stays in view ----
   A phone puts its own Copy and Paste menu over a highlight and opens the keyboard with it. So the highlight is
   remembered here and then put away, which closes both before any of our own controls come up. */
let picked=null;
function rememberPick(){
 const ta=$('storyBody'),v=ta.value;if(document.activeElement!==ta)return;
 let start=ta.selectionStart,end=ta.selectionEnd;while(start<end&&/\s/.test(v[start]))start++;while(end>start&&/\s/.test(v[end-1]))end--;
 if(start<end)picked={start,end,text:v.slice(start,end),at:Date.now()};
}
function currentPick(){
 const v=$('storyBody').value;if(!picked||v.slice(picked.start,picked.end)===picked.text)return picked;
 // The story changed around it. Follow the words if they are still there exactly once.
 const at=v.indexOf(picked.text);if(at<0||v.indexOf(picked.text,at+1)>=0)return picked=null;
 picked.start=at;picked.end=at+picked.text.length;return picked;
}
function putHighlightAway(){
 const ta=$('storyBody');if(document.activeElement!==ta||ta.selectionStart===ta.selectionEnd)return;
 rememberPick();const at=ta.selectionEnd;ta.setSelectionRange(at,at);ta.blur();
}
const menuBase=toggleWriterMenu;toggleWriterMenu=function(show){menuBase(show);if($('writerFloatMenu').style.display!=='none'){putHighlightAway();chatFresh()}};
const pickTooLong=p=>wordsIn(p.text)>500||p.text.length>5500;
function askStep(step){
 // First highlight, with the keyboard kept down. Then say what to change, with the highlight put away.
 const choosing=step==='pick',ta=$('storyBody');
 if(choosing){picked=null;ta.blur();ta.inputMode='none'}else{putHighlightAway();ta.inputMode=''}
 document.body.classList.toggle('ws-pick',choosing);$('askText').hidden=$('askAgain').hidden=choosing;
 $('askGo').textContent=choosing?'Use highlighted text':'Edit it · 1 credit';refreshPick();
}
function showSelectionEditor(){
 toggleWriterMenu(false);if(!toWritingPage())return;
 if(document.body.classList.contains('ws-focus'))toggleFocusMode();
 rememberPick();const p=currentPick(),recent=p&&Date.now()-p.at<60000;
 $('askBar').hidden=false;document.body.classList.add('ws-ask');askStep(recent&&!pickTooLong(p)?'ask':'pick');
 if(recent&&pickTooLong(p))showToast('Highlight up to about 500 words at a time.');
}
function closeAskBar(){$('askBar').hidden=true;document.body.classList.remove('ws-ask','ws-pick');$('storyBody').inputMode=''}
function refreshPick(){
 rememberPick();if($('askBar').hidden)return;
 const p=currentPick(),text=p?p.text:'',n=wordsIn(text);
 $('askPick').textContent=n?n.toLocaleString()+(n===1?' word: “':' words: “')+text.slice(0,110)+(text.length>110?'…”':'”'):'Press and hold on your story, then drag to highlight the part you want changed.';
 $('askGo').disabled=!p;
}
function askGo(){
 if(!document.body.classList.contains('ws-pick')){runSelectionEdit();return}
 rememberPick();const p=currentPick();if(!p)return;
 if(pickTooLong(p)){showToast('Highlight up to about 500 words at a time.');return}
 askStep('ask');
}
async function runSelectionEdit(){
 const ta=$('storyBody'),p=currentPick();
 if(!p){askStep('pick');showToast('Highlight some words in your story first.');return}
 if(pickTooLong(p)){showToast('Highlight up to about 500 words at a time.');return}
 const {start,end,text:original}=p,n=wordsIn(original);
 if(!aiReady())return;
 const ask=$('askText').value.trim()||'Improve grammar, spelling, clarity and flow. Keep my meaning, voice and story facts.';
 const open=storyOpens;$('askText').blur();closeAskBar();keepBeforeAI();aiBusy('Editing your highlighted text…');
 try{
  const text=await askAI({mode:'assist',action:'improve',section:'Highlighted passage',content:original,words:n>230?700:350,ask:ask+' Change only this passage. Leave everything the author did not mention as it is.'});
  showResult('Your edit',[['Before',original],['After',text]],'Use this edit',()=>{
   if(open!==storyOpens||ta.value.slice(start,end)!==original){showToast('Your story changed since then, so nothing was replaced.');return}
   replaceRange(start,end,text,start,start);ta.blur();picked=null;$('askText').value='';showToast('Changed. Tap Undo to go back.');
  },'Keep the original');
 }catch(e){aiFailed(e)}finally{aiBusy('')}
}

/* ---- Dialogue and Check: read the answer first ---- */
async function askStoryAI(kind){
 toggleWriterMenu(false);if(!toWritingPage())return;
 if(!aiReady())return;
 const body=$('storyBody').value,talk=kind==='dialogue';if(!body.trim()){showToast('Write a little first.');return}
 if(!await askFirst(talk?'Write some dialogue?':'Check my story?',talk?'The AI writes the next few lines as dialogue. You read it before it goes in. This uses 1 credit.':'The AI looks for clashes in names, places and timing, and for story boxes that do not fit together. It changes nothing. This uses 1 credit.',(talk?'Write dialogue':'Check it')+' · 1 credit'))return;
 const open=storyOpens;aiBusy(talk?'Writing dialogue…':'Checking your story…');
 try{
  const text=talk?tidyAiText(await askAI({mode:'write',ask:'Write the next short stretch of this scene mostly as dialogue between the characters already in it. Each one wants something different and does not say it outright. Give each a distinct voice. Short action beats, no speeches.'}),body).text
   :await askAI({mode:'assist',action:'list problems only',section:'Continuity report',words:350,content:'This section is a report, not story text. Replace everything here with a list of problems where the manuscript and the author’s boxes clash, or where two boxes clash with each other: names, places, timeline, injuries, objects, who knows what, and plot, ending, pacing and format that do not fit together. Say which box. One short line each, quoting the words that clash. If there are none, write: No problems found.',ask:'Report problems only. Do not write or rewrite any story text.'});
  if(!text)throw new Error('The AI mostly repeated itself. Try again.');
  showResult(talk?'Dialogue':'Story check',[['',text]],talk?'Add to my story':'',()=>{if(open!==storyOpens){showToast('You opened another story, so nothing was added.');return}addAiText($('storyBody').value,text);showToast('Added. Tap Undo to take it back.')});
 }catch(e){aiFailed(e)}finally{aiBusy('')}
}

/* ---- Talk to the assistant, inside the opened menu ----
   It answers questions, and it can suggest changes. A suggestion is only text until the author taps its button. */
const CHAT_RULES=`You are talking with the author of this story in a chat. Write your reply to them. The words "return only the replacement" do not apply here.
- Answer the author's last message in plain, friendly words, 120 words at most. Use only facts from the manuscript and the notes. If the answer is in pages you were not shown, say so.
- Only if they ask you to change or add story text, put the text after a one-sentence reply, in exactly this form:
<<<CHANGE
the exact words now in the story, copied letter for letter, one paragraph at most
=====
the new words
>>>
or, for new text at the end of the story:
<<<ADD
the new text
>>>
- At most 3 of these blocks. Change only what they asked for and keep the author's voice. Never say a change has been made: the author decides.
- If they only asked a question, use no blocks.`;
let chat=[],chatFor=null,chatOpens=-1;
function chatFresh(){
 // The talk belongs to one story. A new story that was just saved is still the same one.
 if(chatOpens!==storyOpens&&(editingId===null||String(editingId)!==String(chatFor))){chat=[];$('chatLog').replaceChildren();$('chatLog').hidden=true}
 chatOpens=storyOpens;chatFor=editingId;
}
function chatLine(kind,text){
 const log=$('chatLog'),el=document.createElement('div');el.className=kind;el.textContent=text;log.append(el);log.hidden=false;
 log.scrollTop=el.offsetTop-log.offsetTop-4;return el;
}
function chatParts(text){
 const changes=[];
 let say=text.replace(/<{3}\s*(CHANGE|ADD)[ \t]*\n([^]*?)\n?[ \t]*>{3}/gi,(all,kind,inside)=>{
  if(/add/i.test(kind)){if(inside.trim())changes.push({add:inside.trim()});return ''}
  const [was,now,...more]=inside.split(/\n[ \t]*={3,}[ \t]*(?:\n|$)/);
  if(was?.trim()&&now!==undefined&&!more.length)changes.push({was:was.trim(),now:now.trim()});return '';
 });
 // A block that was cut off must never be offered as a whole change.
 const cut=/<{3}\s*(?:CHANGE|ADD)/i.test(say);say=say.replace(/<{3}\s*(?:CHANGE|ADD)[^]*$/i,'').replace(/\n{3,}/g,'\n\n').trim();
 return {say,changes,cut};
}
function findOnce(body,words){
 // The AI may straighten quotes or change spaces. The words themselves must match, in one place only.
 const loose=words.trim().split(/\s+/).map(w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&').replace(/["“”]/g,'["“”]').replace(/['‘’]/g,"['‘’]").replace(/…|\\\.\\\.\\\./g,'(?:…|\\.\\.\\.)').replace(/[–—]/g,'[–—]')).join('\\s+');
 const edge='[\\p{L}\\p{N}]',t=words.trim(),whole=loose+(/[\p{L}\p{N}]$/u.test(t)?'(?!'+edge+')':'');
 // Older iPhones cannot look behind a match in a pattern, so a match that starts inside a word is dropped here.
 const inWord=i=>/^[\p{L}\p{N}]/u.test(t)&&/[\p{L}\p{N}]$/u.test(body.slice(Math.max(0,i-2),i));
 const hits=[...body.matchAll(new RegExp(whole,'gu'))].filter(h=>!inWord(h.index));return hits.length===1?{start:hits[0].index,end:hits[0].index+hits[0][0].length}:null;
}
function chatChange(c){
 const card=chatLine('change',''),open=storyOpens,id=editingId,part=(name,text)=>{const b=document.createElement('b'),p=document.createElement('p');b.textContent=name;p.textContent=text;card.append(b,p)};
 if(c.add)part('New text for the end of your story',c.add);else{part('Now',c.was);part('Change it to',c.now||'(taken out)')}
 if(!c.add&&!findOnce($('storyBody').value,c.was)){part('','The Owl’s copy of these words does not match one place in your story, so change it by hand or ask again.');card.lastElementChild.previousElementSibling.remove();return}
 const btn=document.createElement('button');btn.type='button';btn.className='btn';btn.textContent=c.add?'Add to my story':'Use this change';card.append(btn);
 btn.onclick=()=>{
  const ta=$('storyBody');
  if(ta.readOnly||aiWorking){showToast('The AI is still working on your story.');return}
  if(open!==storyOpens&&String(id)!==String(editingId)){showToast('You opened another story, so nothing was changed.');return}
  const at=c.add?null:findOnce(ta.value,c.was);
  if(!c.add&&!at){showToast('Those words have changed since then, so nothing was replaced.');return}
  keepBeforeAI();
  if(c.add)addAiText(ta.value,c.add);else{replaceRange(at.start,at.end,c.now,at.start,at.start);ta.blur()}
  picked=null;activeEditId='storyBody';refreshHistory();autosaveWorkingText().catch(e=>console.warn('Post-AI autosave:',e));
  btn.disabled=true;btn.dataset.used='1';btn.textContent=c.add?'Added':'Changed';showToast('Done. Tap Undo to take it back.');
 };
}
async function chatSend(){
 const box=$('chatText'),said=box.value.trim();if(!said){showToast('Type your question or what you want changed.');box.focus();return}
 if(!aiReady())return;if(!toWritingPage())return;
 chatFresh();const open=storyOpens,before=chat.slice(-6).map(m=>(m.me?'AUTHOR: ':'YOU: ')+m.text.slice(0,700)).join('\n\n');
 const mine=chatLine('mine',said);box.value='';box.blur();const wait=chatLine('theirs','Thinking…');aiBusy('The Owl is thinking…');
 try{
  const text=await askAI({mode:'assist',action:'reply to the author',section:'Your chat reply',words:700,content:before?'The talk so far:\n\n'+before:'(The talk starts now.)',ask:CHAT_RULES+'\n\nTHE AUTHOR SAYS:\n'+said});
  const r=chatParts(text);if(!r.say&&!r.changes.length)r.say=r.cut?'':'I have nothing to add to that.';
  if(open!==storyOpens){wait.remove();showResult('The Owl’s answer',[['You opened another story. This was about the last one.',r.say||text]]);return}
  chat.push({me:true,text:said},{text});
  aiBusy('');if(r.say)wait.textContent=r.say;else wait.remove();
  r.changes.slice(0,3).forEach(chatChange);
  if(r.cut)chatLine('theirs','One suggestion was too long and got cut off, so it is not shown. Ask for a smaller part.');
  $('chatLog').scrollTop=mine.offsetTop-$('chatLog').offsetTop-4;
 }catch(e){wait.remove();mine.remove();if(!$('chatLog').children.length)$('chatLog').hidden=true;if(!box.value)box.value=said;aiFailed(e)}finally{aiBusy('')}
}
/* ---- A better plot ---- */
const PLOT_BRIEF=`This section is the plot of the whole book. Replace the rough notes at the bottom with a much stronger plot.
Work it out silently first: what the main character wants, the wrong belief that holds them back, and the worst thing that could happen to that exact person. Then write the plot.
Rules:
- 400 words at most in all.
- 9 to 12 beats, grouped under the plain headings BEGINNING, MIDDLE and ENDING.
- Each beat is one or two sentences saying who does what, and what it costs them. Name people and places.
- Each beat happens because of the one before it, or goes wrong because of it. Never "and then".
- The main character's own choices cause the trouble and the ending. No rescue, prophecy, chosen one or lucky find solves anything.
- The person against them has a good reason and makes smart moves.
- One turn in the middle changes what the story is really about, and an early detail sets it up.
- A low point where they lose something they cannot get back.
- The ending answers the opening, costs something, and is surprising but fair.
- Start from what the manuscript has already told. Keep it as it happened, and build the rest out of people, objects and promises already on the page.
- Every beat could only happen in this book. If a beat would fit another story, change it until it would not.
- Two people the reader likes want things that cannot both happen, and that breaks something between them.
- Be concrete. Do not write phrases like "faces challenges", "discovers a dark secret", "must confront their past" or "everything changes".
- Keep everything that already happens in the manuscript, the genre, the names and the author's notes.`;
function plotSheet(inside,act){
 const back=document.createElement('div');back.className='story-menu-backdrop';
 back.innerHTML='<div class="story-menu" role="dialog" aria-modal="true" aria-label="Write a better plot"><h3>Write a better plot</h3>'+inside+'<button type="button" data-no>Cancel</button></div>';
 back.addEventListener('click',e=>{const b=e.target.closest('button');if(e.target===back||b?.dataset.no!==undefined){back.remove();return}if(b)act(b.dataset,back)});
 document.body.append(back);
}
function writeBetterPlot(){
 if(!aiReady())return;
 plotSheet('<p>The AI reads this story and its boxes. You see everything before it changes.</p><textarea class="field" id="plotWish" rows="3" aria-label="What do you want in the plot?" placeholder="What do you want in it? You can leave this blank."></textarea><button type="button" data-ideas>Show me 3 ideas first · 1 credit</button><button type="button" data-ok>Write the whole plot now · 1 credit</button>',(d,back)=>{
  const wish=$('plotWish').value.trim();back.remove();if(d.ideas!==undefined)plotIdeas(wish);else runPlot(wish)});
 $('plotWish').focus();
}
// Three different ways the story could go. The author picks one, and the whole plot is written from it.
async function plotIdeas(wish){
 const open=storyOpens,btn=$('wsPlot'),label=btn.textContent;btn.textContent='Thinking of ideas…';btn.disabled=true;aiBusy('Thinking of three plots…');
 try{
  const content='These are three different plots for this same book. Replace each note with one plot in 2 or 3 plain sentences, 60 words at most: what the main character does, who works against them and why, the turn nobody expects, and what the ending costs. Keep everything the manuscript has already told. Each of the three must turn on a different secret or choice and end differently. Name people and places from the story. No stock lines such as "a dark secret" or "faces challenges". Keep each [[number]] marker exactly as it is and write the plot after it.\n\n[[1]] The one that follows most naturally\n[[2]] The one that hurts most\n[[3]] The one nobody would guess'+(wish?'\n\nThe author asks for: '+wish.slice(0,800):'');
  const found=markedAnswers(await askAI({mode:'assist',action:'suggest three plots',section:'Three plot ideas',words:350,content,ask:'Write three different plot ideas for this book. Return every marker with its plot.'+(wish?' The author asks for: '+wish:'')}));
  const ideas=[1,2,3].map(n=>found[n]).filter(Boolean);if(!ideas.length)throw new Error('The AI answered in a way that could not be used. Try again.');
  if(open!==storyOpens)throw new Error('You opened another story, so the ideas were put away.');
  plotSheet('<p>Tap the one you like. The AI then writes the whole plot from it, for 1 more credit.</p>'+ideas.map((t,i)=>'<button type="button" class="plot-idea" data-pick="'+i+'">'+escapeHtml(t)+'</button>').join(''),(d,back)=>{back.remove();runPlot('Build the plot on this idea: '+ideas[Number(d.pick)]+(wish?' Also: '+wish:''))});
 }catch(e){aiFailed(e,'Your plot is unchanged.')}finally{aiBusy('');btn.disabled=false;btn.textContent=label}
}
async function runPlot(wish){
 const open=storyOpens,old=$('planPlot').value,btn=$('wsPlot'),label=btn.textContent;btn.textContent='Writing your plot…';btn.disabled=true;aiBusy('Writing your plot…');
 try{
  const text=await askAI({mode:'assist',action:'write a stronger plot',section:'Plot: beginning, middle and end',words:700,content:PLOT_BRIEF+(wish?'\n\nThe author asks for: '+wish.slice(0,800):'')+'\n\nROUGH NOTES TO REPLACE:\n'+(old.trim().slice(0,2800)||'(none yet)'),ask:'Write a stronger plot for this book, following the rules in the section.'+(wish?' The author asks for: '+wish:'')});
  showResult('Your new plot',[['',text]],'Use this plot',()=>{if(open!==storyOpens){showToast('You opened another story, so the plot was not changed.');return}fillBox('planPlot',text);showToast('Your plot is in box 5. Tap Undo to bring the old one back.')},old.trim()?'Keep my old plot':'Close');
 }catch(e){aiFailed(e,'Your plot is unchanged.')}finally{aiBusy('');btn.disabled=false;btn.textContent=label}
}

/* ---- Story boxes: show what this story has, and fill the rest from it ---- */
// About how many letters fit each box. The AI writes to this. An author may go over: the counter says so and nothing is cut.
const BOX_LIMITS={planPlot:3000,planChapters:2000,planCast:800,planSetting:400,planLowPoint:300,planPoints:300,planContinuity:300,planHistories:300,storyDesc:200,planIdea:200},BOX_LIMIT=150;
const limitOf=el=>BOX_LIMITS[el.dataset.mirror||el.id]||BOX_LIMIT,fillLimit=el=>Math.min({planCast:300,planPlot:300,storyDesc:200}[el.id]||150,limitOf(el));
const boxEmpty=el=>!el.value.trim()||isStockBlurb(el.value);
/* Names in the Characters box get a comma between them, in what the AI fills in and in what the author types. Nothing else is touched. */
const NOT_A_PERSON=/^(?:the|a|an|and|or|of|in|on|to|his|her|their|my|mr|mrs|ms|miss|dr|sir|lady|lord|king|queen|prince|princess|captain|uncle|aunt|old|young|little|big)$/i;
function nameCommas(text,story=$('storyBody').value){
 const esc=w=>w.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),known={};
 // A name is a word the story writes with a capital in the middle of a sentence.
 const isName=w=>known[w.toLowerCase()]??=!NOT_A_PERSON.test(w)&&new RegExp('[\\p{Ll},;] '+esc(w[0].toUpperCase()+w.slice(1))+'(?![\\p{L}])','u').test(story);
 const lines=text.split('\n'),last=lines.findLastIndex(l=>l.trim());
 return lines.map((line,i)=>{
  const words=line.trim().split(/\s+/);
  // "Jimmy Tommy" is two people when the story knows both names and never puts them side by side.
  if(words.length>1&&words.length<9&&words.every(w=>/^[\p{L}’'\u2011-]+$/u.test(w)&&isName(w)))line=words.reduce((all,w,k)=>all+(new RegExp(esc(words[k-1])+' '+esc(w),'i').test(story)?' ':', ')+w);
  return i<last&&/[\p{L}\p{N})"”’]\s*$/u.test(line)?line.trimEnd()+',':line;
 }).join('\n');
}
function peopleList(text,limit){
 // One list on one line: Name (who they are), Name (who they are).
 const people=text.split(/\n+|;\s*/).map(l=>l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/,'').replace(/[\s.,;]+$/,'').trim()).filter(Boolean);
 const one=people.length<2?nameCommas(people[0]||''):people.map(l=>{const m=l.match(/^([^,:()–—]{2,40}?)\s*(?:,|:|\s[-–—])\s+([^()]+)$/);return m&&people.length>1&&!/,\s*\p{Lu}/u.test(l)?m[1]+' ('+m[2]+')':l}).join(', ');
 if(one.length<=limit)return one;const cut=one.lastIndexOf('), ',limit);return cut>0?one.slice(0,cut+1):one;
}
function shortNote(text,limit){
 // A long run of facts joined with semicolons keeps the first ones that fit.
 text=wholeSentences(text,limit);if(text.length<=limit||!text.includes(';'))return text;
 const cut=text.lastIndexOf(';',limit);return cut>0?text.slice(0,cut).trim()+'.':text;
}
function wholeSentences(text,limit){
 // Too long: keep the sentences that fit. The first one always stays whole.
 text=text.trim();if(text.length<=limit)return text;
 let keep='';for(const m of text.matchAll(/[.!?…]["”’')\]]*(?=\s|$)|\n+/g)){
  const end=m.index+m[0].length,upTo=text.slice(0,end).trim();
  if(/(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|St|Prof|Jr|Sr|\p{Lu})\.$/u.test(upTo))continue;
  if(keep&&upTo.length>limit)break;keep=upTo;if(upTo.length>limit)break;
 }
 return keep||text;
}
const drawerBoxes=()=>[...document.querySelectorAll('#wsBody_plot textarea:not([data-optional])')];
const boxName=el=>document.querySelector('label[for="'+el.id+'"]').textContent.replace(/^\d+\.\s*/,'');
function fillBox(id,text){const el=$(id);recordEdit(id,el.value,text);el.value=text;el.dispatchEvent(new Event('input',{bubbles:true}))}
/* ---- Tap to choose, like the bots' wheel. The choice is kept in the same box the author can type in. ---- */
const PICKS={
 planConflict:['A villain or rival stands in the way','A betrayal by someone close','A secret that could ruin everything','Love against duty','A fight to survive','A power with a price','A crime to solve','Someone must be saved','A war or feud','Their own fear or past'],
 planSetting:['A kingdom of magic','A small town','A big modern city','A school or academy','A dungeon or ruin','A forest or wild land','At sea or on an island','A hidden world inside ours','A real time in history','The near future','Out in space'],
 planStakes:['Someone they love','Their own life','Their home or people','Their freedom','Their name and honour','Love itself','The truth stays buried','The whole world'],
 planLowPoint:['Betrayed by someone they trusted','The plan falls apart','Someone they love is lost','Captured or trapped','Their power or gift is gone','Their secret comes out','Left completely alone','The enemy wins for now','They stop believing in themselves'],
 planEnding:['Happy ending','They win but lose something','Sad ending','Open ending','Big cliffhanger','Shock twist','The villain wins','Love wins','Justice is done','A new beginning'],
 novelPacing:['Slow burn','Steady','Fast','Drifting','Relentless']
};
const PLAN_KEY={planConflict:'conflict',planSetting:'setting',planStakes:'stakes',planLowPoint:'lowPoint',planEnding:'endingPlan',novelPacing:'pacing'};
const writingOwn=new Set();
const isOwn=id=>{const v=$(id).value.trim();return v?!PICKS[id].includes(v):writingOwn.has(id)};
function showPicks(){
 document.querySelectorAll('[data-pick]').forEach(host=>{
  const id=host.dataset.pick,el=$(id),now=el.value.trim(),own=isOwn(id);
  const want=JSON.stringify([now,own]);
  el.hidden=!own;el.nextElementSibling.classList.toggle('off',!own);
  if(host.dataset.shown===want)return;host.dataset.shown=want;
  const chip=(text,on,mine)=>{const b=document.createElement('button');b.type='button';b.className='bw-chip'+(on?' on':'');b.setAttribute('aria-pressed',String(on));b.textContent=text;b.onclick=()=>mine?writeOwn(id):choosePick(id,on?'':text);return b};
  const focused=host.contains(document.activeElement)?[...host.children].indexOf(document.activeElement):-1;
  host.replaceChildren(...PICKS[id].map(o=>chip(o,!own&&o===now)),chip('Write my own',own,true));
  if(focused>=0)host.children[focused]?.focus({preventScroll:true});
 });
}
function putPick(id,value){const el=$(id);el.value=value;el.dispatchEvent(new Event('input',{bubbles:true}));refreshBoxes()}
function choosePick(id,value){
 // The author's own words are put aside with the story, and "Write my own" brings them back.
 if(isOwn(id)&&$(id).value.trim())planPassthrough['myOwn_'+PLAN_KEY[id]]=$(id).value;
 writingOwn.delete(id);putPick(id,value);
}
function writeOwn(id){
 if(!isOwn(id)){const key='myOwn_'+PLAN_KEY[id],kept=planPassthrough[key]||'';if(kept)planPassthrough[key]='';writingOwn.add(id);putPick(id,kept)}
 $(id).focus();
}
function countBox(e){
 let c=e.nextElementSibling;if(!c?.classList.contains('box-count')){c=document.createElement('div');c.className='box-count';e.after(c)}
 const n=e.value.trim().length,max=limitOf(e);c.hidden=!n;c.classList.toggle('over',n>max);c.textContent=n.toLocaleString()+' / '+max.toLocaleString()+(n>max?' · longer than it needs to be':'');
}
let boxesTimer=null;
function refreshBoxes(){
 clearTimeout(boxesTimer);
 // The grey examples read like another story's notes, so they only show on a blank new story.
 const started=wordsIn($('storyBody').value)>0,all=drawerBoxes(),full=all.filter(e=>!boxEmpty(e)).length;
 document.querySelectorAll('.ws-drawer textarea').forEach(e=>{e.dataset.example??=e.placeholder;e.placeholder=started?'Empty. Tap “Fill empty boxes from my story” to fill it.':e.dataset.example});
 $('wsGuide').textContent=full+' of '+all.length+' parts are set for this story. The AI follows all of them when it writes.';
 document.querySelectorAll('.ws-drawer textarea').forEach(countBox);
 showPicks();
 document.querySelectorAll('[data-fill]').forEach(b=>{if(!b.disabled)b.hidden=!emptyBoxes(b.dataset.fill).length&&!emptyPicks().length});
}
// The boxes, pacing and format describe one book, so each answer has to fit all the others.
const LINKED='First settle, without writing it down, one clear line for the whole book: who it is about, what they want, what stands in the way and what they could lose. Take it from the chapters. Every answer serves that one line, and together they read as one story, not a list of separate ideas. Each answer holds only its own thing, in plain words, and does not repeat what belongs in another box. The characters box is one list with a comma between people and the main character first, written as Name (who they are in a few words), Name (who they are in a few words). What stands in the way goes under the problem, not there. The big idea says what happens in this book, never how it was published. The boxes, format and pacing describe one book, so they must agree with each other and with every box the author already filled in: same names, same events in the same order and the same ending. Point to the exact people, places and objects named in the other boxes.';
const emptyBoxes=group=>[...document.querySelectorAll('#wsBody_'+group+' textarea:not([data-optional])')].filter(boxEmpty);
const optionsOf=id=>[...$(id).options].map(o=>o.value).filter(Boolean);
function emptyPicks(){
 return [...($('storyGenre').value==='Other'?[['storyGenre','','Genre']]:[]),...($('novelBookFormat').value?[]:[['novelBookFormat','','Format']])];
}
function markedAnswers(text){const found={};text.split(/(?=\[\[\s*\d+\s*\]\])/).forEach(part=>{const m=part.match(/^\[\[\s*(\d+)\s*\]\]([^]*)$/);if(m)found[m[1]]=m[2].trim()});return found}
const pickLine=b=>'[['+b.n+']] '+b.name+'. Answer with exactly one of: '+b.options.join(', ');
function pickedOption(b,answer){
 // Whole words only, so "Little" is not read as "All" and "Balanced" is not read as anything else.
 const said=String(answer||'').toLowerCase(),has=o=>(' '+said.replace(/[^\p{L}\p{N}]+/gu,' ')+' ').includes(' '+o.toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim()+' ');
 return b.options.filter(has).sort((a,c)=>c.length-a.length)[0];
}
function setPick(id,value){$(id).value=value;$(id).dispatchEvent(new Event('change',{bubbles:true}))}
async function fillPlanFromStory(group='plot'){
 if(!aiReady())return;
 const empty=emptyBoxes(group).map((e,i)=>({id:e.id,n:i+1,name:boxName(e),hint:e.dataset.example||'',max:fillLimit(e),options:PICKS[e.id]}));
 const picks=emptyPicks().map(([id,,name],i)=>({id,n:90+i,name,options:optionsOf(id)}));
 if(!empty.length&&!picks.length){showToast('Everything here is already set.');return}
 if(wordsIn($('storyBody').value)<80){showToast('Write a little more of the story first, so there is something to read.');return}
 const n=empty.length+picks.length;
 if(!await askFirst('Fill in from my story?','The AI reads this story and fills or chooses '+n+' empty part'+(n===1?'':'s')+'. It never changes what you set. This uses 1 credit.','Fill '+n+' part'+(n===1?'':'s')+' · 1 credit'))return;
 const btns=[...document.querySelectorAll('[data-fill="'+group+'"]')],label=btns[0].textContent,open=storyOpens;btns.forEach(b=>{b.disabled=true;b.textContent='Reading your story…'});aiBusy('Reading your story…');
 try{
  const content='These are blank story notes. Fill in each one with one plain, specific sentence, or a list of three or four things where the note asks for several, using facts from the manuscript. The number in {curly brackets} is the most words it may have. Fewer is better. Do not copy the curly brackets. For things that have not happened yet, give the most fitting next step for this exact story. '+LINKED+' Keep every [[number]] marker exactly as it is and write the answer after it.\n\n'+[...empty.map(b=>b.options?pickLine(b)+'. If none of them fits, answer with one short sentence instead':'[['+b.n+']] '+b.name+(b.hint?' ('+b.hint+')':'')+' {'+Math.round(b.max/7.5)+'}'),...picks.map(pickLine)].join('\n');
  const found=markedAnswers(await askAI({mode:'assist',action:'fill in',section:'Story notes',content,words:700,ask:'Fill in the numbered story notes for this story. Return every marker with its answer.'}));
  if(open!==storyOpens)throw new Error('You opened another story, so nothing was filled in.');
  // If the answer was cut off, leave its unfinished last box empty instead of saving half a sentence.
  const last=Math.max(...Object.keys(found).map(Number));if(last<Math.max(...empty.map(b=>b.n),...picks.map(b=>b.n))&&!/[.!?…"”’')\]]$/.test(found[last]||''))delete found[last];
  let done=0;
  for(const b of empty){
   let t=String(found[b.n]||'');for(const lead of [b.name,'('+b.hint+')'])if(t.toLowerCase().startsWith(lead.toLowerCase()))t=t.slice(lead.length).replace(/^[\s:.\-–—]+/,'');
   t=(b.id==='planCast'?peopleList:shortNote)(t.replace(/^\s*\{\d+[^}]*\}[\s:.\-–—]*|\s*\{\d+[^}]*\}\s*$/g,''),b.max);
   // A longer answer is the AI's own sentence, even when it holds the words of an option.
   if(b.options){const hit=pickedOption(b,t);if(hit&&t.length<=hit.length+12)t=hit}
   if(!t||isStockBlurb(t)||!boxEmpty($(b.id)))continue;fillBox(b.id,t);done++;
  }
  for(const b of picks){
   const hit=pickedOption(b,found[b.n]);if(hit){setPick(b.id,hit);done++}
  }
  showToast(done?'Filled '+done+' of '+n+' parts from your story. Read them over and fix anything that is off.':'The AI answered in a way the boxes could not use. Nothing was changed.');
 }catch(e){aiFailed(e,'Your boxes are unchanged.')}finally{aiBusy('');btns.forEach(b=>{b.disabled=false;b.textContent=label});refreshBoxes()}
}

/* ---- Chapters that number themselves ---- */
const NUMBER_WORDS=['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','thirteen','fourteen','fifteen','sixteen','seventeen','eighteen','nineteen'];
for(const ten of ['twenty','thirty','forty','fifty','sixty','seventy','eighty','ninety'])for(let i=0;i<10;i++)NUMBER_WORDS.push(ten+(i?'-'+NUMBER_WORDS[i]:''));
const CHAPTER_LINE=new RegExp('^(\\s*chapter\\s+)(\\d{1,3}|'+NUMBER_WORDS.slice(1).sort((a,b)=>b.length-a.length).join('|').replace(/-/g,'[- ]')+')(\\s*|\\s*[:.|\\-–—].{0,90})$','i');
let chaptersSeen=0;
const chapterNumber=t=>/^\d/.test(t)?Number(t):NUMBER_WORDS.indexOf(t.toLowerCase().replace(' ','-'));
function chapterLines(text){const out=[];let at=0;for(const line of text.split('\n')){const m=line.match(CHAPTER_LINE);if(m)out.push({at,line,m});at+=line.length+1}return out}
function firstChapterNumber(text,lines){
 // The first line may be its own heading. If not, the chapter name at the top of the page covers it.
 if(lines.length&&!text.slice(0,lines[0].at).trim())return chapterNumber(lines[0].m[2]);
 const top=$('chapterTitle').value.match(CHAPTER_LINE);return (top?chapterNumber(top[2]):1)+1;
}
function numberChapters(text,caret=0,first){
 const lines=chapterLines(text);let n=first??firstChapterNumber(text,lines),out='',from=0,move=0;
 for(const {at,line,m} of lines){
  if(chapterNumber(m[2])===n){n++;continue}
  const asWord=!/^\d/.test(m[2])&&n<NUMBER_WORDS.length,word=asWord?NUMBER_WORDS[n]:String(n);
  const number=!asWord?word:m[2]===m[2].toUpperCase()?word.toUpperCase():/^[A-Z]/.test(m[2])?word.replace(/(^|-)[a-z]/g,c=>c.toUpperCase()):word,next=m[1]+number+m[3];
  out+=text.slice(from,at)+next;from=at+line.length;if(from<=caret)move+=next.length-line.length;n++;
 }
 return {text:out+text.slice(from),caret:caret+move};
}
function setBody(text,caret){
 const ta=$('storyBody'),before=ta.value;recordEdit('storyBody',before,text);ta.value=text;chaptersSeen=chapterLines(text).length;
 ta.dispatchEvent(new Event('input',{bubbles:true}));if(caret!==undefined){ta.blur();ta.focus();ta.setSelectionRange(caret,caret)}
}
// A new heading is written the way the story already writes them: Chapter 2, Chapter Two or CHAPTER TWO.
function chapterStyle(text){const m=chapterLines(text)[0]?.m||$('chapterTitle').value.match(CHAPTER_LINE);return m?m[1].trim()+' '+m[2]:'Chapter 1'}
function chapterBreakAt(from,to){
 const v=$('storyBody').value,before=v.slice(0,from).trimEnd(),after=v.slice(to).trimStart();
 const lead=!before?'':/(?:\*\s*){3}$/.test(before)?before+'\n\n':before+'\n\n* * *\n\n',start=lead+chapterStyle(v)+'\n\n';
 // An empty page starts with whatever number the top of the page says.
 if(!before){const top=$('chapterTitle').value.match(CHAPTER_LINE),n=top?chapterNumber(top[2]):1,r=numberChapters('Chapter '+n+'\n\n'+after,('Chapter '+n+'\n\n').length);setBody(r.text,r.caret);return}
 const r=numberChapters(start+after,start.length);setBody(r.text,r.caret);
 const name=chapterLines(r.text.slice(0,r.caret)).pop();showToast((name?name.line.trim():'New chapter')+' added.');
}
function newChapter(){
 const ta=$('storyBody'),v=ta.value;if(ta.readOnly)return;let at=ta.selectionEnd;
 if(document.activeElement!==ta&&at===0)at=v.length;
 // Never cut a sentence in half: go to the end of the paragraph, unless the cursor is at the start of one.
 if(at>0&&v[at-1]!=='\n'){const end=v.indexOf('\n',at);at=end<0?v.length:end}
 chapterBreakAt(at,at);
}
$('storyBody').addEventListener('input',e=>{
 if(!/^insert(?:LineBreak|Paragraph)$/.test(e.inputType||''))return;
 const ta=$('storyBody'),end=ta.selectionStart,from=ta.value.lastIndexOf('\n',end-2)+1;
 if(/^\s*(?:new chapter|chapter break|chapter)\s*$/i.test(ta.value.slice(from,end)))chapterBreakAt(from,end);
});
$('storyBody').addEventListener('blur',()=>{
 // Only after a chapter was added or taken out, so numbers the writer chose on purpose stay put.
 const ta=$('storyBody'),count=chapterLines(ta.value).length;if(count===chaptersSeen||ta.readOnly)return;
 const next=numberChapters(ta.value).text;chaptersSeen=count;if(next!==ta.value){setBody(next);showToast('Chapter numbers updated.')}
});

// Undo and redo bring back exactly what was there, chapter numbers included.
for(const name of ['undoEdit','redoEdit']){const base=window[name];window[name]=()=>{base();chaptersSeen=chapterLines($('storyBody').value).length}}

/* ---- Title and word count on the page ---- */
const countBase=refreshWriteStrip;refreshWriteStrip=function(w){
 countBase(w);const n=chapterLines($('storyBody').value),text=$('storyBody').value,all=n.length+(n.length&&text.slice(0,n[0].at).trim()?1:0);
 $('wsChapters').textContent=Math.max(1,all);$('wsChapterWord').textContent=all>1?'chapters':'chapter';
 const t=$('storyTitle'),len=t.value.length;t.classList.toggle('long',len>20&&len<=30);t.classList.toggle('longer',len>30);
};
function showFontSample(){const p=$('fontSample');if(p){p.style.fontFamily=$('storyBody').style.fontFamily;p.style.fontSize=$('storyBody').style.fontSize}}
['formatFont','formatScreenSize'].forEach(id=>$(id).addEventListener('change',showFontSample));

/* ---- Keep the menu and the bar clear of the phone keyboard ---- */
{
 const root=document.documentElement,vv=window.visualViewport,touch=matchMedia('(pointer:coarse)');let tall=innerHeight,wide=innerWidth,timer=null;
 // A box that is only for reading, such as a bot's chapter, opens no keyboard.
 const typing=()=>{const a=document.activeElement;return !!a&&!a.readOnly&&a.inputMode!=='none'&&(a.tagName==='TEXTAREA'||(a.tagName==='INPUT'&&!/^(checkbox|radio|range|button|submit|file)$/.test(a.type)))};
 function place(late){
  if(innerWidth!==wide){wide=innerWidth;tall=innerHeight}tall=Math.max(tall,innerHeight);
  // Some phones shrink the page for the keyboard. Others lay the keyboard over it.
  // A phone showing the desktop site also zooms in on a box when it is tapped. Less of the page shows then, but that is no keyboard,
  // so the zoom is taken out before the missing height is measured.
  const z=vv?innerWidth/vv.width:1,zoomed=z>1.05&&vv.scale>0,left=vv?innerHeight-vv.height*(zoomed?z:1):0,covered=vv&&(zoomed||vv.scale<1.05);
  const over=covered?Math.max(0,left-(zoomed?0:vv.offsetTop)):0,shrunk=typing()&&tall-innerHeight>Math.max(150,tall*.2),up=(covered&&left>120&&typing())||over>120||shrunk;
  root.style.setProperty('--kb',over>120?Math.round(over)+'px':'0px');root.style.setProperty('--seen',Math.round((vv?.height||innerHeight)*(zoomed?z:1))+'px');
  // Menus that float are placed on the part of the page that shows, at the size they had before the zoom.
  document.body.classList.toggle('ws-zoomed',zoomed);
  // One finger moves around a page that is zoomed in. At its edge the same swipe goes to the next screen again.
  root.style.setProperty('--pan',!zoomed?'pan-y pinch-zoom':'pan-y pinch-zoom'+(vv.offsetLeft>3?' pan-left':'')+(vv.offsetLeft+vv.width<innerWidth-3?' pan-right':''));
  if(zoomed)for(const [k,v] of [['--vz',z],['--vl',vv.offsetLeft+'px'],['--vt',vv.offsetTop+'px'],['--vw',vv.width+'px'],['--vh',vv.height+'px'],['--vb',Math.max(0,innerHeight-vv.offsetTop-vv.height)+'px']])root.style.setProperty(k,v);
  document.body.classList.toggle('ws-kb',up);
  // If a touch screen gives no sign of its keyboard, the top half of the screen is the safe place.
  document.body.classList.toggle('ws-top',!up&&touch.matches&&late===true&&typing());
 }
 const soon=()=>{clearTimeout(timer);place();timer=setTimeout(()=>place(true),500)};
 vv?.addEventListener('resize',soon);vv?.addEventListener('scroll',()=>place(document.body.classList.contains('ws-top')));addEventListener('resize',soon);
 document.addEventListener('focusin',soon);document.addEventListener('focusout',()=>{clearTimeout(timer);timer=setTimeout(()=>place(true),250)});
 // Buttons here must not steal the focus: the bar would move with the keyboard before the tap lands.
 for(const id of ['askBar','writerFloatMenu','wsDock'])$(id).addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()});
}
['select','keyup','pointerup','input','blur'].forEach(ev=>$('storyBody').addEventListener(ev,refreshPick));document.addEventListener('selectionchange',refreshPick);
$('planCast').addEventListener('blur',()=>{
 // Only when the author leaves the box, and each pair of names once, so a comma taken out on purpose stays out.
 const el=$('planCast'),next=nameCommas(el.value);if(next===el.value||next===el.dataset.commas)return;
 el.dataset.commas=next;el.value=next;el.dispatchEvent(new Event('input',{bubbles:true}));
});
document.querySelectorAll('.ws-drawer textarea').forEach(e=>e.addEventListener('input',()=>{
 // Only this box's own count moves with each letter. The rest reads the whole story, so it waits for a pause.
 countBox(e);clearTimeout(boxesTimer);boxesTimer=setTimeout(refreshBoxes,250);
}));
$('storyBody').addEventListener('change',refreshBoxes);
const goWriteBase=go;go=function(page,back){goWriteBase(page,back);if(!$('write').classList.contains('active'))closeAskBar()};
chaptersSeen=chapterLines($('storyBody').value).length;refreshWriteStrip();refreshBoxes();showFontSample();
