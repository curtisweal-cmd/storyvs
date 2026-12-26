/* The Writing screen: which chapter the writer is in, the small arrow on the Storyvs AI bar, and the space above the phone's keyboard. */
(()=>{
 const ta=$('storyBody'),body=document.body,root=document.documentElement,vv=window.visualViewport;

 /* ---- The chapter in the strip: its number, and its name when it has one ---- */
 let heads=[],timer=null;
 function showChapter(){
  const at=ta.selectionStart;let line=$('chapterTitle').value.trim()||'Chapter 1';
  for(const h of heads)if(h.at<=at)line=h.line.trim();else break;
  const m=line.match(CHAPTER_LINE),rest=m?m[3].replace(/^[\s:.|\-–—]+/,'').trim():line,count=$('wsChapters').textContent;
  $('wsChapNow').textContent=m?'Chapter '+m[2]:'Chapter 1';
  $('wsChapName').textContent=rest||(count==='1'?'1 chapter':'of '+count+' chapters');
 }
 const base=refreshWriteStrip;refreshWriteStrip=function(w){base(w);heads=chapterLines(ta.value);showChapter()};
 for(const ev of ['pointerup','keyup','focus'])ta.addEventListener(ev,()=>{clearTimeout(timer);timer=setTimeout(showChapter,150)});
 $('chapterTitle').addEventListener('input',showChapter);

 /* ---- The small arrow: Play, Assistant, Writer's tools and Options ---- */
 const more=on=>{$('wsMore').hidden=!on;$('waMore').setAttribute('aria-expanded',String(on))};
 $('waMore').addEventListener('click',()=>more($('wsMore').hidden));
 $('wsMore').addEventListener('click',e=>{if(e.target.closest('button'))more(false)});

 /* ---- Keyboard open: the page, the Storyvs AI bar and the toolbar all fit above it. The less room, the fewer extras. ---- */
 let was='';
 function fit(){
  const up=body.classList.contains('ws-kb')&&$('write').classList.contains('active'),zoomed=body.classList.contains('ws-zoomed');
  const big=parseFloat(getComputedStyle(root).getPropertyValue('--big'))||1,room=(parseFloat(root.style.getPropertyValue('--seen'))||innerHeight)/big;
  body.classList.toggle('wk-notitle',up&&room<600);body.classList.toggle('wk-nostatus',up&&room<500);body.classList.toggle('wk-nostrip',up&&room<430);
  // Some phones slide the page up instead of making it shorter. The page follows, so its top stays in sight.
  root.style.setProperty('--slid',up&&!zoomed&&vv?Math.round(vv.offsetTop)+'px':'0px');
  const now=up?String(Math.round(room)):'';if(now===was)return;was=now;
  if(!up)return;
  if(scrollY)scrollTo(0,0);
  if(document.activeElement===ta){const {y,line}=caretPlace(),low=ta.clientHeight-line*1.5;if(y>low||y<0)ta.scrollTop+=y-Math.max(0,low-line)}
 }
 new MutationObserver(fit).observe(body,{attributes:true,attributeFilter:['class']});
 vv?.addEventListener('resize',fit);vv?.addEventListener('scroll',fit);addEventListener('resize',fit);
 refreshWriteStrip();
})();
