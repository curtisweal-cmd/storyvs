// Keeps a story safe when a lot of it disappears at once.
// On a phone, one key typed over a highlight deletes everything in it, and autosave then stores the shorter story.
// So the longer text is kept as a saved version, and a bar offers to put it back.
{
const ta=$('storyBody'),BIG_CUT=150,SLOW_CUT=600,SPACING=10*60*1000;
let longest=ta.value,last=ta.value,keptFor=null,keptAt=0,timer=null;
const bar=document.createElement('div');bar.className='read-bar cut-bar';bar.hidden=true;bar.setAttribute('role','status');
bar.innerHTML='<span></span><button type="button" data-back>Put back</button><button type="button" data-ok aria-label="Close this message">OK</button>';document.body.append(bar);
bar.addEventListener('mousedown',e=>e.preventDefault());
const hide=()=>{bar.hidden=true;clearTimeout(timer)};
const follow=()=>{longest=last=ta.value};
function lost(before){
 const words=Math.max(1,wordsIn(before)-wordsIn(ta.value)),id=String(editingId??'new');
 // The first of several cuts has the most text in it, and only three versions are kept, so later ones don't push it out.
 if(keptFor!==id||Date.now()-keptAt>SPACING){keptFor=id;keptAt=Date.now();saveStoryVersion(before).catch(e=>console.warn('Keeping the longer text:',e))}
 bar.querySelector('span').textContent=words.toLocaleString()+(words===1?' word was':' words were')+' taken out';
 bar.querySelector('[data-back]').onclick=()=>{hide();setBody(before);showToast('Your words are back.')};
 bar.querySelector('[data-ok]').onclick=hide;
 bar.hidden=false;clearTimeout(timer);timer=setTimeout(hide,45000);
}
ta.addEventListener('input',e=>{
 const now=ta.value;
 // The app's own changes (AI edits, undo, chapter breaks) are asked for, and Undo covers them.
 if(!e.isTrusted){follow();return}
 if(last.length-now.length>=BIG_CUT){const before=last;follow();lost(before);return}
 if(longest.length-now.length>=SLOW_CUT){const before=longest;follow();lost(before);return}
 last=now;if(now.length>=longest.length)longest=now;
});
// Text put in by opening a story sends no event, so start afresh whenever the box is entered or a story opens.
ta.addEventListener('beforeinput',()=>{if(ta.value!==last)follow()});
const editBase=editStory;editStory=function(id,back){
 const was=String(editingId);editBase(id,back);if(String(editingId)===was)return;
 // Undo belongs to one story. Without this, Undo could put the last story's text into this one.
 Object.keys(editHistory).forEach(k=>delete editHistory[k]);activeEditId='storyBody';refreshHistory();hide();follow();
};
const clearBase=clearEditor;clearEditor=function(){clearBase();hide();follow()};
}
