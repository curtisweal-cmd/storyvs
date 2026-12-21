import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";

const databaseUrl = process.env.SUPABASE_DB_URL;
if (!databaseUrl) {
  console.error("Set SUPABASE_DB_URL to the target Supabase Postgres connection string.");
  process.exit(2);
}

const migrationPath = new URL(
  "../supabase/migrations/202612210002_preserve_bot_story_edits.sql",
  import.meta.url,
);
const migration = readFileSync(migrationPath, "utf8");

function extractFunction(sql) {
  const match = sql.match(
    /create\s+or\s+replace\s+function\s+public\.sync_novel_to_stories\s*\(\s*\)[\s\S]*?as\s+\$function\$([\s\S]*?)\$function\$/i,
  );
  if (!match) throw new Error("Could not find sync_novel_to_stories() in migration.");
  return match[1];
}

function normalize(sql) {
  return sql.replace(/--[^\n]*/g, "").replace(/\s+/g, " ").trim().toLowerCase();
}

const expected = normalize(extractFunction(migration));
const query = "select pg_get_functiondef('public.sync_novel_to_stories()'::regprocedure)";
const result = spawnSync("psql", [databaseUrl, "-X", "-qAt", "-v", "ON_ERROR_STOP=1", "-c", query], {
  encoding: "utf8",
});
if (result.status !== 0) {
  console.error(result.stderr || "psql failed.");
  process.exit(result.status ?? 1);
}

const actual = normalize(extractFunction(result.stdout));
if (actual !== expected) {
  console.error("DATABASE DRIFT: public.sync_novel_to_stories() differs from the checked-in migration.");
  process.exit(1);
}

console.log("Database function drift check passed: public.sync_novel_to_stories()");
