// The Writing page's floating assistant button and its writer's tools: counts, find and replace, scene breaks.
(()=>{
const ta=$('storyBody'),onPage=()=>$('write').classList.contains('active');

/* ---- The assistant, put away as a round button ---- */
const bubble=document.createElement('button');bubble.type='button';bubble.id='asBubble';bubble.className='as-bubble';bubble.setAttribute('aria-label','Open the Storyvs Assistant');
bubble.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M10 3l1.900 5.600L17.500 10.500l-5.600 1.900L10 18l-1.900-5.600L2.500 10.500l5.600-1.900zM18.500 13.500l1 2.500 2.500 1-2.500 1-1 2.500-1-2.500-2.500-1 2.500-1z"/></svg>';
// Bot Writing has an assistant of its own, for the chapter that is open.
bubble.addEventListener('click',()=>{if($('bots').classList.contains('active'))$('bpAssistant').click();else toggleWriterMenu(true)});document.body.append(bubble);
const menuBase=toggleWriterMenu;toggleWriterMenu=function(show){
 menuBase(show);
 if($('writerFloatMenu').style.display!=='none')findBar(false);
};
const goBase=go;go=function(...a){goBase(...a);if(!onPage()){findBar(false);if($('writerFloatMenu').style.display!=='none')toggleWriterMenu(false)}if(!$('bots').classList.contains('active'))document.querySelectorAll('.bot-help').forEach(m=>{m.style.display='none'})};

/* ---- Find and replace ---- */
const bar=document.createElement('div');bar.id='findBar';bar.className='find-bar';bar.hidden=true;bar.setAttribute('role','dialog');bar.setAttribute('aria-label','Find and replace');
bar.innerHTML='<div class="fb-row"><input id="findText" aria-label="Find" placeholder="Find" autocomplete="off" enterkeyhint="search"><button type="button" data-f="prev" class="plain" aria-label="The one before">▲</button><button type="button" data-f="next" class="plain" aria-label="The next one">▼</button><button type="button" data-f="close">Close</button></div><p id="findCount" aria-live="polite"></p><div class="fb-row"><input id="findWith" aria-label="Change it to" placeholder="Change it to" autocomplete="off"></div><div class="fb-row fb-end"><button type="button" data-f="one">Change this one</button><button type="button" data-f="all">Change all</button></div>';
document.body.append(bar);
let at=-1;
const spots=()=>{
 const q=$('findText').value;if(!q)return [];
 // Matches in any mix of capitals. The search runs on the text itself, so every place it gives is a true one.
 return [...ta.value.matchAll(new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'gi'))].map(m=>[m.index,m.index+m[0].length]);
};
function tell(found=spots()){
 const q=$('findText').value,n=found.findIndex(s=>s[0]===at);
 $('findCount').textContent=!q?'Type a word to look for.':!found.length?'Not in this story.':(n<0?'':(n+1)+' of ')+found.length.toLocaleString()+(n<0?' found':'');
 bar.querySelector('[data-f=one]').disabled=n<0||ta.readOnly;bar.querySelector('[data-f=all]').disabled=!found.length||ta.readOnly;
 for(const f of ['prev','next'])bar.querySelector('[data-f='+f+']').disabled=!found.length;
}
function show(s,found){
 at=s[0];ta.focus({preventScroll:true});ta.setSelectionRange(s[0],s[1]);ta.scrollTop=Math.max(0,textTop(ta,s[0])-ta.clientHeight*.55);tell(found);
}
function step(dir){
 const found=spots();if(!found.length){tell(found);return}
 const from=at<0?(dir>0?ta.selectionStart-1:ta.selectionStart):at;
 show(dir>0?found.find(s=>s[0]>from)||found[0]:found.findLast(s=>s[0]<from)||found[found.length-1],found);
}
function change(all){
 const found=spots(),to=$('findWith').value;if(ta.readOnly||!found.length)return;
 const text=ta.value;
 if(all){
  let out='',last=0;for(const [a,b] of found){out+=text.slice(last,a)+to;last=b}
  const top=ta.scrollTop;setBody(out+text.slice(last));ta.scrollTop=top;at=-1;tell();
  showToast(found.length.toLocaleString()+(found.length===1?' place':' places')+' changed. Undo puts '+(found.length===1?'it':'them')+' back.');return;
 }
 const s=found.find(x=>x[0]===at);if(!s)return;
 replaceRange(s[0],s[1],to,s[0]+to.length,s[0]+to.length);at=s[0]+to.length-1;
 const left=spots();if(left.length)step(1);else{at=-1;tell(left)}
}
function findBar(open){
 if(bar.hidden===!open)return;
 bar.hidden=!open;document.body.classList.toggle('find-on',open);at=-1;
 if(open){toggleWriterMenu(false);tell();$('findText').focus({preventScroll:true});$('findText').select()}
}
bar.addEventListener('mousedown',e=>{if(e.target.closest('button'))e.preventDefault()}); // keep the keyboard up
bar.addEventListener('click',e=>{const f=e.target.closest('button')?.dataset.f;if(f==='next')step(1);if(f==='prev')step(-1);if(f==='one')change(false);if(f==='all')change(true);if(f==='close')findBar(false)});
$('findText').addEventListener('input',()=>{at=-1;tell()});
bar.addEventListener('keydown',e=>{if(e.key==='Escape')findBar(false);if(e.key==='Enter'&&e.target.id==='findText'){e.preventDefault();step(1)}});
ta.addEventListener('input',()=>{if(!bar.hidden)tell()});

/* ---- The tools sheet ---- */
function sceneBreak(){
 if(ta.readOnly)return;
 const v=ta.value,before=v.slice(0,ta.selectionEnd).replace(/\s+$/,''),after=v.slice(ta.selectionEnd).replace(/^\s+/,'');
 const head=before+(before?'\n\n':'')+'* * *\n\n';setBody(head+after,head.length);
 ta.scrollTop=Math.max(0,textTop(ta,head.length)-ta.clientHeight*.55);showToast('Scene break added.');
}
window.writerTools=writerTools;
function writerTools(){
 const text=ta.value,words=countWords(text),caret=ta.selectionStart,heads=chapterLines(text);
 const next=heads.findIndex(h=>h.at>caret),a=next===0?0:heads[(next<0?heads.length:next)-1]?.at??0,b=next<0?text.length:heads[next].at,here=countWords(text.slice(a,b));
 const today=streak().today,pc=Math.min(100,Math.round(today/DAILY_GOAL*100)),mins=Math.max(1,Math.round(words/230));
 const num=(n,label)=>'<div><b>'+n.toLocaleString()+'</b><span>'+label+'</span></div>',item=(act,label,cls='')=>'<button type="button" class="'+cls+'" data-act="'+act+'">'+label+'</button>';
 const back=document.createElement('div');back.className='story-menu-backdrop';
 back.innerHTML='<div class="story-menu" role="dialog" aria-modal="true" aria-label="Writer\'s tools"><h3>Writer’s tools</h3><div class="wt-nums">'+num(words,'words in the story')+num(here,'words in this chapter')+num(Math.ceil(words/250),'book pages, about')+num(mins,mins===1?'minute to read':'minutes to read')+'</div><div class="wt-goal"><b>Today: '+today.toLocaleString()+' of '+DAILY_GOAL+' words</b><div class="bar"><i style="width:'+pc+'%"></i></div></div><div class="story-menu-grid">'+item('find','Find and replace')+item('scene','Scene break')+item('list','Chapters')+item('notes','Plot and notes')+item('look','Letters and page')+item('focus',document.body.classList.contains('ws-focus')?'Leave focus mode':'Focus mode')+item('close','Close','wide')+'</div></div>';
 back.addEventListener('click',e=>{
  const act=e.target.closest('button')?.dataset.act;if(e.target!==back&&!act)return;back.remove();
  if(act==='find')findBar(true);if(act==='scene')sceneBreak();if(act==='list')chapterList();if(act==='notes')wsDrawer('plot');if(act==='look')wsDrawer('format');if(act==='focus')toggleFocusMode();
 });
 back.addEventListener('keydown',e=>{if(e.key==='Escape')back.remove()});
 document.body.append(back);back.querySelector('button').focus({preventScroll:true});
}
refreshWriteStrip();
})();
