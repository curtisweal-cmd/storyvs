// Swipe left or right to move between the main screens, in the same order as the bottom bar.
// Inside a smaller screen (a story, Artist's Corner, Admin, an Account panel) swiping right goes back out of it.
{
// A swipe may start anywhere, also at the edge, where a thumb often starts: if the phone wants the edge for its own back swipe, it cancels the touch.
const FAR=45,SLOW=1000,SLANT=1.3; // A slower drag is a long press or a text highlight. A thumb moves in a curve, so some slant is fine.
const order=[...document.querySelectorAll('.nav button[data-page]')].map(b=>b.dataset.page);
const parent={read:'stories',art:'community',admin:'settings'};
let from=null;
const scrollsSideways=el=>{for(;el&&el!==document.body;el=el.parentElement)if(el.scrollWidth>el.clientWidth+1&&/auto|scroll/.test(getComputedStyle(el).overflowX))return true;return false};
const highlighted=()=>{const el=document.activeElement;return String(getSelection())!==''||el?.id==='storyBody'&&el.selectionStart!==el.selectionEnd};
// Nothing moves while the keyboard, focus mode, a menu or the assistant is open, or while words are highlighted.
const busy=()=>$('writerFloatMenu').style.display!=='none'||document.body.matches('.ws-kb,.ws-focus')||!!document.querySelector('.ws-drawer.on,.side.on,.story-menu-backdrop')||(window.visualViewport?.scale||1)>1.05||highlighted();
function slideIn(dir){
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 // Parts pinned to the screen stay still: moving the page around them would make them jump.
 for(const el of document.querySelector('.page.active').children)if(getComputedStyle(el).position!=='fixed')el.animate([{opacity:.2,transform:`translateX(${dir*28}px)`},{opacity:1,transform:'none'}],{duration:180,easing:'ease-out'});
}
// At the first and last screen there is nowhere further to go. The page gives a little, so it doesn't seem stuck.
function nudge(dir){
 if(matchMedia('(prefers-reduced-motion:reduce)').matches)return;
 for(const el of document.querySelector('.page.active').children)if(getComputedStyle(el).position!=='fixed')el.animate([{transform:'none'},{transform:`translateX(${dir*-22}px)`},{transform:'none'}],{duration:220,easing:'ease-out'});
}
function swipe(dir){
 const page=document.querySelector('.page.active'),at=order.indexOf(page.id),view=page.dataset.view;
 if(at<0||view&&view!=='home'){
  if(dir>0)return;
  if(at<0)go(parent[page.id]||'write');else showView(page.id,'home');
 }else{
  if(!order[at+dir]){nudge(dir);return}
  go(order[at+dir]);
 }
 slideIn(dir);
}
document.addEventListener('touchstart',e=>{
 const t=e.touches[0],el=e.target;from=null;
 if(e.touches.length>1||!el.closest?.('main')||el.closest('.ws-tabs,.ws-shade,[role=dialog],input[type=range]')||busy()||scrollsSideways(el))return;
 from={x:t.clientX,y:t.clientY,at:e.timeStamp};
},{passive:true});
document.addEventListener('touchcancel',()=>{from=null},{passive:true});
document.addEventListener('touchend',e=>{
 const s=from,t=e.changedTouches[0];from=null;
 if(!s||e.timeStamp-s.at>SLOW||busy())return;
 const x=t.clientX-s.x,y=t.clientY-s.y;
 if(Math.abs(x)>=FAR&&Math.abs(x)>SLANT*Math.abs(y))swipe(x<0?1:-1);
},{passive:true});
}
