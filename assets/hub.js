// Collaboration Hub: My Projects and Live Activity. Both show only what is really there.
(()=>{ // A function, not a bare block: older iPhones lose a block's own names inside its async functions.
const chapterCount=s=>{
 const text=String(s.editedBody||s.body||''),heads=chapterLines(text);
 return heads.length+(!heads.length||text.slice(0,heads[0].at).trim()?1:0);
};
const sidOf=s=>String(s.id).replace(/[^a-zA-Z0-9_-]/g,'');
// The project on the hub is the story open on the Writing page, or the newest one.
window.renderHubProject=function(){
 const mine=myStories(),s=mine.find(x=>String(x.id)===String(editingId??load('sv_active_story','')))||mine[0];
 if(!s){$('hubProject').innerHTML='<p class="hint" style="margin-bottom:12px">Your first story will show here.</p><button type="button" class="btn vio" onclick="newStory()">Create new project</button>';return}
 const n=chapterCount(s),today=streak().today,pc=Math.min(100,Math.round(today/DAILY_GOAL*100)),id=sidOf(s);
 $('hubProject').innerHTML=`<div class="mp"><img src="${escapeHtml(coverArt(s.genre,s.id))}" alt=""><div><h4>${escapeHtml(s.title||'Untitled')}</h4><span class="live${s.published?'':' off'}">${s.published?'Published':'Draft'}</span><p>${escapeHtml(s.genre||'Other')} • ${n} ${n===1?'chapter':'chapters'} • ${wordsIn(s.editedBody||s.body).toLocaleString()} words</p><div class="bar"><i style="width:${pc}%"></i></div><p>Today: ${today} of ${DAILY_GOAL} words</p></div><div class="acts"><button type="button" onclick="editStory('${id}')">${ico('folder')}Open project</button><button type="button" onclick="openStoryMenu('${id}')">${ico('gear')}Manage</button><button type="button" onclick="openForums(true)">${ico('people')}Find partners</button><button type="button" onclick="openStory('${id}')">${ico('open')}Read it</button></div></div>`;
};
// Newest forum posts, comments and published stories, mixed by time.
const COLORS=['#a95cff','#4f9bff','#45e676','#ffc43d','#ff7a8a'];
window.showActivity=function(items,note=''){
 $('activityList').innerHTML=(note?`<p class="smp">${escapeHtml(note)}</p>`:'')+(items.length?items.map(a=>{
  const c=COLORS[[...a.who].reduce((n,x)=>n+x.charCodeAt(0),0)%COLORS.length];
  const open=a.forum?`openForum(${Number(a.forum)})`:`openStory('${String(a.story).replace(/[^a-zA-Z0-9_-]/g,'')}')`;
  return `<button type="button" class="act" onclick="${open}"><i style="--c:${c}" aria-hidden="true">${escapeHtml([...a.who][0]||'?')}</i><span><b>${escapeHtml(a.who)}</b> ${escapeHtml(a.did)}<small>${ago(a.at)}</small>${a.said?'“'+escapeHtml(a.said.length>70?a.said.slice(0,67)+'…':a.said)+'”':''}</span></button>`}).join(''):'<p class="hint">Nothing new yet. Post in a forum and it shows here.</p>');
};
window.loadActivity=async function(){
 if(!sb){showActivity([]);return}
 try{
  const [p,c]=await Promise.all([
   sb.from('collaboration_posts').select('id,forum_id,author,title,created_at').order('created_at',{ascending:false}).limit(5),
   sb.from('collaboration_comments').select('post_id,author,body,created_at,collaboration_posts(forum_id,title)').order('created_at',{ascending:false}).limit(5)]);
  if(p.error)throw p.error;
  const items=(p.data||[]).map(x=>({who:x.author||'A creator',did:'posted in '+(collaborationForums.find(f=>f.id===x.forum_id)?.title||'the forums'),said:x.title||'',at:x.created_at,forum:x.forum_id}));
  if(!c.error)for(const x of c.data||[])if(x.collaboration_posts)items.push({who:x.author||'A creator',did:'commented on '+x.collaboration_posts.title,said:x.body||'',at:x.created_at,forum:x.collaboration_posts.forum_id});
  for(const s of cloud.filter(s=>s.published&&s.updatedAt).slice(0,5))items.push({who:s.author&&!/^[0-9a-f]{8}-/.test(s.author)?String(s.author):'A creator',did:'updated '+s.title,at:s.updatedAt,story:s.id});
  showActivity(items.sort((a,b)=>new Date(b.at)-new Date(a.at)).slice(0,5));
 }catch(e){console.warn('Activity did not load:',e.message);$('activityList').innerHTML='<p class="hint">Activity could not load. Check your connection.</p>'}
};
const forumsBase=loadCollaboration;loadCollaboration=async function(){renderHubProject();await forumsBase();await loadActivity()};
const cloudBase=loadCloud;loadCloud=async function(){await cloudBase();renderHubProject();if($('community').classList.contains('active'))loadActivity()};
renderHubProject();
})();
