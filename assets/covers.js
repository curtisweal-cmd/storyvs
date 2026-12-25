// A cover picture made for each story, from the story itself (server function story-cover).
// coverArt() shows the made picture when there is one, and the genre's picture until then.
(()=>{ // A function, not a bare block: older iPhones lose a block's own names inside its async functions.
const KEEP=5*864e5,PER_VISIT=5; // A picture's link lasts 7 days, so a kept one is used for 5.
let coversReady=false,making=null,tried=new Set(),madeNow=0,askedFor;
const kept=()=>load('sv_covers',{});
const nameOf=id=>/^db\d+$/.test(String(id))?String(id).slice(2):'';
const genreArt=coverArt;
coverArt=function(genre,id){const c=kept()[nameOf(id)];return c&&Date.now()-c.at<KEEP?c.url:genreArt(genre,id)};
// A link that stopped working falls back to the genre's picture.
document.addEventListener('error',e=>{
 const img=e.target;if(img.tagName!=='IMG'||!/\/covers\//.test(img.src))return;
 const all=kept(),id=Object.keys(all).find(k=>all[k].url===img.src);if(!id)return;
 delete all[id];store('sv_covers',all);const s=findStory('db'+id);img.src=(img.closest('.book,.story-menu-top')?bookCover:coverArt)(s?.genre,'db'+id);
},true);
async function ask(body){
 const {data,error}=await sb.functions.invoke('story-cover',{body});
 if(error){let said={};try{said=await error.context.json()}catch(_){}throw Object.assign(new Error(said.error||'The picture could not be made. Check your connection.'),{code:said.code})}
 return data;
}
const keep=c=>({...c,at:Date.now()});
async function loadCovers(){
 if(!sb)return;
 try{
  const data=await ask({action:'list'}),before=kept(),now={};
  // The same picture keeps its old link, so the phone does not download it again.
  for(const [id,c] of Object.entries(data.covers||{}))now[id]=before[id]?.file===c.file&&Date.now()-before[id].at<KEEP?before[id]:keep(c);
  coversReady=!!data.ready;
  if(JSON.stringify(now)!==JSON.stringify(before)){store('sv_covers',now);renderStories()}
 }catch(e){console.warn('Covers did not load:',e.message)}
}
async function make(s){
 const id=nameOf(s.id);making=id;tried.add(id);renderStories();
 try{const {cover}=await ask({action:'make',storyId:Number(id)});store('sv_covers',{...kept(),[id]:keep(cover)})}
 finally{making=null;renderStories()}
}
// Stories with no picture yet get one by themselves, one at a time, while the Library is open.
async function makeMissing(){
 while(coversReady&&me&&!making&&madeNow<PER_VISIT&&$('stories').classList.contains('active')){
  const s=cloud.find(x=>x.user_id===me.id&&nameOf(x.id)&&!kept()[nameOf(x.id)]&&!tried.has(nameOf(x.id))&&wordsIn(x.editedBody||x.body)>=60);
  if(!s)return;
  madeNow++;
  try{await make(s)}catch(e){console.warn('Cover not made:',e.message);if(e.code!=='TOO_SHORT')return}
 }
}
const refresh=async()=>{const who=me?.id||'';if(askedFor!==who){askedFor=who;await loadCovers()}makeMissing()};
const loadCloudBase=loadCloud;loadCloud=async function(){await loadCloudBase();refresh()};
const goBase=go;go=function(page,fromBack=false){goBase(page,fromBack);makeMissing()};
const cardBase=storyCard;storyCard=function(s){const card=cardBase(s);return making&&nameOf(s.id)===making?card.replace('<div class="book">','<div class="book painting"><span class="paint" role="status">Painting your cover…</span>'):card};
canMakeCover=s=>coversReady&&!!nameOf(s.id)&&me?.id===s.user_id;
newCover=async function(id){
 const s=findStory(id);if(!s)return;
 if(making){showToast('One cover is still being painted. Try again in a moment.');return}
 if(kept()[nameOf(id)]&&!await askYes('Make a new cover?','A new picture is made from your story. It takes the place of the one there now.','Yes, make a new one','Not now'))return;
 try{await make(s);showToast('Your new cover is ready.')}catch(e){showToast(e.message)}
};
if(cloud.length)refresh(); // The stories arrived before this file did.
})();
