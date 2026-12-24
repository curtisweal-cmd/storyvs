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
const still=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
// Parts pinned to the screen stay still: moving the page around them would make them jump.
const parts=()=>[...document.querySelector('.page.active').children].filter(el=>getComputedStyle(el).position!=='fixed');
let held=null,shift=0,frame=0; // The parts under the finger, and how far they have moved.
const place=()=>{frame=0;held?.forEach(el=>{el.style.transform=`translate3d(${shift}px,0,0)`})};
function drag(x){
 held??=parts();shift=x;frame||=requestAnimationFrame(place);
}
// Lets go of the page. It glides back unless a new page is about to take its place.
function letGo(glide){
 if(!held)return;
 cancelAnimationFrame(frame);frame=0;
 for(const el of held){el.style.transform='';if(glide&&!still())el.animate([{transform:`translate3d(${shift}px,0,0)`},{transform:'none'}],{duration:200,easing:'cubic-bezier(.2,.8,.2,1)'})}
 held=null;shift=0;
}
function slideIn(dir){
 if(still())return;
 const wide=innerWidth*.45;
 for(const el of parts())el.animate([{opacity:.4,transform:`translate3d(${dir*wide}px,0,0)`},{opacity:1,transform:'none'}],{duration:240,easing:'cubic-bezier(.2,.8,.2,1)'});
}
// Is there a page that way? At the first and last screen the page only gives a little, so it doesn't seem stuck.
function canGo(dir){
 const page=document.querySelector('.page.active'),at=order.indexOf(page.id),view=page.dataset.view;
 return at<0||view&&view!=='home'?dir<0:!!order[at+dir];
}
function swipe(dir){
 const page=document.querySelector('.page.active'),at=order.indexOf(page.id),view=page.dataset.view;
 if(at<0||view&&view!=='home'){
  if(dir>0)return;
  if(at<0)go(parent[page.id]||'write');else showView(page.id,'home');
 }else{
  if(!order[at+dir])return;
  go(order[at+dir]);
 }
 slideIn(dir);
}
document.addEventListener('touchstart',e=>{
 const t=e.touches[0],el=e.target;from=null;letGo(true);
 if(e.touches.length>1||!el.closest?.('main')||el.closest('.ws-tabs,.ws-shade,[role=dialog],input[type=range]')||busy()||scrollsSideways(el))return;
 from={x:t.clientX,y:t.clientY,at:e.timeStamp,moving:false};
},{passive:true});
document.addEventListener('touchmove',e=>{
 const s=from;if(!s||still())return;
 const t=e.touches[0],x=t.clientX-s.x,y=t.clientY-s.y;
 if(!s.moving){
  // Too slow to start: a long press or a text highlight, not a swipe.
  if(e.timeStamp-s.at>350||Math.abs(y)>12&&Math.abs(y)*SLANT>Math.abs(x)){from=null;return}
  if(Math.abs(x)<10||Math.abs(x)<=SLANT*Math.abs(y))return;
  if(busy()){from=null;return}
  s.moving=true;s.start=x;
 }
 const d=x-s.start;drag(canGo(d<0?1:-1)?d:d*.2);
},{passive:true});
document.addEventListener('touchcancel',()=>{from=null;letGo(true)},{passive:true});
document.addEventListener('touchend',e=>{
 const s=from,t=e.changedTouches[0];from=null;
 if(!s||busy()){letGo(true);return}
 const x=t.clientX-s.x,y=t.clientY-s.y,dir=x<0?1:-1;
 // Once the page follows the finger, a slow drag counts too if it went far enough.
 const far=Math.abs(x)>=FAR&&Math.abs(x)>SLANT*Math.abs(y)&&(e.timeStamp-s.at<=SLOW||s.moving&&Math.abs(x)>innerWidth*.3);
 if(far&&canGo(dir)){letGo(false);swipe(dir)}else letGo(true);
},{passive:true});
// Get the two background pictures ready early, so the first swipe doesn't wait for them.
addEventListener('load',()=>setTimeout(()=>{for(const n of['hub-tall','castle-tall']){const i=new Image();i.src=`./assets/ui/${n}.webp`;i.decode?.().catch(()=>{})}},1500));
}
