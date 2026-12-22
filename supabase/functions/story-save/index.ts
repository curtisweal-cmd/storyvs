import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
const stableJson = (value: unknown): string => {
  if (Array.isArray(value)) return "[" + value.map(stableJson).join(",") + "]";
  if (value && typeof value === "object") {
    const object = value as Record<string, unknown>;
    return "{" + Object.keys(object).sort().map((key) => JSON.stringify(key) + ":" + stableJson(object[key])).join(",") + "}";
  }
  return JSON.stringify(value) ?? "null";
};

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const token = (req.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
    if (!token) return json({ error: "Sign in to save your story." }, 401);
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    if (authError || !authData.user) return json({ error: "Your session is not valid. Sign in again." }, 401);
    const userId = authData.user.id;

    let body: Record<string, unknown>;
    try { body = await req.json(); } catch { return json({ error: "Invalid save request." }, 400); }

    const title = String(body.title || "").trim();
    const genre = String(body.genre || "Other").trim();
    const description = String(body.description || "").trim();
    const storyPlan = body.story_plan && typeof body.story_plan === "object"
      ? body.story_plan as Record<string, unknown>
      : {};
    const versions = Array.isArray(body.versions) ? body.versions as Record<string, unknown>[] : [];

    if (!title) return json({ error: "A story title is required." }, 400);
    if (versions.length < 1 || versions.length > 3) {
      return json({ error: "Provide one to three complete manuscript snapshots." }, 400);
    }
    if (versions.some((version) => !String(version.body || "").trim())) {
      return json({ error: "A manuscript snapshot is empty. Nothing was saved." }, 400);
    }

    const hasStoryId = body.story_id !== undefined && body.story_id !== null && String(body.story_id).trim() !== "";
    const requestedStoryId = Number(body.story_id);
    if (hasStoryId && (!Number.isSafeInteger(requestedStoryId) || requestedStoryId <= 0)) {
      return json({ error: "The story ID is invalid. No new story was created." }, 400);
    }
    if (hasStoryId) {
      const { data: last, error: readError } = await admin.from("story_versions")
        .select("title,genre,description,body,story_plan")
        .eq("story_id", requestedStoryId)
        .eq("user_id", userId)
        .order("created_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (readError) throw new Error("Could not check the latest saved version: " + readError.message);

      const newest = versions[versions.length - 1];
      const same = last
        && last.title === String(newest.title || title)
        && last.genre === genre
        && last.description === description
        && last.body === String(newest.body)
        && stableJson(last.story_plan || {}) === stableJson(storyPlan);
      if (same) return json({ story_id: requestedStoryId, versions_saved: 0, unchanged: true });

      const { data, error } = await admin.rpc("append_story_with_versions", {
        p_story_id: requestedStoryId,
        p_title: title,
        p_genre: genre,
        p_description: description,
        p_user_id: userId,
        p_story_plan: storyPlan,
        p_versions: versions,
      });
      if (error) throw new Error("Atomic story update failed: " + error.message);
      return json({ story_id: Number(data), versions_saved: versions.length, updated: true });
    }

    const { data, error } = await admin.rpc("save_story_with_versions", {
      p_title: title,
      p_genre: genre,
      p_description: description,
      p_ai_generated: Boolean(body.ai_generated),
      p_user_id: userId,
      p_story_plan: storyPlan,
      p_versions: versions,
    });
    if (error) throw new Error("Atomic story save failed: " + error.message);
    return json({ story_id: Number(data), versions_saved: versions.length, created: true });
  } catch (error) {
    const message = (error as Error).message || "Story save failed.";
    console.error("story-save failed:", message);
    return json({ error: message }, 500);
  }
});
