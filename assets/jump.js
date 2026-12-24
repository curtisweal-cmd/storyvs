// Always shown, and dimmed when there is nowhere to go.
// Two arrows beside the StoryVerse logo: straight to the top, straight to the bottom.
// The Writing page's words scroll inside their own box, so there the arrows move the box. Everywhere else they move the page.
{
const box=()=>$('write').classList.contains('active')?$('storyBody'):document.documentElement;
const jumps=$('hdJump'),up=$('jumpTop'),down=$('jumpEnd');
let waiting=0;
function sync(){
 waiting=0;const b=box(),room=b.scrollHeight-b.clientHeight,at=b.scrollTop;
 up.setAttribute('aria-disabled',String(at<8));down.setAttribute('aria-disabled',String(at>room-8));
 document.body.classList.toggle('scrolled',scrollY>8);
}
const later=()=>{waiting||=setTimeout(sync,60)};
function jump(end){
 const b=box();b.scrollTop=end?b.scrollHeight:0;
 if(b===$('storyBody'))window.scrollTo(0,0); // keep the whole page box in view
 sync();
}
// Keep the keyboard and the typing place as they are.
jumps.addEventListener('mousedown',e=>e.preventDefault());
up.addEventListener('click',()=>jump(false));down.addEventListener('click',()=>jump(true));
document.addEventListener('scroll',later,{passive:true,capture:true});
$('storyBody').addEventListener('input',later);window.addEventListener('resize',later);
new ResizeObserver(later).observe(document.querySelector('.app'));new ResizeObserver(later).observe($('storyBody'));
const goBefore=go;go=function(...a){goBefore(...a);later()};
const stripBefore=refreshWriteStrip;refreshWriteStrip=function(w){stripBefore(w);later()};
sync();
}
