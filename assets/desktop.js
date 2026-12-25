// Computers: the story tools stay open beside the page until the writer closes them. Phones keep the slide-out drawer.
(()=>{
const wide=matchMedia('(min-width:1100px)'),drawer=$('wsDrawer'),base=wsDrawer;
const wanted=()=>load('sv_tools_open',true)!==false;
function place(){
 const side=wide.matches&&wanted(),was=document.body.classList.contains('ws-side');
 if(side===was)return;
 document.body.classList.toggle('ws-side',side);
 drawer.classList.toggle('on',side);drawer.inert=!side;$('wsShade').hidden=true;
 drawer.setAttribute('role',side?'complementary':'dialog');
 if(side)wsGroup('plot',true);
}
// Other pages, the menu and Escape all ask the drawer to close. Beside the page it is in nobody's way, so it stays.
wsDrawer=function(key){
 if(!wide.matches)return base(key);
 if(!key)return;
 store('sv_tools_open',true);place();toggleWriterMenu(false);wsGroup(key,true);
 const g=$('wsGroup_'+key),body=drawer.querySelector('.ws-dbody');body.scrollTop=g.offsetTop-body.offsetTop-8;g.querySelector('.ws-ghead').focus({preventScroll:true});
};
$('wsClose').addEventListener('click',()=>{if(!wide.matches)return;store('sv_tools_open',false);place();$('storyBody').focus({preventScroll:true})});
wide.addEventListener('change',place);place();
})();
