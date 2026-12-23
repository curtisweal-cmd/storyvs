// Runs whole bot batches against a stand-in database and a stand-in AI, on a fake clock.
// It checks that no single request passes the 150 seconds Supabase allows.
//   sh scripts/bot-simulation/run.sh
const G:any=globalThis;
// virtual clock
let now=Date.parse("2026-12-23T15:00:00Z");const RD=Date;const q:{t:number,f:()=>void,id:number}[]=[];let nid=1;const imm=setImmediate;
class VD extends RD{constructor(...a:any[]){super(...(a.length?a:[now]) as [any]);}static now(){return now}}G.Date=VD;
G.setTimeout=(f:any,ms=0)=>{const id=nid++;q.push({t:now+ms,f,id});return id};G.clearTimeout=(id:any)=>{const i=q.findIndex(x=>x.id===id);if(i>=0)q.splice(i,1)};
AbortSignal.timeout=((ms:number)=>{const c=new AbortController();G.setTimeout(()=>c.abort(new Error("timed out")),ms);return c.signal}) as any;
let pumping=true;let idle=0;const pump=()=>{if(!pumping)return;if(++idle>12&&q.length){q.sort((a,b)=>a.t-b.t);const x=q.shift()!;now=Math.max(now,x.t);idle=0;x.f()}imm(pump)};pump();
const sleep=(ms:number)=>new Promise<void>(r=>G.setTimeout(r,ms));
// fake db
const OWNER="11111111-1111-4111-8111-111111111111";let batch:any=null,lockUntil=0;const writes=new Set<string>();const other:any[]=[];
let stories:any[]=[],novels:any[]=[],versions:any[]=[];
const table=(t:string)=>{let op="select",val:any;const run=()=>{writes.add(op+" "+t);if(op!=="select"&&t!=="bot_batches"&&t!=="ai_spend")other.push(t);
 if(t==="admins")return[{user_id:OWNER}];if(t==="bot_batches"){if(op==="insert"){batch={batch_id:"b1",chapters_written:0,working_state:{},...val};return[batch]}if(op==="update"){Object.assign(batch,JSON.parse(JSON.stringify(val)));if("locked_until" in val&&val.locked_until===null)lockUntil=0;return[batch]}
  return batch&&!x.waiting?[JSON.parse(JSON.stringify(batch))]:[]}
 if(t==="stories")return x.id!==undefined?stories.filter(y=>y.id===Number(x.id)):stories;if(t==="novels")return novels;if(t==="story_versions")return versions;return[]};
 const x:any={waiting:false};for(const m of["gte","in","neq","order","limit","not","is","lt"])x[m]=()=>x;x.eq=(c:string,v:any)=>{if(t==="bot_batches"&&c==="status"&&op==="select")x.waiting=true;if(c==="id")x.id=v;return x};
 x.select=()=>x;x.update=(v:any)=>{op="update";val=v;return x};x.insert=(v:any)=>{op="insert";val=v;return x};
 x.single=x.maybeSingle=async()=>({data:run()[0]||null,error:null});x.then=(f:any,g:any)=>Promise.resolve({data:run(),error:null}).then(f,g);return x};
G.DB={from:table,rpc:async(n:string)=>{if(n!=="claim_story_bot_batch")throw new Error("rpc "+n);if(lockUntil>now)return{data:false,error:null};lockUntil=now+170000;return{data:true,error:null}},auth:{getUser:async(t:string)=>({data:{user:t==="jwt"?{id:OWNER}:null}})}};
const ENV:any={SUPABASE_URL:"http://sb",SUPABASE_SERVICE_ROLE_KEY:"k",BOT_SCHEDULE_TOKEN:"tok",GROQ_API_KEY:"a",OPENROUTER_API_KEY:"b",GEMINI_API_KEY:"c"};
const H:any[]=[];G.Deno={env:{get:(k:string)=>ENV[k],toObject:()=>ENV},serve:(h:any)=>H.push(h)};
let AI:(who:string,p:string)=>Promise<any>;const calls:Record<string,number>={};
G.fetch=async(url:string,init:any={})=>{ if(String(url).startsWith("http://sb/functions/v1/story-review")){return Promise.race([H[1](new Request(url,{method:"POST",headers:init.headers,body:init.body})),new Promise((_,j)=>init.signal?.addEventListener("abort",()=>j(init.signal.reason)))])}
 const b=JSON.parse(init.body);const gem=String(url).includes("googleapis");const who=gem?"gemini":String(url).includes("groq")?"groq":"openrouter";calls[who]=(calls[who]||0)+1;
 const prompt=gem?b.contents[0].parts[0].text:b.messages[1].content;
 const r:any=await Promise.race([AI(who,prompt),new Promise((_,j)=>init.signal?.addEventListener("abort",()=>j(new DOMException("The signal has been aborted","AbortError"))))]);
 if(r.status)return new Response(JSON.stringify({error:{message:r.msg||"busy"}}),{status:r.status});
 return new Response(JSON.stringify(gem?{candidates:[{content:{parts:[{text:r.text}]}}],usageMetadata:{promptTokenCount:9,candidatesTokenCount:9,thoughtsTokenCount:5}}:{choices:[{message:{content:r.text}}],usage:{prompt_tokens:9,completion_tokens:9}}))};
G.crypto??={};await import("./fn/story-bot/index.ts");await import("./fn/story-review/index.ts");
const w=(n:number,tag="word")=>Array.from({length:Math.ceil(n/100)},(_,i)=>`${tag} `.repeat(Math.min(100,n-i*100)).trim()+".").join("\n\n");
const plan=JSON.stringify({title:"New Book",blurb:"A blurb",premise:"A long premise about Ada and the harbour. ".repeat(8),setting:"s",hero:"Ada",conflict:"c",characters:[{name:"Ada"}],chapters:[1,2,3].map(n=>({number:n,title:"T"+n,goal:"g"+n,beats:"b"+n})),world:"w",continuity:"k"});
const rev=(o:any={})=>JSON.stringify({score:88,verdict:"approve",problems:[],blocking:[],strengths:["Clear voice and a strong sense of place. ".repeat(4)],...o});
let pick="1";let pickSeen="";const good=(p:string,who:string)=>/unfinished .* books/.test(p)?(pickSeen=p+who,`{"book": ${pick}, "reason": "Best ending."}`):/Repair only/.test(p)?plan:/creative director before/.test(p)?rev({approved_improvements:[{chapter:1,target:"x",change:"sharper"},{chapter:1,target:"y",change:"shorter"},{chapter:3,target:"z",change:"clearer"}]}):/Review this (novel plan|chapter)|Read this batch/.test(p)?rev():/Return ONLY.*JSON/.test(p)?plan:/Apply these approved/.test(p)?w(2100,"edited"):w(2806);
const drive=async(name:string,max=140,quiet=false)=>{let worst=0,last:any,n=0,stages:string[]=[];for(;n<max;){const t=now;const res:Response=await Promise.race([H[0](new Request("http://x",{method:"POST",headers:{authorization:"Bearer jwt"},body:JSON.stringify({bot:"romance",manual:true,run_id:"12345678-abcd"})})),sleep(400000).then(()=>new Response('{"hang":true}'))]);last=await res.json();last.http=res.status;worst=Math.max(worst,(now-t)/1000);n++;if(last.skipped==="batch-locked"){await sleep(15000);continue}stages.push(last.stage||last.status||"error");if(!last.continue)break;if(last.wait_ms)await sleep(15000)}
 const c:any={};stages.forEach(s=>c[s]=(c[s]||0)+1);console.log(`\n${name}\n  requests ${n}, slowest ${worst.toFixed(0)}s, ended ${last.status||last.error?.slice(0,150)}\n  steps ${JSON.stringify(c)}`);return{worst,last}};
const reset=()=>{batch=null;lockUntil=0;stories=[];novels=[];versions=[];other.length=0};
let failed=false;const ok=(n:string,v:any)=>{if(!v)failed=true;console.log((v?"  PASS ":"  FAIL ")+n)};
let r:any;
AI=async(who,p)=>{await sleep(20000);return{text:good(p,who)}};r=await drive("1 normal AI, new book");const ws=batch.working_state;
ok("held for approval",r.last.status==="awaiting_approval"&&batch.status==="reviewed"&&batch.review_state==="awaiting_approval");ok("3 full versions",ws.versions.length===3&&ws.versions[2].body.length>ws.versions[0].body.length*2);ok("owner recorded",ws.user_id===OWNER);ok("edits used in 1 and 3 only",/edited/.test(ws.versions[0].body)&&(ws.versions[2].body.match(/Chapter 2[\s\S]*Chapter 3/)||[""])[0].includes("word word"));ok("touched only batches and spend",other.length===0);ok("under 150s",r.worst<150);
reset();let k=0;AI=async(who,p)=>{k++;if(k%3===0){await sleep(9e6)}if(k%4===0)return{status:429,msg:"rate limit"};await sleep(35000);return{text:good(p,who)}};r=await drive("2 slow AI: hangs, 429s");ok("finishes",r.last.status==="awaiting_approval");ok("under 150s",r.worst<150);
reset();AI=async(who,p)=>{await sleep(9e6);return{}};r=await drive("3 AI never answers");ok("stops and says so after 7 tries",!!r.last.error&&batch.status==="blocked");ok("under 150s",r.worst<150);
reset();AI=async(who,p)=>({status:503,msg:"high demand"});r=await drive("4 AI all 503");ok("under 150s",r.worst<150);AI=async(who,p)=>{await sleep(20000);return{text:good(p,who)}};r=await drive("  …then recovers, same batch");ok("finishes",r.last.status==="awaiting_approval");
reset();let once=0;AI=async(who,p)=>{await sleep(5000);if(/Review this novel plan/.test(p)&&once++<1)return{text:rev({score:40,verdict:"revise",problems:[{issue:"i",fix:"f"}]})};if(/Review this chapter/.test(p)&&once++<4)return{text:rev({score:50,verdict:"revise"})};if(/Apply these/.test(p))return{text:w(2100,"BAD")};if(/<chapter>/.test(p)&&/BAD/.test(p))return{text:rev({score:30,verdict:"revise"})};return{text:good(p,who)}};r=await drive("5 plan and chapter sent back, edits fail");ok("finishes",r.last.status==="awaiting_approval");ok("failed edits dropped",!/BAD/.test(batch.working_state.versions[2].body)&&batch.working_state.review_summary.edits_skipped.length===2);
reset();const body="Chapter 1 — Old\n\nMy own words here.\n\nChapter 2 — Old2\n\nMore of mine.  ";stories=[{id:7,title:"Mine",genre:"Romance",description:"d",body,story_plan:{},published:false}];novels=[{novel_id:"n1",story_id:7,title:"Mine",planned_chapters:30}];
AI=async(who,p)=>{await sleep(8000);return{text:good(p,who)}};r=await drive("6 continuing a story of yours");ok("finishes, chapters 3 to 5",r.last.status==="awaiting_approval"&&/Chapter 5/.test(batch.working_state.versions[2].body));ok("your words kept exactly at the start",batch.working_state.versions.every((v:any)=>v.body.startsWith(body)));ok("story untouched",stories[0].body===body&&other.length===0);
const two=()=>{reset();stories=[{id:7,title:"Newer",genre:"Romance",description:"d",body,story_plan:{},published:false},{id:8,title:"Older",genre:"Romance",description:"d",body:"Chapter 1 — A\n\nOlder book.",story_plan:{},published:false},{id:9,title:"Out",genre:"Romance",body:"Chapter 1 — A\n\nx",published:true}];novels=[{novel_id:"n7",story_id:7,title:"Newer"},{novel_id:"n8",story_id:8,title:"Older"},{novel_id:"n9",story_id:9,title:"Out"}]};
two();pick="2";r=await drive("7 two unfinished books, Gemini picks the older");ok("finishes on that book",r.last.status==="awaiting_approval"&&batch.novel_id==="n8"&&batch.working_state.versions[2].body.startsWith("Chapter 1 — A\n\nOlder book."));ok("Gemini did the picking",pickSeen.endsWith("gemini")&&batch.working_state.review_summary.book_choice.chosen_by==="gemini");ok("published book not offered",!pickSeen.includes("Out"));
two();pick="0";r=await drive("8 Gemini wants a new book");ok("starts a new book",r.last.status==="awaiting_approval"&&!batch.novel_id&&batch.working_state.story_id===null);
two();pick="99";r=await drive("9 Gemini answers nonsense");ok("falls back to the most recent",r.last.status==="awaiting_approval"&&batch.novel_id==="n7"&&batch.working_state.review_summary.book_choice.chosen_by==="most recent");
ok("stories never written to",other.length===0);
pumping=false;console.log("\nAI calls",JSON.stringify(calls));process.exit(failed?1:0);
