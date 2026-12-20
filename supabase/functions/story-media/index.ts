import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
const heygenKey = Deno.env.get("HEYGEN_API_KEY");
const heygenTtsModel = Deno.env.get("HEYGEN_TTS_MODEL") || "heygen-voice-1-turbo-free";

async function heygen(path: string, init: RequestInit = {}) {
  if (!heygenKey) throw new Error("HeyGen is not connected yet. Add HEYGEN_API_KEY to the StoryVerse Supabase Edge Function secrets.");
  const response = await fetch("https://api.heygen.com" + path, {
    ...init,
    headers: { "X-Api-Key": heygenKey, ...(init.body instanceof FormData ? {} : { "Content-Type": "application/json" }), ...(init.headers || {}) },
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    const e = new Error(String(body?.error?.message || body?.message || "HeyGen request failed.")) as Error & { status?: number; detail?: unknown };
    e.status = response.status; e.detail = body?.error || body; throw e;
  }
  return body?.data ?? body;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);
  const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const { data: authData } = await admin.auth.getUser(token);
  if (!authData?.user) return json({ error: "Log in to use HeyGen features." }, 401);

  const isForm = (req.headers.get("content-type") || "").includes("multipart/form-data");
  let body: Record<string, unknown> = {};
  let form: FormData | null = null;
  try {
    if (isForm) {
      form = await req.formData();
      body.action = String(form.get("action") || "");
    } else body = await req.json();
  } catch { return json({ error: "Invalid request body." }, 400); }

  try {
    const action = String(body.action || "");
    if (action === "clone_voice") {
      if (!form) return json({ error: "Upload a WAV or MP3 voice recording." }, 400);
      const recording = form.get("recording");
      const name = String(form.get("name") || "My StoryVerse voice").trim().slice(0, 64);
      if (!(recording instanceof File)) return json({ error: "Choose a voice recording first." }, 400);
      const fileName = recording.name || "voice-recording";
      const isMp3 = /\.mp3$/i.test(fileName) || ["audio/mpeg", "audio/mp3"].includes(recording.type);
      const isWav = /\.wav$/i.test(fileName) || ["audio/wav", "audio/x-wav", "audio/wave"].includes(recording.type);
      if (!isMp3 && !isWav) return json({ error: "Use an MP3 or WAV recording." }, 400);
      if (recording.size > 100 * 1024 * 1024) return json({ error: "The recording must be 100 MB or smaller." }, 400);
      if (recording.size < 10000) return json({ error: "That recording is too small. Choose a clear voice recording about one minute long." }, 400);
      const upload = new FormData();
      upload.append("file", new File([recording], fileName, { type: isMp3 ? "audio/mpeg" : "audio/wav" }), fileName);
      const asset = await heygen("/v3/assets", { method: "POST", body: upload });
      const assetId = asset?.asset_id || asset?.id;
      if (!assetId) throw new Error("HeyGen accepted the recording but did not return an asset ID.");
      const created = await heygen("/v3/models/audio/voices", {
        method: "POST",
        headers: { "Idempotency-Key": crypto.randomUUID() },
        body: JSON.stringify({ mode: "instant", name, language: "en", similarity: "extra_high", remove_background_noise: true, audio: [{ type: "asset_id", asset_id: assetId }] }),
      });
      if (!created?.voice_id) throw new Error("HeyGen did not return a voice ID for the new clone.");
      return json({ voiceId: created.voice_id, status: created.status || "PENDING", name: created.name || name });
    }

    if (action === "voice_status") {
      const id = String(body.voiceId || "").trim();
      if (!id) return json({ error: "Missing voice ID." }, 400);
      const result = await heygen("/v3/models/audio/voices/" + encodeURIComponent(id));
      return json({ voiceId: result?.voice_id || id, status: result?.status, failureReason: result?.failure_reason });
    }
    if (action === "voices") {
      const type = body.type === "private" ? "private" : "public";
      const result = await heygen(`/v3/models/audio/voices?type=${type}&limit=50${type === "public" ? "&language=en" : ""}`);
      const voices = Array.isArray(result) ? result : (result?.voices || result?.items || result?.data || []);
      return json({ voices: Array.isArray(voices) ? voices : [] });
    }
    if (action === "speak") {
      const text = String(body.text || "").trim(), voiceId = String(body.voiceId || "").trim();
      if (!text || text.length > 10000) return json({ error: "Narration must be between 1 and 10,000 characters." }, 400);
      if (!voiceId) return json({ error: "Choose an available HeyGen voice first." }, 400);
      const voice = await heygen("/v3/models/audio/voices/" + encodeURIComponent(voiceId));
      if (voice?.status !== "ACTIVE") return json({ error: "That voice is not ready yet. Choose an ACTIVE voice or wait for your clone to finish." }, 409);
      if (voice?.mode === "professional") return json({ error: "Professional voice clones are not enabled in StoryVerse's free test narration. Choose an instant voice or instant clone." }, 402);
      const result = await heygen("/v3/models/audio/tts", { method: "POST", body: JSON.stringify({
        model: heygenTtsModel, voice_id: voiceId, text, language: "en", expressiveness_boost: 0.8,
      }) });
      if (!result?.audio_url) throw new Error("HeyGen did not return an audio file.");
      return json({ audioUrl: result.audio_url, duration: result.duration, requestId: result.request_id });
    }

    if (action === "video") {
      const prompt = String(body.prompt || "").trim();
      if (!prompt) return json({ error: "Add a story excerpt before creating an animated scene." }, 400);
      const duration = Math.max(5, Math.min(30, Math.round(Number(body.duration) || 10)));
      const result = await heygen("/v3/models/videos", { method: "POST", headers: { "Idempotency-Key": crypto.randomUUID() }, body: JSON.stringify({
        model: "heygen-video-1", mode: "text_to_video", prompt, duration, aspect_ratio: "16:9", resolution: "768p",
      }) });
      return json({ videoId: result?.video_id, status: result?.status || "pending" });
    }
    if (action === "video_status") {
      const id = String(body.videoId || "").trim();
      if (!id) return json({ error: "Missing video ID." }, 400);
      const result = await heygen("/v3/models/videos/" + encodeURIComponent(id));
      return json({ videoId: result?.video_id || id, status: result?.status, videoUrl: result?.video_url, failureMessage: result?.failure_message });
    }
    if (action === "music") {
      const query = String(body.query || "gentle cinematic instrumental storytelling").trim().slice(0, 200);
      const result = await heygen("/v3/audio/sounds?type=music&query=" + encodeURIComponent(query) + "&limit=10");
      return json({ sounds: Array.isArray(result) ? result : (result?.sounds || result?.items || []) });
    }
    return json({ error: "Unknown HeyGen action." }, 400);
  } catch (error) {
    const e = error as Error & { status?: number; detail?: unknown };
    console.error("story-media:", e.message);
    const status = e.status || 500;
    let message = e.message || "Narration could not be generated.";
    if (status === 402) message = "HeyGen's free narration allowance is exhausted or this voice requires paid API credits. Your Curtis Weal voice clone is still active; enable paid HeyGen Voice API usage to continue.";
    if (status === 429) message = "HeyGen narration is at its free-tier usage or capacity limit. Try again later; if this keeps happening, paid HeyGen API usage may be required.";
    return json({ error: message, detail: e.detail }, status);
  }
});
