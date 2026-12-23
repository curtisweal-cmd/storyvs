import { createClient } from "npm:@supabase/supabase-js@2";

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
    if (action !== "approve" && action !== "reject") {
      return json({ error: "Action must be approve or reject." }, 400);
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

    if (action === "approve") {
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
