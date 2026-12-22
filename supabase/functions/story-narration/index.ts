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
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Use POST."},405);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
 const {data:authData}=await supabase.auth.getUser(token);
 const user=authData?.user;if(!user)return json({error:"Log in to use optional narration."},401);
 let body:Record<string,unknown>;try{body=await req.json()}catch{return json({error:"Invalid request body."},400)}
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
  const favorites=await getFavorites(key);
  if(!favorites.some((v:any)=>v.voice_id===voiceId))return json({error:"Choose a voice from your ElevenLabs favourites."},403);
  const response=await fetch("https://api.elevenlabs.io/v1/text-to-speech/"+encodeURIComponent(voiceId)+"?output_format=mp3_44100_128",{method:"POST",headers:{"xi-api-key":key,"Content-Type":"application/json"},body:JSON.stringify({text,model_id:"eleven_multilingual_v2",voice_settings:{stability:0.5,similarity_boost:0.75}}),signal:AbortSignal.timeout(60000)});
  if(!response.ok){console.error("ElevenLabs narration failed:",response.status,(await response.text()).slice(0,240));return json({error:"ElevenLabs could not create narration. Free phone Read Aloud is still available."},502)}
  const bytes=new Uint8Array(await response.arrayBuffer()),path=user.id+"/"+crypto.randomUUID()+".mp3";
  const {error:uploadError}=await supabase.storage.from("narrations").upload(path,bytes,{contentType:"audio/mpeg",upsert:false});if(uploadError)throw uploadError;
  const {data:signed,error:signedError}=await supabase.storage.from("narrations").createSignedUrl(path,3600);if(signedError||!signed?.signedUrl)throw signedError||new Error("Could not create private audio link.");
  return json({audioUrl:signed.signedUrl,expiresIn:3600,provider:"elevenlabs"});
 }catch(error){console.error("story-narration:",(error as Error).message);return json({error:"Narration could not be prepared. Free phone Read Aloud is still available."},502)}
});