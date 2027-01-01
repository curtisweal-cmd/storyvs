import { createClient } from "npm:@supabase/supabase-js@2";
const cors = {"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const supabase=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false}});
async function getFavorites(key:string){
 const r=await fetch("https://api.elevenlabs.io/v2/voices?page_size=100&include_total_count=false",{headers:{"xi-api-key":key}});
 if(!r.ok)throw new Error("Could not load ElevenLabs voices ("+r.status+").");
 const data=await r.json();
 return (data.voices||[]).filter((v:any)=>v.favorited_at_unix).map((v:any)=>({voice_id:v.voice_id,name:v.name,category:v.category,preview_url:v.preview_url,favorited_at_unix:v.favorited_at_unix}));
}
// Google voices. Real audio, so a phone keeps playing it with the app closed.
// Audio is saved under a fingerprint of its words and voices, so the same passage is only ever paid for once.
// The caps stop before Google's free million characters a month, so nothing is billed unless the owner raises them.
const GOOGLE_VOICE=/^(en-US|en-GB|fr-FR|de-DE|es-ES|uk-UA)-Chirp3-HD-(Charon|Kore|Aoede|Puck|Leda|Orus)$/;
const limitFrom=(name:string,fallback:number)=>{const n=Number(Deno.env.get(name));return Deno.env.get(name)&&Number.isFinite(n)&&n>=0?n:fallback};
const monthlyLimit=()=>limitFrom("GOOGLE_TTS_MONTHLY_CHARS",900_000);
const personLimit=()=>limitFrom("GOOGLE_TTS_PERSON_CHARS",300_000);
const KEEP_AUDIO_DAYS=90;
type Part={voice:string;text:string};
const monthStart=()=>{const d=new Date();return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),1)).toISOString()};
async function charactersThisMonth(userId:string){
 let all=0,mine=0;
 for(let from=0;;from+=1000){
  const {data,error}=await supabase.from("ai_spend").select("input_tokens,function_name").eq("provider","google-tts").gte("created_at",monthStart()).order("id").range(from,from+999);
  if(error)throw new Error("Could not read the narration count: "+error.message);
  for(const row of data||[]){all+=Number(row.input_tokens);if(row.function_name==="story-narration:"+userId)mine+=Number(row.input_tokens)}
  if(!data||data.length<1000)return {all,mine};
 }
}
async function sayWithGoogle(key:string,part:Part){
 const r=await fetch("https://texttospeech.googleapis.com/v1/text:synthesize",{method:"POST",headers:{"x-goog-api-key":key,"Content-Type":"application/json"},body:JSON.stringify({input:{text:part.text},voice:{languageCode:part.voice.slice(0,5),name:part.voice},audioConfig:{audioEncoding:"MP3"}}),signal:AbortSignal.timeout(60000)});
 if(!r.ok){console.error("Google narration failed:",r.status,(await r.text()).slice(0,300));return null}
 const audio=(await r.json()).audioContent;
 return audio?Uint8Array.from(atob(audio),c=>c.charCodeAt(0)):null;
}
async function clearOldAudio(folder:string){
 const {data}=await supabase.storage.from("narrations").list(folder,{limit:100,sortBy:{column:"created_at",order:"asc"}});
 const before=Date.now()-KEEP_AUDIO_DAYS*86400000,old=(data||[]).filter(f=>f.created_at&&Date.parse(f.created_at)<before).map(f=>folder+"/"+f.name);
 if(old.length)await supabase.storage.from("narrations").remove(old);
}
async function fingerprint(value:unknown){
 const print=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(value))));
 return [...print].map(b=>b.toString(16).padStart(2,"0")).join("");
}
async function googleNarration(userId:string,raw:unknown){
 const key=Deno.env.get("GOOGLE_TTS_API_KEY");
 if(!key)return json({error:"Google voices are not set up yet.",code:"GOOGLE_NOT_CONFIGURED"},503);
 const parts:Part[]=(Array.isArray(raw)?raw:[]).map((p:any)=>({voice:String(p?.voice||""),text:String(p?.text||"").trim()})).filter(p=>p.text);
 const characters=parts.reduce((n,p)=>n+p.text.length,0);
 if(!parts.length||parts.length>40||characters>5000||parts.some(p=>new TextEncoder().encode(p.text).length>5000))return json({error:"That passage is too long to read in one go."},400);
 if(parts.some(p=>!GOOGLE_VOICE.test(p.voice)))return json({error:"Choose a voice from the list."},400);
 const path="google/"+await fingerprint(parts.map(p=>[p.voice,p.text]))+".mp3",files=supabase.storage.from("narrations");
 const saved=await files.createSignedUrl(path,3600);
 if(saved.data?.signedUrl)return json({audioUrl:saved.data.signedUrl,provider:"google",saved:true});
 // Count first and call Google second, so readings started together cannot slip past the cap.
 const {data:row,error:rowError}=await supabase.from("ai_spend").insert({provider:"google-tts",model:"chirp3-hd",function_name:"story-narration:"+userId,input_tokens:characters,output_tokens:0,cents:0}).select("id").single();
 if(rowError||!row)throw new Error("Could not count the narration: "+rowError?.message);
 const uncount=()=>supabase.from("ai_spend").delete().eq("id",row.id);
 try{
  const used=await charactersThisMonth(userId),{data:admin}=await supabase.from("admins").select("user_id").eq("user_id",userId).maybeSingle();
  if(used.all>monthlyLimit()||(!admin&&used.mine>personLimit())){await uncount();return json({error:"This month's free listening is used up. It starts again on the 1st.",code:"MONTHLY_LIMIT"},429)}
 }catch(error){await uncount();throw error}
 const sounds:Uint8Array[]=[];
 for(let i=0;i<parts.length;i+=5){
  const said=await Promise.all(parts.slice(i,i+5).map(p=>sayWithGoogle(key,p).catch(error=>{console.error("Google narration failed:",(error as Error).message);return null})));
  if(said.some(x=>!x)){
   // Nothing was made, so nothing is counted. If some parts were made, Google counted them, so the row stays.
   if(!sounds.length&&said.every(x=>!x))await uncount();
   return json({error:"The Google voice could not read this part.",code:"GOOGLE_FAILED"},502);
  }
  sounds.push(...said as Uint8Array[]);
 }
 const bytes=new Uint8Array(sounds.reduce((n,s)=>n+s.length,0));let at=0;for(const s of sounds){bytes.set(s,at);at+=s.length}
 const {error:uploadError}=await files.upload(path,bytes,{contentType:"audio/mpeg",upsert:true});if(uploadError)throw uploadError;
 if(Math.random()<0.05)await clearOldAudio("google").catch(error=>console.error("Old narration was not cleared:",(error as Error).message));
 const fresh=await files.createSignedUrl(path,3600);if(!fresh.data?.signedUrl)throw fresh.error||new Error("Could not create private audio link.");
 return json({audioUrl:fresh.data.signedUrl,provider:"google",saved:false});
}
// ElevenLabs is paid, so only the owner and the accounts named in the ELEVENLABS_USER_IDS secret may use it.
// The secret holds account ids with commas between them. With no secret, only the owner can.
async function mayUseElevenLabs(userId:string){
 if((Deno.env.get("ELEVENLABS_USER_IDS")||"").split(/[\s,]+/).includes(userId))return true;
 const {data}=await supabase.from("admins").select("user_id").eq("user_id",userId).maybeSingle();
 return !!data;
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Use POST."},405);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 const {data:authData}=await supabase.auth.getUser(token);
 const user=authData?.user;if(!user)return json({error:"Log in to use optional narration."},401);
 let body:Record<string,unknown>;try{body=await req.json()}catch{return json({error:"Invalid request body."},400)}
 if(body.action==="google_status")return json({ready:!!Deno.env.get("GOOGLE_TTS_API_KEY"),elevenlabs:!!Deno.env.get("ELEVENLABS_API_KEY")&&await mayUseElevenLabs(user.id)});
 if(body.parts!==undefined){
  try{return await googleNarration(user.id,body.parts)}
  catch(error){console.error("story-narration:",(error as Error).message);return json({error:"The Google voice is not available right now."},502)}
 }
 if(!await mayUseElevenLabs(user.id))return json({error:"ElevenLabs voices are not open on this account.",code:"ELEVENLABS_NOT_ALLOWED"},403);
 const key=Deno.env.get("ELEVENLABS_API_KEY");
 if(!key)return json({error:"Add your ElevenLabs API key in Supabase Secrets. Free phone Read Aloud remains available.",code:"ELEVENLABS_NOT_CONFIGURED"},503);
 try{
  if(body.action==="list_favorites"){
   const voices=await getFavorites(key);
   return json({voices,provider:"elevenlabs"});
  }
  const text=String(body.text||"").trim();
  if(!text||text.length>5000)return json({error:"Narration text must be between 1 and 5,000 characters."},400);
  const voiceId=String(body.voiceId||Deno.env.get("ELEVENLABS_VOICE_ID")||"");
  if(!voiceId)return json({error:"Choose an ElevenLabs favourite voice first."},400);
  // The same passage in the same voice is only ever paid for once, for everybody on the list.
  const model="eleven_multilingual_v2",path="elevenlabs/"+await fingerprint([model,voiceId,text])+".mp3",files=supabase.storage.from("narrations");
  const saved=await files.createSignedUrl(path,3600);
  if(saved.data?.signedUrl)return json({audioUrl:saved.data.signedUrl,expiresIn:3600,provider:"elevenlabs",saved:true});
  const favorites=await getFavorites(key);
  if(!favorites.some((v:any)=>v.voice_id===voiceId))return json({error:"Choose a voice from your ElevenLabs favourites."},403);
  const response=await fetch("https://api.elevenlabs.io/v1/text-to-speech/"+encodeURIComponent(voiceId)+"?output_format=mp3_44100_128",{method:"POST",headers:{"xi-api-key":key,"Content-Type":"application/json"},body:JSON.stringify({text,model_id:model,voice_settings:{stability:0.5,similarity_boost:0.75}}),signal:AbortSignal.timeout(60000)});
  if(!response.ok){console.error("ElevenLabs narration failed:",response.status,(await response.text()).slice(0,240));return json({error:"ElevenLabs could not create narration. Free phone Read Aloud is still available."},502)}
  const bytes=new Uint8Array(await response.arrayBuffer());
  const {error:uploadError}=await files.upload(path,bytes,{contentType:"audio/mpeg",upsert:true});if(uploadError)throw uploadError;
  if(Math.random()<0.05)await clearOldAudio("elevenlabs").catch(error=>console.error("Old narration was not cleared:",(error as Error).message));
  const {data:signed,error:signedError}=await files.createSignedUrl(path,3600);if(signedError||!signed?.signedUrl)throw signedError||new Error("Could not create private audio link.");
  return json({audioUrl:signed.signedUrl,expiresIn:3600,provider:"elevenlabs",saved:false});
 }catch(error){console.error("story-narration:",(error as Error).message);return json({error:"Narration could not be prepared. Free phone Read Aloud is still available."},502)}
});