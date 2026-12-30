import { createClient } from "npm:@supabase/supabase-js@2";
import { freeTitle } from "../_shared/decide.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false, autoRefreshToken: false } },
);

/** Puts the owner's words into the chapter and into every full copy of the story that holds it, or says why not. */
export function editChapter(state: Record<string, unknown>, number: number, was: string, now: string): Record<string, unknown> | string {
  const text = now.trim(), before = was.trim();
  if (!text) return "The chapter is empty.";
  if (text.length > 100000) return "That chapter is too long to save.";
  const chapters = (Array.isArray(state.chapters) ? state.chapters : []) as Record<string, unknown>[];
  const at = chapters.findIndex((chapter) => Number(chapter.number) === number);
  if (at < 0) return "That chapter is not in this batch.";
  if (!before || String(chapters[at].body || "").trim() !== before) return "This chapter was changed somewhere else. Refresh and try again.";
  const start = String(state.expected_body || "").length;
  let found = 0;
  const versions = ((Array.isArray(state.versions) ? state.versions : []) as Record<string, unknown>[]).map((version) => {
    const body = String(version.body || "");
    // Only the bot's part is searched, so the story you already had is never touched.
    const place = body.indexOf("\n\n" + before, start);
    if (place < 0) return version;
    found++;
    return { ...version, body: body.slice(0, place + 2) + text + body.slice(place + 2 + before.length) };
  });
  if (!versions.length || String(versions[versions.length - 1].body).indexOf("\n\n" + text, start) < 0 || !found) return "That chapter could not be found in the full story.";
  const summary = state.review_summary as Record<string, unknown> | undefined;
  return {
    ...state, versions,
    chapters: chapters.map((chapter, i) => i === at ? { ...chapter, body: text } : chapter),
    ...(summary && Array.isArray(summary.chapters) ? { review_summary: { ...summary, chapters: summary.chapters.map((c: Record<string, unknown>) =>
      Number(c.number) === number ? { ...c, words: text.split(/\s+/).length, edited_by_owner: true } : c) } } : {}),
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST." }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    const match = authorization.match(/^Bearer\s+(.+)$/i);
    if (!match) return json({ error: "Sign in to review this batch." }, 401);

    const { data: authData, error: authError } = await admin.auth.getUser(match[1]);
    if (authError || !authData.user) {
      return json({ error: "Your session is not valid. Sign in again." }, 401);
    }
    const userId = authData.user.id;

    let body: Record<string, unknown>;
    try {
      body = await req.json();
    } catch {
      return json({ error: "Invalid request body." }, 400);
    }

    const batchId = String(body.batch_id || "").trim();
    const action = String(body.action || "").trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(batchId)) {
      return json({ error: "A valid batch ID is required." }, 400);
    }
    if (action !== "approve" && action !== "reject" && action !== "edit") {
      return json({ error: "Action must be approve, reject or edit." }, 400);
    }

    const { data: batch, error: batchError } = await admin
      .from("bot_batches")
      .select("batch_id,status,working_state,bot_id")
      .eq("batch_id", batchId)
      .maybeSingle();
    if (batchError) throw new Error("Could not load the batch.");
    if (!batch) return json({ error: "Batch not found." }, 404);

    const state = batch.working_state && typeof batch.working_state === "object"
      ? batch.working_state as Record<string, unknown>
      : {};
    if (String(state.user_id || "") !== userId) {
      return json({ error: "Only the story owner can decide this batch." }, 403);
    }
    if (batch.status !== "reviewed" || state.stage !== "awaiting_approval") {
      return json({ error: "This batch is no longer waiting for owner approval." }, 409);
    }

    // The owner's own changes to a finished chapter. A bot that is still writing never gets this far.
    if (action === "edit") {
      const edited = editChapter(state, Number(body.number), String(body.was ?? ""), String(body.body ?? ""));
      if (typeof edited === "string") return json({ error: edited }, 409);
      const { data: saved, error } = await admin.from("bot_batches").update({ working_state: edited })
        .eq("batch_id", batchId).eq("status", "reviewed").eq("review_state", "awaiting_approval").select("batch_id");
      if (error) throw new Error("Could not save the edit: " + error.message);
      if (!saved?.length) return json({ error: "This batch is no longer waiting for you." }, 409);
      return json({ success: true, action, batch_id: batchId });
    }

    if (action === "approve") {
      // A bot can't have two books with one name, so a second "Ember" becomes "Ember (2)". See freeTitle in _shared/decide.ts.
      if (state.story_id === null || state.story_id === undefined) {
        const title = String(state.title || "Untitled novel"), name = await freeTitle(admin, batch.bot_id, title);
        if (name !== title) {
          const { data: named, error } = await admin.from("bot_batches").update({ working_state: { ...state, title: name } })
            .eq("batch_id", batchId).eq("status", "reviewed").eq("review_state", "awaiting_approval").select("batch_id");
          if (error) throw new Error("Could not name the book: " + error.message);
          if (!named?.length) return json({ error: "This batch is no longer waiting for you." }, 409);
        }
      }
      const { data: storyId, error } = await admin.rpc("approve_story_bot_batch", {
        p_batch_id: batchId,
      });
      if (error) {
        console.error("approve_story_bot_batch failed:", error.message);
        return json({ error: "Approval failed. The manuscript was not confirmed saved." }, 409);
      }
      return json({ success: true, action, batch_id: batchId, story_id: Number(storyId) });
    }

    const { error } = await admin.rpc("reject_story_bot_batch", { p_batch_id: batchId });
    if (error) {
      console.error("reject_story_bot_batch failed:", error.message);
      return json({ error: "Rejection failed. Refresh the approval queue and try again." }, 409);
    }
    return json({ success: true, action, batch_id: batchId });
  } catch (error) {
    console.error("story-bot-decision failed:", (error as Error).message);
    return json({ error: "The approval request could not be completed." }, 500);
  }
});
