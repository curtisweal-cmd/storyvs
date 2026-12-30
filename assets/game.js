// The Home screen: the writer's level, the story to carry on with, today's goal and a map of the app. Also the trophies on Account.
// Every number comes from the writer's own stories and writing days. Nothing is made up, and nothing here is saved to the account.
(()=>{ // A function, not a bare block: older iPhones lose a block's own names inside its async functions.
const RANKS=[[1,'Wanderer'],[3,'Apprentice Scribe'],[6,'Scribe'],[9,'Storyteller'],[13,'Bard'],[18,'Lorekeeper'],[25,'Archmage of Words']];
const wordsFor=level=>250*level*(level-1); // Level 2 at 500 words, 3 at 1,500, 5 at 5,000, 10 at 22,500, 20 at 95,000.
const levelOf=words=>{let n=1;while(words>=wordsFor(n+1))n++;return n};
const count=n=>n.toLocaleString();
const storyWords=s=>wordsIn(s.editedBody||s.body);
const chaptersIn=s=>{const text=String(s.editedBody||s.body||''),heads=chapterLines(text);return heads.length+(!heads.length||text.slice(0,heads[0].at).trim()?1:0)};

function questHtml(mine){
 const s=mine.find(x=>String(x.id)===String(editingId??load('sv_active_story','')))||mine[0];
 const st=streak(),pc=Math.min(100,Math.round(st.today/DAILY_GOAL*100));
 const daily=`<div class="hm-day"><span>${ico('flame')}<b>Today’s quest</b> ${st.today>=DAILY_GOAL?'Done!':'Write '+DAILY_GOAL+' words'}</span><em>${count(st.today)} / ${DAILY_GOAL}</em><div class="bar f"><i style="width:${pc}%"></i></div>${st.n?`<small>${st.n} ${st.n===1?'day':'days'} in a row</small>`:''}</div>`;
 const typed=wordsIn($('storyBody').value);
 if(!s&&!typed){
  const waiting=!!sb&&!authChecked;
  return `<div class="hm-story"><img src="./assets/art/star-book.webp" alt=""><div><small>Your main quest</small><h3>${waiting?'Opening your stories…':'Begin your first story'}</h3><p>${waiting?'One moment.':'A blank page is waiting for you.'}</p></div></div><button type="button" class="btn hm-go" ${waiting?'disabled':''} onclick="newStory()">Start writing</button>${daily}`;
 }
 const open=!s||String(s.id)===String(editingId),n=s?chaptersIn(s):1,words=open?typed:storyWords(s);
 const title=open?$('storyTitle').value.trim()||s?.title:s.title,genre=open?$('storyGenre').value:s.genre;
 const act=open?"go('write')":`editStory('${String(s.id).replace(/[^a-zA-Z0-9_-]/g,'')}')`;
 return `<div class="hm-story"><img src="${escapeHtml(coverArt(genre,s?.id??'new'))}" alt=""><div><small>Your main quest</small><h3>${escapeHtml(title||'Untitled')}</h3><p>${escapeHtml(genre||'Other')} · ${n} ${n===1?'chapter':'chapters'} · ${count(words)} words</p></div></div><div class="hm-acts"><button type="button" class="btn hm-go" onclick="${act}">Continue writing</button><button type="button" class="btn secondary" onclick="newStory()">New story</button></div>${daily}`;
}
// The writer's own books in a row, or the classics for someone who has none yet.
let drawnBooks='';
function drawBooks(mine){
 const list=(mine.length?mine:CLASSICS).slice(0,6),html=list.map(s=>{
  const id=String(s.id).replace(/[^a-zA-Z0-9_-]/g,''),name=escapeHtml(s.title||'Untitled');
  return `<button type="button" class="hm-book" aria-label="${mine.length?'Write':'Read'} ${name}" onclick="${mine.length?'editStory':'openStory'}('${id}')"><img src="${escapeHtml(coverArt(s.genre,s.id))}" alt="" loading="lazy" width="360" height="360"><b>${name}</b></button>`}).join('');
 $('hmBooksT').textContent=mine.length?'Your books':'Read a classic tale';$('hmBooks').hidden=!list.length;
 if(html!==drawnBooks){drawnBooks=html;$('hmRow').innerHTML=html}
}
function drawHome(){
 if(!$('home').classList.contains('active'))return;
 const mine=myStories(),words=mine.reduce((n,s)=>n+storyWords(s),0),level=levelOf(words),from=wordsFor(level),to=wordsFor(level+1);
 $('hmLevel').textContent=level;$('hmName').textContent=$('hdName').textContent||'Guest';
 $('hmRank').textContent='Level '+level+' · '+RANKS.filter(r=>r[0]<=level).pop()[1];
 $('hmBar').style.width=Math.round((words-from)/(to-from)*100)+'%';
 $('hmNext').textContent=count(to-words)+(to-words===1?' word':' words')+' to level '+(level+1);
 $('hmQuest').innerHTML=questHtml(mine);
 // Someone new: not logged in, and nothing written on this device.
 const visitor=!me&&(authChecked||!sb)&&!mine.length&&!$('storyBody').value.trim();
 $('home').classList.toggle('visitor',visitor);
 // Logged in, the first button opens the Writing page and the second the Library. A visitor gets a blank page and the log-in form.
 const out=!me&&(authChecked||!sb),login=$('hsLogin');
 $('hsStart').onclick=()=>visitor?newStory():go('write');
 login.textContent=out?'Log in or start':'Open a story';login.onclick=()=>go(out?'settings':'stories');
 drawBooks(mine);
}
function drawTrophies(){
 const mine=myStories(),words=mine.reduce((n,s)=>n+storyWords(s),0),days=load('sv_write_days',{});
 let best=0,run=0,last=0;
 for(const k of Object.keys(days).filter(k=>days[k]>0).sort()){const [y,m,d]=k.split('-').map(Number),at=Date.UTC(y,m-1,d)/864e5;run=at-last===1?run+1:1;last=at;best=Math.max(best,run)}
 const all=[['pencil','First words','Start a story',words>0],['flame','On fire','Write 3 days in a row',best>=3],['bolt','Unstoppable','Write 7 days in a row',best>=7],
  ['open','Page turner','1,000 words',words>=1000],['folder','Story keeper','Have 3 stories',mine.length>=3],['people','Shared tale','Publish a story',mine.some(s=>s.published)],
  ['castle','World builder','10,000 words',words>=10000],['trophy','Novelist','50,000 words',words>=50000],['shield','Legend','100,000 words',words>=100000]];
 $('trCount').textContent=all.filter(t=>t[3]).length+' of '+all.length;
 $('acTrophies').innerHTML=all.map(([icon,name,how,won])=>`<div class="tr${won?' won':''}"><i>${ico(won?icon:'lock')}</i><b>${name}</b><small>${how}<span class="ws-sr">${won?', earned':', not earned yet'}</span></small></div>`).join('');
}
renderHome=drawHome;
const storiesBase=renderStories;renderStories=function(){
 storiesBase();drawHome();
 document.querySelectorAll('#libTabs button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.lib===libShelf)));
 const own=myStories().length,others=cloud.filter(s=>s.published&&!canEdit(s)).length,n={all:own+others+CLASSICS.length,mine:own,others,classics:CLASSICS.length};
 document.querySelectorAll('#libTabs button').forEach(b=>{b.dataset.n=count(n[b.dataset.lib])});
};
$('libTabs').addEventListener('click',e=>{const b=e.target.closest('[data-lib]');if(b){libShelf=b.dataset.lib;renderStories()}});
const accountBase=renderAccount;renderAccount=function(){accountBase();drawTrophies();drawHome()};
const goBase=go;go=function(page,fromBack=false){
 goBase(page,fromBack);
 const on=document.querySelector('.page.active')?.id;drawHome();
 try{sessionStorage.setItem('sv_page',on)}catch(e){}
};
// Once a day, when the day's goal is reached.
$('storyBody').addEventListener('input',e=>{
 if(!e.isTrusted||load('sv_quest_day','')===dayKey()||streak().today<DAILY_GOAL)return;
 store('sv_quest_day',dayKey());showToast('Today’s quest is done! '+DAILY_GOAL+' words written.');
});
// The app opens on Home. If the phone dropped the app in the middle of writing, or a link asked for a page, it stays there.
let was='';try{was=sessionStorage.getItem('sv_page')||''}catch(e){}
if(was!=='write'&&!/[?&](page|story|move|membership|credits)=|#./.test(location.search+location.hash)&&$('write').classList.contains('active')){
 go('home',true);history.replaceState({storyVersePage:'home'},'',location.href);
}
drawTrophies();
})();
