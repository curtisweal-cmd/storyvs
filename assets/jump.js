// Always shown, and dimmed when there is nowhere to go.
// Two arrows beside the Storyvs logo: straight to the top, straight to the bottom.
// The words on the Writing and Bot Writing pages scroll inside their own box, so there the arrows move the box. Everywhere else they move the page.
{
const box=()=>$('write').classList.contains('active')?$('storyBody'):$('bots').classList.contains('active')?$('bpBody'):document.documentElement;
// The Bot Wheel sits above the chapter, so on that page the arrows move the page as well as the words.
const boxes=()=>$('bots').classList.contains('active')?[$('bpBody'),$('bots')]:[box()];
const jumps=$('hdJump'),up=$('jumpTop'),down=$('jumpEnd');
let waiting=0;
function sync(){
 waiting=0;const all=boxes();
 up.setAttribute('aria-disabled',String(all.every(b=>b.scrollTop<8)));down.setAttribute('aria-disabled',String(all.every(b=>b.scrollTop>b.scrollHeight-b.clientHeight-8)));
 document.body.classList.toggle('scrolled',scrollY>8);
}
const later=()=>{waiting||=setTimeout(sync,60)};
function jump(end){
 const b=box();for(const each of boxes())each.scrollTop=end?each.scrollHeight:0;
 if(b!==document.documentElement)window.scrollTo(0,0); // keep the whole page box in view
 sync();
}
// Keep the keyboard and the typing place as they are.
jumps.addEventListener('mousedown',e=>e.preventDefault());
up.addEventListener('click',()=>jump(false));down.addEventListener('click',()=>jump(true));
document.addEventListener('scroll',later,{passive:true,capture:true});
$('storyBody').addEventListener('input',later);window.addEventListener('resize',later);
new ResizeObserver(later).observe(document.querySelector('.app'));new ResizeObserver(later).observe($('storyBody'));new ResizeObserver(later).observe($('bpBody'));
const goBefore=go;go=function(...a){goBefore(...a);later()};
const stripBefore=refreshWriteStrip;refreshWriteStrip=function(w){stripBefore(w);later()};
sync();
}
