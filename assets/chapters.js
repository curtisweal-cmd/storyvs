// Auto chapters: puts chapter breaks into a long story at natural stopping places.
// Runs on the phone, uses no AI and no credits, and never changes a word of the story.
const CHAPTER_SIZES=[['Short',1000],['Medium',2600],['Long',4000]];
const SCENE_LINE=/^\s*(?:[*#~•⁂-]\s*){3,}$|^\s*⁂\s*$/;
// Headings the app does not number but the writer put there: they are left alone and start a section too.
const OTHER_HEADING=/^\s*(?:#{1,3}\s+\S.{0,90}|(?:prologue|epilogue|interlude)\b[^.!?]{0,60}|(?:chapter|part|book)\s+(?:[ivxlc]+|\d+|one|two|three|four|five|six|seven|eight|nine|ten)\b[^.!?]{0,90})$/i;
const SENTENCE_END=/[.!?…][*_"”’»')\]]*$/,SPEECH=/^\s*(?:["“„«—{]|\*{0,2}["“])/;
const TIME_MOVES=/^\s*(?:(?:early|late|later)\b[^.]{0,30}\b(?:morning|day|night|evening|afternoon|week|month|year)|(?:the|that|this) (?:(?:next|following|same|first|second|third|last) )?(?:morning|day|night|evening|afternoon|week|month|year|winter|spring|summer|autumn|fall)\b|(?:meanwhile|elsewhere|afterwards?|later)\b|(?:by|at) (?:dawn|dusk|noon|midday|midnight|nightfall|sunrise|sunset|morning|evening)\b|(?:\S+ ){1,4}(?:minutes|hours?|days?|nights?|weeks?|months?|years?) (?:later|passed|after|went by)\b|(?:when|as) (?:dawn|morning|night|evening|the sun)\b|(?:back|far away|across town|on the other side) )/i;
const countWords=t=>(t.match(/\S+/g)||[]).length;

// Places where the story may be cut, with how good each one is (lower is better).
function chapterStops(text,from,to){
 const lines=[];let at=from;for(const line of text.slice(from,to).split('\n')){if(line.trim())lines.push({at,end:at+line.length,line});at+=line.length+1}
 const stops=[];let words=0;
 lines.forEach((l,i)=>{
  const n=countWords(l.line);
  // One enormous paragraph, as in pasted text: the end of a sentence outside speech will do.
  if(n>400){
   for(const m of l.line.matchAll(/[.!?…][*_"”’»')\]]*(\s+)(?=[\p{Lu}])/gu)){
    const before=l.line.slice(0,m.index+m[0].length-m[1].length),straight=(before.match(/"/g)||[]).length,open=(before.match(/[“„«]/g)||[]).length-(before.match(/[”»]/g)||[]).length;
    if(straight%2||open>0||/(?:^|[\s(])(?:Mr|Mrs|Ms|Dr|St|Prof|Sr|Jr|Mt|vs|\p{Lu})\.$/u.test(before)||/(?:\*\*|__)/.test(before)&&((before.match(/\*\*/g)||[]).length%2||(before.match(/__/g)||[]).length%2))continue;
    stops.push({at:l.at+before.length,words:words+countWords(before),cost:.6});
   }
  }
  words+=n;const next=lines[i+1];if(!next||SCENE_LINE.test(next.line))return;
  if(SCENE_LINE.test(l.line)){if(i)stops.push({at:l.end,words,cost:-.15});return}
  if(!SENTENCE_END.test(l.line.trimEnd())||/^\s*\p{Ll}/u.test(next.line)||/^\s*(?:[-•]|\d+[.)])\s/.test(next.line))return;
  stops.push({at:l.end,words,cost:(TIME_MOVES.test(next.line)?.05:.25)+(SPEECH.test(l.line)||SPEECH.test(next.line)?.25:0)});
 });
 return {stops,words};
}
// The set of stops that keeps every chapter near the wanted length and prefers the ends of scenes.
function pickStops(stops,total,size){
 if(total<size*1.4)return [];
 const all=[{at:-1,words:0,cost:0},...stops,{at:-1,words:total,cost:0}],best=[{score:0,prev:-1}];
 for(let j=1;j<all.length;j++){
  let score=Infinity,prev=0;
  for(let i=j-1;i>=0;i--){
   const len=all[j].words-all[i].words;if(len>size*3&&score<Infinity)break;
   const s=best[i].score+(len/size-1)**2+(len<size*.5?10:0)+all[j].cost;if(s<score){score=s;prev=i}
  }
  best.push({score,prev});
 }
 const out=[];for(let j=best[all.length-1].prev;j>0;j=best[j].prev)out.unshift(all[j]);return out;
}
// Works out the whole new text without touching the page. Chapters already there stay where they are.
function planChapters(text,size){
 const old=chapterLines(text),starts=[0];let at=0;
 for(const line of text.split('\n')){if(CHAPTER_LINE.test(line)||OTHER_HEADING.test(line)&&!SCENE_LINE.test(line))starts.push(at);at+=line.length+1}
 const marks=[...new Set(starts)],picked=[];
 marks.forEach((from,i)=>{
  const head=CHAPTER_LINE.test(text.slice(from).split('\n',1)[0])||OTHER_HEADING.test(text.slice(from).split('\n',1)[0]),body=head?from+(text.slice(from).split('\n',1)[0].length):from;
  const {stops,words}=chapterStops(text,body,marks[i+1]??text.length);picked.push(...pickStops(stops,words,size));
 });
 let out='',done=0;const style=chapterStyle(text);
 for(const p of picked){
  const before=text.slice(done,p.at).trimEnd(),last=before.slice(before.lastIndexOf('\n')+1);
  out+=before+(SCENE_LINE.test(last)?'':'\n\n* * *')+'\n\n'+style+'\n\n';done=p.at+text.slice(p.at).match(/^\s*/)[0].length;
 }
 out+=text.slice(done);
 // A story that already has numbers and gets nothing new before them keeps its first number.
 const lead=old.length&&!picked.some(p=>p.at<old[0].at)?chapterNumber(old[0].m[2]):undefined;
 const next=picked.length?numberChapters(out,0,lead).text:text,now=chapterLines(next),list=[];
 // Which headings are new: count along both lists.
 let fresh=picked.map(p=>p.at),olds=old.map(o=>o.at),k=0;
 const isNew=[];while(fresh.length||olds.length){if(!olds.length||fresh.length&&fresh[0]<olds[0]){isNew.push(true);fresh.shift()}else{isNew.push(false);olds.shift()}}
 const body=(from,to)=>next.slice(from,to).split('\n').filter(l=>l.trim()&&!SCENE_LINE.test(l)).join('\n').trim();
 const lead0=body(0,now[0]?.at??next.length);if(lead0)list.push({name:$('chapterTitle').value.trim()||'Chapter 1',text:lead0,fresh:false});
 for(const c of now)list.push({name:c.line.trim(),text:body(c.at+c.line.length,now[k+1]?.at??next.length),fresh:isNew[k++]});
 return {text:next,added:picked.length,renumbered:old.some(o=>!next.includes(o.line)) ,list:list.map(c=>({name:c.name,fresh:c.fresh,words:countWords(c.text),start:c.text.split('\n',1)[0]}))};
}

function autoChapters(){
 const ta=$('storyBody'),text=ta.value;
 if(ta.readOnly){showToast('Wait until the AI is done.');return}
 if(!text.trim()){showToast('Write or paste your story first.');return}
 let size=CHAPTER_SIZES[1][1],plan=null;
 // The longest shorter setting that would split something, if there is one.
 const shorter=from=>CHAPTER_SIZES.map(s=>s[1]).filter(w=>w<from).reverse().find(w=>planChapters(text,w).added);
 if(!planChapters(text,size).added)size=shorter(size)||CHAPTER_SIZES[0][1];
 const back=document.createElement('div');back.className='story-menu-backdrop';
 back.innerHTML='<div class="story-menu auto-ch" role="dialog" aria-modal="true" aria-label="Auto chapters"><h3>Auto chapters</h3><p>Breaks go where a scene or paragraph ends. Your words stay the same. Free, no credits.</p><div class="bw-chips" role="group" aria-label="Chapter length">'+CHAPTER_SIZES.map(([n,w])=>'<button type="button" class="bw-chip" data-size="'+w+'">'+n+'<small>about '+w.toLocaleString()+' words</small></button>').join('')+'</div><p class="auto-sum" role="status"></p><ol class="auto-list" tabindex="0" aria-label="Chapters"></ol><div class="story-menu-grid"><button type="button" data-act="close">Cancel</button><button type="button" class="auto-go" data-act="go"></button></div></div>';
 const show=()=>{
  plan=planChapters(text,size);const n=plan.added,next=n?0:shorter(size),long=plan.list.map(c=>c.words),most=Math.max(...long),least=Math.min(...long);
  const now=long.length===1?'This story is one chapter of '+most.toLocaleString()+' words':'Your '+long.length+' chapters are '+(least===most?'':least.toLocaleString()+' to ')+most.toLocaleString()+' words long';
  back.querySelectorAll('[data-size]').forEach(b=>{const on=Number(b.dataset.size)===size;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  back.querySelector('.auto-sum').textContent=n?'Adds '+n+(n===1?' chapter break':' chapter breaks')+'. Your story will have '+plan.list.length+' chapters.'+(plan.renumbered?' Later chapters get new numbers to match.':''):now+(next?', so none needs splitting at this length. A shorter length would.':', which is already short. Auto chapters only splits chapters of about '+(CHAPTER_SIZES[0][1]*1.4).toLocaleString()+' words or more. Use + Chapter to add a break yourself.');
  back.querySelector('.auto-list').innerHTML=plan.list.map(c=>'<li'+(c.fresh?' class="new"':'')+'><b>'+escapeHtml(c.name)+(c.fresh?' <i>new</i>':'')+'</b><span>'+c.words.toLocaleString()+' words</span><em>'+escapeHtml(c.start.length>90?c.start.slice(0,88).trimEnd()+'…':c.start)+'</em></li>').join('');
  back.querySelector('.auto-list').scrollTop=0;
  const go=back.querySelector('.auto-go');go.hidden=!n&&!next;go.dataset.act=n?'go':'shorter';go.dataset.next=next||'';go.textContent=n?'Add '+n+(n===1?' break':' breaks'):'Use shorter chapters';
  back.querySelector('[data-act=close]').textContent=n||next?'Cancel':'Close';back.querySelector('[data-act=close]').classList.toggle('wide',go.hidden);
 };
 back.addEventListener('click',e=>{
  const b=e.target.closest('button');if(b?.dataset.size){size=Number(b.dataset.size);show();return}
  if(b?.dataset.act==='shorter'){size=Number(b.dataset.next);show();return}
  if(e.target!==back&&!b?.dataset.act)return;back.remove();if(b?.dataset.act!=='go')return;
  if(ta.value!==text||ta.readOnly){showToast('The story changed, so nothing was added. Open Auto chapters again.');return}
  setBody(plan.text);showToast(plan.added+(plan.added===1?' chapter break':' chapter breaks')+' added. The Undo arrow takes '+(plan.added===1?'it':'them')+' out.');
 });
 back.addEventListener('keydown',e=>{if(e.key==='Escape')back.remove()});
 show();document.body.append(back);back.querySelector('.bw-chip.on').focus({preventScroll:true});
}

/* ---- The chapter count at the top opens a list; a tap goes to that chapter ---- */
// How far down the writing box a place in the text sits. A hidden copy of the box, with the same width and font, is measured.
function textTop(ta,at){
 const c=getComputedStyle(ta),d=document.createElement('div'),mark=document.createElement('span');
 for(const k of ['fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','wordSpacing','textAlign','textIndent','textTransform','hyphens','paddingTop','paddingRight','paddingBottom','paddingLeft','overflowWrap','wordBreak','tabSize'])d.style[k]=c[k];
 d.style.cssText+=';position:absolute;visibility:hidden;left:-9999px;top:0;border:0;box-sizing:border-box;white-space:pre-wrap;width:'+ta.clientWidth+'px';
 // The heading's own line follows the mark, so the line it sits on is laid out as in the box.
 d.append(ta.value.slice(0,at),mark,ta.value.slice(at).split('\n',1)[0]||' ');mark.textContent='\u200b';
 document.body.append(d);const top=mark.offsetTop;d.remove();return top;
}
function goToChapter(at){
 const ta=$('storyBody');ta.setSelectionRange(at,at);ta.scrollTop=at?Math.max(0,textTop(ta,at)-12):0;window.scrollTo(0,0);
}
function chapterList(){
 const text=$('storyBody').value,heads=chapterLines(text),list=[];
 if(!heads.length||text.slice(0,heads[0].at).trim())list.push({name:$('chapterTitle').value.trim()||'Chapter 1',at:0,from:0});
 for(const h of heads)list.push({name:h.line.trim(),at:h.at,from:h.at+h.line.length});
 const back=document.createElement('div');back.className='story-menu-backdrop';
 back.innerHTML='<div class="story-menu auto-ch" role="dialog" aria-modal="true" aria-label="Chapters"><h3>Chapters</h3><p>'+(list.length>1?'Tap one to go to it.':'One chapter so far. Tap + Chapter on the bar to start the next one.')+'</p><ol class="auto-list ch-list">'+list.map((c,i)=>'<li><button type="button" data-at="'+c.at+'"><b>'+escapeHtml(c.name)+'</b><span>'+countWords(text.slice(c.from,list[i+1]?.at??text.length).split('\n').filter(l=>!SCENE_LINE.test(l)).join('\n')).toLocaleString()+' words</span></button></li>').join('')+'</ol><div class="story-menu-grid"><button type="button" data-act="auto">Auto chapters</button><button type="button" data-act="close">Close</button></div></div>';
 back.addEventListener('click',e=>{
  const b=e.target.closest('button');if(e.target!==back&&!b)return;back.remove();
  if(b?.dataset.at)goToChapter(Number(b.dataset.at));else if(b?.dataset.act==='auto')autoChapters();
 });
 back.addEventListener('keydown',e=>{if(e.key==='Escape')back.remove()});
 document.body.append(back);back.querySelector('button').focus({preventScroll:true});
}

/* ---- Chapter headings that stand out ----
   A writing box can only show plain letters, all alike. So a gold and dark sign is laid over each heading line and moves with
   the page. The words underneath are not touched, and the sign steps aside while the cursor is on that line. */
{
const ta=$('storyBody'),wrap=document.createElement('div'),layer=document.createElement('div'),strip=document.createElement('div'),mirror=document.createElement('div');
wrap.className='ta-wrap';layer.className='ch-signs';layer.setAttribute('aria-hidden','true');mirror.className='ch-mirror';mirror.setAttribute('aria-hidden','true');
ta.before(wrap);layer.append(strip);wrap.append(ta,layer,mirror);
let signs=[],drawn=null,timer=null;
function scroll(){strip.style.transform='translateY('+-ta.scrollTop+'px)'}
function caret(){
 const on=document.activeElement===ta,a=ta.selectionStart,b=ta.selectionEnd;
 for(const s of signs)s.el.classList.toggle('away',on&&a<=s.to&&b>=s.at);
}
function draw(){
 timer=null;const text=ta.value;if(!ta.clientWidth)return;
 const c=getComputedStyle(ta),look=[c.fontFamily,c.fontSize,c.lineHeight,c.textAlign,c.hyphens,c.padding,ta.clientWidth].join('|');
 layer.style.height=ta.clientHeight+'px';layer.style.width=ta.clientWidth+'px';
 if(drawn&&drawn.text===text&&drawn.look===look){scroll();caret();return}
 drawn={text,look};signs=[];strip.replaceChildren();const heads=chapterLines(text);
 if(!heads.length){mirror.replaceChildren();return}
 for(const k of ['fontFamily','fontSize','fontWeight','fontStyle','lineHeight','letterSpacing','wordSpacing','textAlign','hyphens','paddingTop','paddingRight','paddingBottom','paddingLeft','overflowWrap','wordBreak','tabSize'])mirror.style[k]=c[k];
 mirror.style.width=ta.clientWidth+'px';
 const parts=[],marks=[];let from=0;
 for(const h of heads){
  // The row of stars just above belongs to the same break, so the sign covers it too.
  const stars=text.slice(from,h.at).match(/(?:^|\n)([ \t]*(?:[*#~-][ \t]*){3,})\n\s*$/),at=stars?h.at-(stars[0].length-stars[0].indexOf(stars[1])):h.at,to=h.at+h.line.length;
  const span=document.createElement('span');span.textContent=text.slice(at,to);parts.push(text.slice(from,at),span);marks.push({span,at,to,stars:!!stars,line:h.line.trim(),m:h.m});from=to;
 }
 // What follows the last heading can't move the ones above it.
 mirror.replaceChildren(...parts);
 const row=parseFloat(c.lineHeight)||parseFloat(c.fontSize)*1.7,base=mirror.getBoundingClientRect().top;
 for(const k of marks){
  const r=k.span.getClientRects(),first=r[0],last=r[r.length-1];if(!first)continue;
  const mid=(first.top+first.bottom)/2-base-row/2,end=(last.top+last.bottom)/2-base+row/2,blankAbove=!k.stars&&/\n[ \t]*\n$/.test(text.slice(0,k.at)),blankBelow=/^\n[ \t]*(?:\n|$)/.test(text.slice(k.to));
  const top=mid-(blankAbove?row*.45:0),el=document.createElement('div'),name=k.line.slice(k.line.indexOf(k.m[2])+k.m[2].length).replace(/^\s*[:.|\-–—]+\s*/,'');
  el.className='ch-sign';el.style.top=top+'px';el.style.height=end-top+(blankBelow?row*.45:0)+'px';
  const b=document.createElement('b');b.textContent=k.line.slice(0,k.line.indexOf(k.m[2])+k.m[2].length);el.append(b);
  if(name){const i=document.createElement('span');i.textContent=name;el.append(i)}
  strip.append(el);signs.push({el,at:k.at,to:k.to});
 }
 mirror.replaceChildren();scroll();caret();
}
const soon=()=>{timer??=setTimeout(draw,120)};
ta.addEventListener('scroll',scroll,{passive:true});ta.addEventListener('input',()=>{
 // Signs below the typing place would sit wrong until the next drawing, so draw at once when the text is short enough to be quick.
 if(ta.value.length<60000){clearTimeout(timer);timer=null;requestAnimationFrame(draw)}else soon();
});
for(const ev of ['focus','blur','keyup','pointerup','select'])ta.addEventListener(ev,caret);document.addEventListener('selectionchange',caret);
new ResizeObserver(soon).observe(ta);new MutationObserver(soon).observe(ta,{attributes:true,attributeFilter:['style','class']});
document.fonts?.addEventListener('loadingdone',()=>{drawn=null;soon()});
// Opening a story or restoring a version sets the text without an event, but always refreshes the strip above the page.
const stripBase=refreshWriteStrip;refreshWriteStrip=function(w){stripBase(w);soon()};
const openBase=editStory;editStory=function(...a){openBase(...a);soon()};const goBase=go;go=function(...a){goBase(...a);soon()};
soon();
// The reading page gets the same break.
const readerBase=buildReader;buildReader=function(s){
 readerBase(s);for(const p of document.querySelectorAll('#readBody p')){const t=p.textContent.trim();if(CHAPTER_LINE.test(t))p.classList.add('ch-head');else if(SCENE_LINE.test(t))p.classList.add('scene-stars')}
};
}
