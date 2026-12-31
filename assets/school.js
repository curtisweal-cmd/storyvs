// Writing School: twelve short lessons, four on a page, from Curt's picture 09. Everything here is free and stays on this device.
(()=>{
const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The ids are saved on people's phones (sv_lessons), so never change one.
// id, title, line on the card, the lesson, before, after, try it now
const LESSONS=[
 ['show',"Show, don't tell",'Make the reader feel it, not just know it.',['When you name a feeling, the reader takes your word for it. When you show what the feeling does, the reader feels it too.','Look for words like angry, sad, nervous and happy. Ask what a camera would see. A hand, a voice, a thing dropped.'],'Mara was nervous.','Mara folded the ticket in half, then in half again, until it would not fold any more.','Find one named feeling in your story and swap it for something we can see.'],
 ['scene','Where a scene begins','Enter late, leave early.',['Most scenes start too soon. We do not need the walk, the door and the hello. Start as close as you can to the moment something changes.','Then get out as soon as it has changed.'],'He woke up, got dressed, ate, and rode to the castle. The guard let him in. The king was waiting.','“You are late,” said the king, “and one of my sons is dead.”','Take one scene and cut its first three sentences. Read it again. Did you miss them?'],
 ['dialogue','Dialogue that carries weight','Every line should want something.',['People talk to get something: help, an answer, a way out of the room. If you know what each person wants, the lines write themselves.','They rarely say it straight out. What they avoid is often the best part.'],'“Hello.” “Hello. How are you?” “Fine. Did you take the money?”','“You bought new boots.” “I sold the old ones.” “Nobody sold those boots, Tam.”','Pick one talk in your story. Write down what each person wants, then cut every line that does not help or block it.'],
 ['pacing','The shape of a chapter','Hook, turn, and a reason to read on.',['A chapter has three jobs. Open with a question. Change something in the middle. Close on a new question.','If nothing is different at the end, the chapter may belong inside another one.'],'They made camp and went to sleep. It had been a long day.','They made camp. In the morning there were four bedrolls, and one of them was still warm.','Read the last line of your chapter. End it one beat earlier, while the question is still open.'],
 ['pov','Whose eyes?','Stay in one head at a time.',['Choose who we are riding with. We see what they see, and we only know what they know.','If you need somebody else’s thoughts, start a new scene first, so the reader can change horses.'],'Jon hoped she would stay. Ria thought he looked tired and wanted to go.','Jon hoped she would stay. Ria looked at his face, then at the door.','Read one scene and mark every thought. Do they all belong to the same person?'],
 ['want','What do they want?','A hero without a want is a passenger.',['Give your main character one clear thing they want, early. It can be small. A warm bed is enough to start a war.','Then put somebody in the way who has a good reason to be there.'],'Dane lived in a village and strange things began to happen.','Dane needed forty silver by Friday. The only man who had it was the man Dane had robbed.','Finish this for your hero: “More than anything, I want ___, but ___.”'],
 ['senses','More than eyes','Use a smell, a sound, a touch.',['New writers describe what things look like. Add one more sense and the place becomes real.','One good detail beats five plain ones.'],'The inn was old and dirty.','The inn smelled of wet dog and onions, and the table held on to my sleeve.','Choose one place in your story. Add one smell or one sound, and take out one thing we only see.'],
 ['cut','Cut the filler','Fewer words, more punch.',['Words like just, very, really, suddenly and began to are usually standing in a stronger word’s way.','Read the sentence without them. If it still works, leave them out.'],'He suddenly began to run very quickly towards the really big gate.','He sprinted for the gate.','Use Find and replace, under Tools on the Writing page, to look for “very”. How many can go?'],
 ['rhythm','Long lines, short lines','Let the sentences breathe.',['Long sentences slow us down and let us look around. Short ones hit.','If every line is the same length, the reader starts to nod. Mix them, and save the short one for the blow.'],'The door opened and he saw the knife and he knew he had to move and he moved.','The door opened, slowly, the way it always did when the wind came off the lake. Not the wind. A knife.','Read a paragraph out loud, or let the app read it to you. Break one long sentence where you ran out of breath.'],
 ['world','Worlds without lectures','Show the rule when somebody breaks it.',['Readers do not want a history lesson before the story starts. Give them the piece they need, right when it matters.','The best way to explain a rule is to let someone pay for breaking it.'],'In this kingdom, magic had been against the law for two hundred years because of the war.','She lit the candle without a match. Every shutter on the street closed.','Find a paragraph that explains your world. Turn it into something that happens to somebody.'],
 ['stakes','Make it cost something','If winning is free, nobody cares.',['Ask what your hero loses if they fail, and what they pay even if they win.','A choice between good and bad is easy. A choice between two things they love is a story.'],'Sera beat the dragon and everyone cheered.','Sera beat the dragon. Then she went to tell its rider, who was her brother.','Write down what your hero’s next win will cost them. Put it on the page.'],
 ['edit','Read it like a stranger','The first draft is only the clay.',['Leave it a day if you can. Then listen to it, instead of looking at it. Your ear finds what your eye skips.','Fix the big things first: what happens, and why. Commas come last.'],'Changing one word in the first line for the tenth time.','Finishing the chapter, sleeping on it, and then changing the first line once.','Press Play on the Writing page and listen to one chapter. Stop at every place you wince, and fix only those.']
].map(([id,t,line,read,was,now,tip])=>({id,t,line,read,was,now,tip}));
const ICON={show:'M12 5C6.500 5 2.500 9.500 1.500 12c1 2.500 5 7 10.500 7s9.500-4.500 10.500-7C21.500 9.500 17.500 5 12 5zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8z',scene:'M4 22V9l8-7 8 7v13h-5v-6a3 3 0 0 0-6 0v6z',dialogue:'M3 4h18v12H11l-5 5v-5H3z',pacing:'M3 4c3-.6 6 0 8 1.500V20c-2-1.400-5-2-8-1.400zm18 0c-3-.6-6 0-8 1.500V20c2-1.400 5-2 8-1.400z'};
const STAR='M12 2l2.900 6.600 7.100.700-5.400 4.700 1.600 7L12 17.300 5.800 21l1.600-7L2 9.300l7.100-.700z';
const PAGE=4;let open=null,at=null;
const done=()=>{try{const d=JSON.parse(localStorage.getItem('sv_lessons'));return Array.isArray(d)?d:[]}catch(e){return []}};
const keep=d=>{try{localStorage.setItem('sv_lessons',JSON.stringify(d))}catch(e){window.showToast?.('Could not save on this device.')}};
const next=()=>{const d=done(),i=LESSONS.findIndex(l=>!d.includes(l.id));return i<0?LESSONS.length-1:i};
const owlOn=()=>!document.body.classList.contains('owl-off');
const coach=(l)=>'<div class="ws-coach"><div class="ws-say"><b>Try it now</b><span>'+esc(l.tip)+'</span></div><button type="button" class="ws-owl" data-owl aria-label="Open the Owl">🦉</button></div>';
function list(){
 const d=done(),now=next(),page=at??Math.floor(now/PAGE),shown=LESSONS.slice(page*PAGE,page*PAGE+PAGE),n=LESSONS.filter(l=>d.includes(l.id)).length,all=n===LESSONS.length;
 $('schoolBody').innerHTML='<div class="sc-top"><h3>'+(all?'All lessons':'Today’s lesson')+'</h3><span class="sc-n">'+(all?'All 12 done':'Lesson '+(now+1)+' of '+LESSONS.length)+'</span></div><div class="sc-bar" role="progressbar" aria-label="Lessons done" aria-valuemin="0" aria-valuemax="'+LESSONS.length+'" aria-valuenow="'+n+'"><i style="width:'+n/LESSONS.length*100+'%"></i></div>'+
 shown.map(l=>'<button type="button" class="sc-card'+(l===LESSONS[now]&&!all?' now':'')+'" data-lesson="'+l.id+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill-rule="evenodd" d="'+(ICON[l.id]||STAR)+'"/></svg><span><b>'+esc(l.t)+'</b><small>'+esc(l.line)+'</small></span>'+(d.includes(l.id)?'<em aria-label="Done">✓</em>':'')+'</button>').join('')+
 '<div class="nt-btns sc-page"><button type="button" class="nt-pale" data-page="'+(page-1)+'"'+(page?'':' disabled')+'>← Earlier</button><button type="button" class="nt-pale" data-page="'+(page+1)+'"'+((page+1)*PAGE<LESSONS.length?'':' disabled')+'>More →</button></div>'+(owlOn()?coach(LESSONS[now]):'');
 $('schoolGo').textContent=all?'Read one again':n?'Start the next lesson':'Start the lesson';$('schoolGo').onclick=()=>show(LESSONS[now].id);
}
function lesson(l){
 const is=done().includes(l.id),i=LESSONS.indexOf(l);
 $('schoolBody').innerHTML='<button type="button" class="nt-pale sc-back" data-back>← All lessons</button><div class="sc-top"><h3 tabindex="-1">'+esc(l.t)+'</h3><span class="sc-n">'+(i+1)+' of '+LESSONS.length+'</span></div>'+l.read.map(p=>'<p>'+esc(p)+'</p>').join('')+
 '<div class="sc-ex"><b>Before</b><p>'+esc(l.was)+'</p></div><div class="sc-ex good"><b>After</b><p>'+esc(l.now)+'</p></div>'+
 (owlOn()?coach(l):'<div class="sc-ex"><b>Try it now</b><p>'+esc(l.tip)+'</p></div>')+
 '<div class="nt-btns"><button type="button" class="nt-gold" data-try>Try it in my story</button><button type="button" class="nt-pale" data-done="'+l.id+'">'+(is?'Not done yet':'Mark as done')+'</button></div>';
 const after=LESSONS[i+1];$('schoolGo').textContent=after?'Next lesson':'Back to all lessons';
 $('schoolGo').onclick=()=>{const d=done();if(!d.includes(l.id))keep([...d,l.id]);if(after)show(after.id);else{open=null;at=null;draw(true)}};
}
function draw(top){const l=LESSONS.find(x=>x.id===open);if(l)lesson(l);else list();if(top){scrollTo({top:0});$('schoolBody').querySelector('h3[tabindex]')?.focus({preventScroll:true})}}
function show(id){open=id;draw(true)}
function tap(e){
 const b=e.target.closest('button');if(!b)return;
 if(b.dataset.lesson)show(b.dataset.lesson);
 else if(b.dataset.page){at=+b.dataset.page;draw()}
 else if('back' in b.dataset){open=null;at=null;draw(true)}
 else if('owl' in b.dataset)window.toggleWriterMenu(true);
 else if('try' in b.dataset)window.go('write');
 else if(b.dataset.done){const d=done(),id=b.dataset.done;keep(d.includes(id)?d.filter(x=>x!==id):[...d,id]);draw()}
}
window.svSchool={
 html:'<section id="school" class="page hv-page night"><div class="nt-pil l"></div><div class="nt-pil r"></div><div class="nt-hero"><button type="button" class="nt-back" onclick="go(\'home\')">← Home</button><h2>Writing School</h2><p class="nt-tag">Learn the craft, one lesson at a time.</p></div><div class="nt-card"><div class="nt-in" id="schoolBody"></div></div><button type="button" class="nt-big" id="schoolGo">Start the lesson</button></section>',
 start(){$('schoolBody').onclick=tap},draw
};
})();
