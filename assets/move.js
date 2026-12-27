// Storyvs lives at storyvs.ca only. The older addresses send people there. A phone keeps stories, unsaved writing and saved
// versions separately for each web address, so opening the new address would look empty.
// The old address packs them into the part of the link after "#", which browsers never send to a
// server, and the new address adds them to what is there. Nothing is ever replaced or deleted.
// With nothing kept only on this phone, the old address goes straight to the new one.
const svMove=(()=>{
const OLD=['curtisweal-cmd.github.io','storyvs.storyvs.workers.dev'],NEW='https://storyvs.ca/',TAG='#bring=',ROOM=1000000;
const get=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch(_){return d}};
const text=k=>{try{return localStorage.getItem(k)}catch(_){return null}};
const VERSIONS='sv_story_versions_',ID=/^(?:db)?\d{1,20}$|^working$/;
const isObject=x=>!!x&&typeof x==='object'&&!Array.isArray(x);

function collect(){
 const versions={};
 for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(k.startsWith(VERSIONS))versions[k.slice(VERSIONS.length)]=get(k,[])}
 const active=text('sv_active_story');
 return {v:1,stories:get('sv_stories',[]),drafts:get('sv_story_drafts',{}),versions,deleted:get('sv_deleted_stories',[]),
  backup:get('sv_editor_backup',null),active:active&&active.replace(/^"|"$/g,''),
  ideas:get('sv_ideas',[]),arts:get('sv_arts',[]),days:get('sv_write_days',{}),name:text('sv_name'),about:text('sv_about')};
}
// iPhones before iOS 16.4 cannot squeeze. Their link is longer, and starts with PLAIN.
const PLAIN='p.',canSqueeze=()=>typeof CompressionStream==='function'&&typeof DecompressionStream==='function';
async function squeeze(data){
 const small=canSqueeze(),json=JSON.stringify(data);
 const bytes=small?new Uint8Array(await new Response(new Blob([json]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer()):new TextEncoder().encode(json);
 let s='';for(let i=0;i<bytes.length;i+=32768)s+=String.fromCharCode(...bytes.subarray(i,i+32768));
 return (small?'':PLAIN)+btoa(s).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
async function open(packed){
 const small=!packed.startsWith(PLAIN);if(!small)packed=packed.slice(PLAIN.length);
 const bytes=Uint8Array.from(atob(packed.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
 if(!small)return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
 return JSON.parse(await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text());
}
// Returns {packed,left}: left names what did not fit. Stories are never left behind silently.
async function pack(){
 const all=collect(),left=[];
 let packed=await squeeze(all);
 for(const [part,empty,label] of [['arts',[],'pictures'],['deleted',[],'deleted stories'],['versions',{},'older saved versions']]){
  if(packed.length<=ROOM)break;
  if(Object.keys(all[part]).length)left.push(label);
  all[part]=empty;packed=await squeeze(all);
 }
 return packed.length<=ROOM?{packed,left}:null;
}

// The link could have been made by anyone, so keep only plain values in the shapes the app uses.
const plain=(x,deep=0)=>typeof x==='string'||typeof x==='boolean'||x===null||Number.isFinite(x)?x
 :Array.isArray(x)&&deep<6?x.map(y=>plain(y,deep+1)??null)
 :isObject(x)&&deep<6?Object.fromEntries(Object.entries(x).filter(([k])=>k!=='__proto__').map(([k,v])=>[k,plain(v,deep+1)]).filter(([,v])=>v!==undefined)):undefined;
function story(s){
 if(!isObject(s)||!ID.test(String(s.id)))return null;
 const out={id:s.id};
 for(const k of ['title','genre','desc','body','originalBody','editedBody','date','updated'])if(typeof s[k]==='string')out[k]=s[k];
 if(isObject(s.plan))out.plan=plain(s.plan);
 return out;
}
const wordsIn=s=>String(s.editedBody||s.body||'');
const same=(a,b)=>(a.title||'')===(b.title||'')&&wordsIn(a)===wordsIn(b);
const stamp=c=>Date.parse(c?.savedAt||'')||0;

// Works out every new value first, then writes them, and undoes the lot if the phone runs out of room.
function add(raw){
 const list=x=>Array.isArray(x)?x:[],box=x=>isObject(x)?x:{},put={},newId={};
 const stories=list(get('sv_stories',[])),drafts=box(get('sv_story_drafts',{}));
 let next=Date.now(),added=0;
 for(const s of list(raw.stories).map(story).filter(Boolean).reverse()){
  const old=String(s.id),twin=stories.find(x=>same(x,s));
  if(twin){newId[old]=String(twin.id);continue}
  if(stories.some(x=>String(x.id)===old))s.id=next++;
  newId[old]=String(s.id);stories.unshift(s);added++;
 }
 if(added)put.sv_stories=stories;
 for(const [key,value] of Object.entries(box(raw.drafts))){
  if(!/^(?:recovery-)?(?:(?:db)?\d{1,20}|working|new)(?:-\d{1,20})?$/.test(key)||!isObject(value))continue;
  const c=plain(value),k=newId[key]??key;
  if(c.id!==undefined&&c.id!==null){if(!ID.test(String(c.id)))continue;c.id=newId[String(c.id)]??c.id}
  if(!drafts[k])drafts[k]=c;
  else if((drafts[k].body||'')!==(c.body||''))drafts[(k.startsWith('recovery-')?k:'recovery-'+k)+'-'+(stamp(c)||1)]=c;
  else continue;
  put.sv_story_drafts=drafts;
 }
 for(const [key,value] of Object.entries(box(raw.versions))){
  if(!ID.test(key)&&key!=='new')continue;
  const name=VERSIONS+(newId[key]??key);
  if(Array.isArray(value)&&value.length&&!list(get(name,[])).length)put[name]=plain(value);
 }
 const bin=list(get('sv_deleted_stories',[])),more=list(raw.deleted).filter(x=>isObject(x)&&story(x.story)&&!bin.some(y=>String(y?.story?.id)===String(x.story.id)))
  .map(x=>({story:story(x.story),versions:plain(list(x.versions)),deletedAt:String(x.deletedAt),expiresAt:String(x.expiresAt)}));
 if(more.length)put.sv_deleted_stories=[...bin,...more];
 const ideas=list(get('sv_ideas',[])),newIdeas=list(raw.ideas).filter(x=>typeof x?.text==='string'&&!ideas.some(y=>y.text===x.text)).map(x=>({text:x.text,date:String(x.date||'')}));
 if(newIdeas.length)put.sv_ideas=[...ideas,...newIdeas];
 const arts=list(get('sv_arts',[])),newArts=list(raw.arts).filter(x=>/^data:image\/(?:png|jpe?g|gif|webp);base64,[\w+/=]+$/.test(x?.data)&&!arts.some(y=>y.data===x.data)).map(x=>({title:String(x.title||''),type:String(x.type||''),data:x.data}));
 if(newArts.length)put.sv_arts=[...arts,...newArts];
 const days=box(get('sv_write_days',{}));
 for(const [d,n] of Object.entries(box(raw.days)))if(/^\d{4}-\d{1,2}-\d{1,2}$/.test(d)&&n>(days[d]||0)){days[d]=Number(n);put.sv_write_days=days}
 for(const [k,v] of [['sv_name',raw.name],['sv_about',raw.about]])if(typeof v==='string'&&v&&!text(k))put[k]=v;
 // Open the story they were in, unless something is already open here.
 const active=newId[raw.active]??raw.active;
 if(text('sv_active_story')===null&&!get('sv_editor_backup',null)){
  if(ID.test(String(active)))put.sv_active_story=String(active);
  if(isObject(raw.backup)&&(raw.backup.id==null||ID.test(String(raw.backup.id))))put.sv_editor_backup={...plain(raw.backup),id:raw.backup.id==null?null:newId[String(raw.backup.id)]??raw.backup.id};
 }
 const before=Object.keys(put).map(k=>[k,localStorage.getItem(k)]);
 try{for(const [k,v] of Object.entries(put))localStorage.setItem(k,typeof v==='string'?v:JSON.stringify(v))}
 catch(e){
  before.forEach(([k])=>localStorage.removeItem(k));
  before.forEach(([k,v])=>{if(v!==null)localStorage.setItem(k,v)});
  throw new Error('There is not enough room on this phone.');
 }
 return added;
}

function panel(title,words,buttons){
 const back=document.createElement('div');back.className='story-menu-backdrop';
 back.innerHTML='<div class="story-menu" role="alertdialog" aria-modal="true"><h3></h3><p></p></div>';
 back.querySelector('h3').textContent=title;back.querySelector('p').textContent=words;
 for(const [label,act] of buttons){const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=()=>{back.remove();act?.()};back.firstChild.append(b)}
 document.body.append(back);back.querySelector('button').focus();
}

async function arrive(packed){
 let raw;
 try{raw=await open(packed);if(!isObject(raw)||raw.v!==1)throw 0}
 catch(_){panel('Your stories did not come across','The link was cut short. They are still safe at the old address. Go back there and try again.',[['OK']]);return}
 const n=Array.isArray(raw.stories)?raw.stories.length:0;
 panel('Bring your writing here?',(n?n+(n===1?' story':' stories')+' kept only on this phone, and any unsaved writing,':'Unsaved writing kept on this phone')+' will be added here. Nothing here is replaced. Only say yes if you just tapped the button in your old Storyvs app.',[
  ['Yes, bring it',()=>{
   // The app already read its lists when it opened. Give it the new ones, or its next save would drop what was just added.
   try{add(raw);stories=load('sv_stories',[]);ideas=load('sv_ideas',[]);arts=load('sv_arts',[])}catch(e){panel('Your stories did not come across',e.message+' They are still safe at the old address.',[['OK']]);return}
   panel('Your writing is here','Log in with the same email to see the stories in your account. Then add Storyvs to your home screen from here and remove the old icon.',[['OK',()=>location.reload()]]);
  }],['No, leave it']]);
}
async function leave(){
 try{
  if(typeof flushWriting==='function'){flushWriting();await autosavePromise}
  const p=await pack();
  if(!p){panel('Too much to carry in one go','This phone holds more writing than one link can carry. Log in and save those stories to your account first. Everything stays here until then.',[['OK']]);return}
  const go=()=>{location.href=NEW+TAG+p.packed};
  if(p.left.length)panel('Some things stay here','Your stories fit, but these do not: '+p.left.join(', ')+'. They stay at this address.',[['Bring my stories',go],['Not now']]);
  else go();
 }catch(e){panel('That did not work','Nothing was changed. '+(e?.message||''),[['OK']])}
}
// Is there writing here that the account may not have?
function onlyHere(){
 const a=collect(),b=a.backup,open=b&&(b.body||b.title||b.desc)?[b]:[];
 const kept=Object.entries(a.drafts).some(([k,d])=>k.startsWith('recovery-')||d&&!d.synced&&(d.body||d.title||d.desc));
 return !!(a.stories.length||a.deleted.length||a.ideas.length||a.arts.length||kept||open.some(d=>!Object.values(a.drafts).some(x=>x?.synced&&x.body===d.body)));
}
function offer(){
 const bar=document.createElement('button');bar.type='button';bar.id='moveBar';bar.className='btn';
 bar.style.cssText='position:fixed;left:14px;right:14px;top:78px;z-index:79;margin:auto;max-width:490px';
 bar.textContent='Storyvs has moved to storyvs.ca. Tap to go there and bring your stories.';
 bar.onclick=leave;document.body.append(bar);
}
if(location.hash.startsWith(TAG)){
 const packed=location.hash.slice(TAG.length);
 // Take it out of the address at once, so it does not stay in the history or get shared.
 history.replaceState(null,'',location.pathname+location.search);
 if(!OLD.includes(location.hostname))arrive(packed);
}else if(OLD.includes(location.hostname)){
 if(onlyHere())offer();else location.replace(NEW+location.search+location.hash);
}
return {pack,open,add};
})();
