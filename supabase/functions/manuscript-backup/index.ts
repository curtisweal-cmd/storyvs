import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "https://curtisweal-cmd.github.io",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const url = Deno.env.get("SUPABASE_URL");
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
if (!url || !serviceKey) throw new Error("Missing Supabase server configuration.");
const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

async function allRows<T>(table: string, select: string, ownerColumn: string, userId: string): Promise<T[]> {
  const rows: T[] = [];
  const pageSize = 500;
  for (let start = 0; ; start += pageSize) {
    const { data, error } = await admin
      .from(table)
      .select(select)
      .eq(ownerColumn, userId)
      .order(table === "stories" || table === "story_versions" ? "id" : "chapter_index", { ascending: true })
      .range(start, start + pageSize - 1);
    if (error) throw new Error(`Could not export ${table}: ${error.message}`);
    rows.push(...((data || []) as T[]));
    if (!data || data.length < pageSize) break;
  }
  return rows;
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const origin = req.headers.get("origin");
  if (origin && origin !== "https://curtisweal-cmd.github.io") return json({ error: "Origin not allowed." }, 403);

  const authorization = req.headers.get("authorization") || "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "Sign in to export your manuscripts." }, 401);

  const { data: authData, error: authError } = await admin.auth.getUser(token);
  if (authError || !authData.user) return json({ error: "Your session is invalid or expired. Sign in again." }, 401);
  const userId = authData.user.id;

  try {
    const stories = await allRows<Record<string, unknown>>(
      "stories",
      "id,user_id,author_id,title,genre,description,body,published,created_at,updated_at,ai_generated,character_names,original_body,edited_body,story_plan",
      "user_id",
      userId,
    );
    const versions = await allRows<Record<string, unknown>>(
      "story_versions",
      "id,story_id,user_id,title,genre,description,body,story_plan,created_at",
      "user_id",
      userId,
    );

    const chapters: Record<string, unknown>[] = [];
    const pageSize = 500;
    for (let start = 0; ; start += pageSize) {
      const { data, error } = await admin
        .from("novel_chapters")
        .select("chapter_id,novel_id,chapter_index,title,content,word_count,content_hash,batch_id,approved_by_gemini,created_at,novels!inner(user_id,story_id,title)")
        .eq("novels.user_id", userId)
        .order("chapter_index", { ascending: true })
        .range(start, start + pageSize - 1);
      if (error) throw new Error(`Could not export novel_chapters: ${error.message}`);
      chapters.push(...((data || []) as Record<string, unknown>[]));
      if (!data || data.length < pageSize) break;
    }

    const missingBodies = stories.filter((s) => typeof s.body !== "string" || !s.body.trim()).map((s) => s.id);
    const missingVersionBodies = versions.filter((v) => typeof v.body !== "string" || !v.body.trim()).map((v) => v.id);
    const missingChapterBodies = chapters.filter((c) => typeof c.content !== "string" || !c.content.trim()).map((c) => c.chapter_id);
    const totalBodyCharacters =
      stories.reduce((n, s) => n + (typeof s.body === "string" ? s.body.length : 0), 0) +
      versions.reduce((n, v) => n + (typeof v.body === "string" ? v.body.length : 0), 0) +
      chapters.reduce((n, c) => n + (typeof c.content === "string" ? c.content.length : 0), 0);

    return json({
      schema_version: 1,
      exported_at: new Date().toISOString(),
      exported_for: authData.user.email || null,
      counts: { stories: stories.length, story_versions: versions.length, novel_chapters: chapters.length },
      body_characters: {
        stories: stories.reduce((n, s) => n + (typeof s.body === "string" ? s.body.length : 0), 0),
        story_versions: versions.reduce((n, v) => n + (typeof v.body === "string" ? v.body.length : 0), 0),
        novel_chapters: chapters.reduce((n, c) => n + (typeof c.content === "string" ? c.content.length : 0), 0),
        total: totalBodyCharacters,
      },
      integrity: {
        complete: missingBodies.length === 0 && missingVersionBodies.length === 0 && missingChapterBodies.length === 0,
        missing_story_bodies: missingBodies,
        missing_version_bodies: missingVersionBodies,
        missing_chapter_bodies: missingChapterBodies,
      },
      stories,
      story_versions: versions,
      novel_chapters: chapters,
    });
  } catch (error) {
    console.error("Manuscript backup failed:", error);
    return json({ error: error instanceof Error ? error.message : "Backup failed." }, 500);
  }
});
