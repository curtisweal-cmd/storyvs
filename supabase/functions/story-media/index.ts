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

async function heygen(path: string, init: RequestInit = {}) {
  if (!heygenKey) throw new Error("HeyGen is not connected yet. Add HEYGEN_API_KEY to the StoryVerse Supabase Edge Function secrets.");
  const response = await fetch("https://api.heygen.com" + path, {
    ...init,
    headers: { "X-Api-Key": heygenKey, "Content-Type": "application/json", ...(init.headers || {}) },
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
  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid request body." }, 400); }

  try {
    const action = String(body.action || "");
    if (action === "voices") {
      const type = body.type === "private" ? "private" : "public";
      const result = await heygen(`/v3/models/audio/voices?type=${type}&limit=50${type === "public" ? "&language=en" : ""}`);
      return json({ voices: result?.voices || result?.items || [] });
    }
    if (action === "speak") {
      const text = String(body.text || "").trim(), voiceId = String(body.voiceId || "").trim();
      if (!text || text.length > 10000) return json({ error: "Narration must be between 1 and 10,000 characters." }, 400);
      if (!voiceId) return json({ error: "Choose a HeyGen voice first." }, 400);
      // Free test model only. Paid narration is never selected automatically.
      const result = await heygen("/v3/models/audio/tts", { method: "POST", body: JSON.stringify({
        model: "heygen-voice-1-turbo-free", voice_id: voiceId, text, expressiveness_boost: 0.8,
      }) });
      return json({ audioUrl: result?.audio_url, duration: result?.duration, requestId: result?.request_id });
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
      return json({ sounds: result?.sounds || result?.items || [] });
    }
    return json({ error: "Unknown HeyGen action." }, 400);
  } catch (error) {
    const e = error as Error & { status?: number; detail?: unknown };
    console.error("story-media:", e.message);
    return json({ error: e.message, detail: e.detail }, e.status || 500);
  }
});
