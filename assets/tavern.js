/* The Tavern's text chat, from Curt's picture 10: channels on the left, tables on the right.
   On trial for the owner and the beta testers. Each tester has a table that only they and the owner can read; the database decides who sees what.
   Other people still get the story rooms underneath. */
(()=>{
 const $=i=>document.getElementById(i),esc=s=>escapeHtml(String(s??'')),EVERY=5000,LAST=80;
 const ABOUT={'tavern-general':'Say hello. Talk about anything.','looking-for-group':'Find people to play or write with.','character-forge':'Show the characters you made.','dice-and-drama':'Tell the table how the dice fell.'};
 const D20='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.500 21 6.700v10.600l-9 5.200-9-5.200V6.700zM12 7l-5 8.500h10zM12 1.500V7M3 6.700 7 15.500M21 6.700 17 15.500M3 17.300l4-1.800 5 7M21 17.300l-4-1.800-5 7M3 6.700 12 7l9-.3"/></svg>';
 let rooms=null,at='',timer=0,drawn='',busy=false,drafts={};
 const seenKey=()=>'sv_tavern_seen_'+(me?.id||''),seen=()=>load(seenKey(),{});
 const open=view=>$('community').classList.contains('active')&&$('community').dataset.view===view;
 const label=r=>r.kind==='channel'?'# '+r.name:r.mine?'Your table':r.name+'’s table';

 async function list(){
  const who=me?.id;
  if(!sb||!who){rooms=null;drawList();return}
  const {data,error}=await sb.rpc('tavern_rooms');
  if(who!==me?.id)return;
  rooms=error?undefined:data||[];drawList();
 }
 function drawList(){
  const on=!!rooms?.length,s=seen(),isNew=r=>r.last_id&&+r.last_id>(+s[r.room]||0);
  $('tvBoard').hidden=!on;$('tvNote').hidden=on;
  $('tvNote').innerHTML=rooms===undefined?'The tavern chat could not load. <button type="button" class="nt-pale" id="tvAgain">Try again</button>':'The tavern’s live chat is on trial with our beta testers. The story rooms below are open to everyone.';
  if($('tvAgain'))$('tvAgain').onclick=list;
  if(!on)return;
  const btn=(r,inner)=>'<button type="button" data-room="'+esc(r.room)+'"'+(isNew(r)?' class="new"':'')+'>'+inner+(isNew(r)?'<i class="tv-dot" role="img" aria-label="New messages"></i>':'')+'</button>';
  $('tvChannels').innerHTML=rooms.filter(r=>r.kind==='channel').map(r=>btn(r,'<span aria-hidden="true">#</span><b>'+esc(r.name).replace(/-/g,'-<wbr>')+'</b>')).join('');
  const tables=rooms.filter(r=>r.kind==='table');
  $('tvTables').innerHTML=tables.map(r=>btn(r,D20+'<span><b>'+esc(label(r))+'</b><small>'+(isAdmin&&!r.mine?'Only the two of you':'Only you and the owner of Storyvs')+'</small></span>')).join('')||'<p class="tv-none">No beta testers yet. A table opens here for each one.</p>';
 }

 function enter(room){
  if($('tvText')&&at)drafts[at]=$('tvText').value;
  at=room;drawn='';
  const r=rooms.find(x=>x.room===room);if(!r)return;
  $('tvName').textContent=label(r);$('tvAbout').textContent=r.kind==='channel'?ABOUT[r.room]||'':isAdmin&&!r.mine?'A private table. Only you and '+r.name+' can read it.':'A private table. Only you and the owner of Storyvs can read it.';
  $('tvSaid').innerHTML='<p class="tv-none">Loading…</p>';$('tvText').value=drafts[room]||'';
  showView('community','chat');look(true);
 }
 async function look(first){
  clearTimeout(timer);const room=at;
  if(!open('chat')||!room)return;
  if(first||!document.hidden){
   const {data,error}=await sb.from('tavern_messages').select('id,user_id,author,body,created_at').eq('room',room).order('id',{ascending:false}).limit(LAST);
   if(room!==at||!open('chat'))return;
   if(error){if(!drawn)$('tvSaid').innerHTML='<p class="tv-none">Could not load the messages. Trying again…</p>'}
   else say((data||[]).slice().reverse(),first);
  }
  clearTimeout(timer);timer=setTimeout(look,EVERY);
 }
 function say(msgs,first){
  const key=msgs.map(m=>m.id).join();if(key===drawn&&!first)return;
  const box=$('tvSaid'),low=first||!drawn||box.scrollHeight-box.scrollTop-box.clientHeight<90;drawn=key||'none';
  let day='';
  box.innerHTML=msgs.map(m=>{
   const d=new Date(m.created_at),t=d.toLocaleDateString(undefined,{weekday:'long',month:'long',day:'numeric'}),own=m.user_id===me?.id,head=t!==day?'<p class="tv-day">'+esc(t)+'</p>':'';day=t;
   return head+'<div class="tv-msg'+(own?' own':'')+'"><div><b>'+esc(own?'You':m.author)+'</b><time>'+esc(d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}))+'</time>'+(own||isAdmin?'<button type="button" data-gone="'+Number(m.id)+'" aria-label="Delete this message">✕</button>':'')+'</div><p>'+esc(m.body).replace(/\n/g,'<br>')+'</p></div>'}).join('')||'<p class="tv-none">Nobody has spoken here yet. Say the first word.</p>';
  if(low)box.scrollTop=box.scrollHeight;
  if(msgs.length){const s=seen();s[at]=Math.max(+s[at]||0,+msgs[msgs.length-1].id);store(seenKey(),s)}
 }
 async function send(e){
  e.preventDefault();const t=$('tvText'),body=t.value.trim(),room=at;if(!body||busy)return;
  if(!me){showToast('Log in to speak in the tavern.');return}
  busy=true;$('tvSend').disabled=true;
  try{
   const {error}=await sb.from('tavern_messages').insert({room,body});if(error)throw error;
   if(room===at&&t.value.trim()===body){t.value='';grow()}
   delete drafts[room];drawn='';await look();
  }catch(x){showToast('Not sent: '+(x?.message||'check your connection and try again.'))}
  finally{busy=false;$('tvSend').disabled=false;if(room===at)t.focus()}
 }
 async function gone(id){
  if(!await askYes('Delete this message?','This can’t be undone.','Yes, delete it'))return;
  const {error}=await sb.from('tavern_messages').delete().eq('id',id);
  if(error)showToast('Could not delete it. Try again.');drawn='';look();
 }
 function grow(){const t=$('tvText');t.style.height='auto';t.style.height=Math.min(t.scrollHeight+4,140)+'px'}

 $('tvBoard').onclick=e=>{const b=e.target.closest('[data-room]');if(b)enter(b.dataset.room)};
 $('tvSaid').onclick=e=>{const b=e.target.closest('[data-gone]');if(b)gone(+b.dataset.gone)};
 $('tvForm').onsubmit=send;$('tvText').oninput=grow;
 $('tvText').onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing&&matchMedia('(hover:hover) and (pointer:fine)').matches)send(e)};
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&open('chat'))look()});
 const base=window.showView;
 window.showView=function(page,view,back){
  if(page==='community'&&view==='chat'&&!at)view='tavern';
  base(page,view,back);
  if(page!=='community')return;
  $('community').classList.toggle('night',['tavern','forum','chat'].includes(view));
  if(view==='tavern')list();else if(view==='chat'&&back)look(true);
 };
})();
