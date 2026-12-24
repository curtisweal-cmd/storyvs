// Phase 0 read-only inventory of the live database, run by .github/workflows/phase0-inventory.yml.
// Every query only reads. Output goes to a PUBLIC log (the repo is public), so it prints no story
// text, titles, emails or user ids: only ids, counts, lengths, md5 checksums and structure.
const ref = process.env.PROJECT_REF, token = process.env.SUPABASE_ACCESS_TOKEN;
if (!ref || !token) { console.error("PROJECT_REF and SUPABASE_ACCESS_TOKEN are required."); process.exit(1); }

// Every query here is a plain SELECT. read_only asks the API to enforce that as well; an API that
// does not know the flag is retried without it (the SQL is still read-only).
async function q(sql) {
  const call = (body) => fetch(`https://api.supabase.com/v1/projects/${ref}/database/query`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  let r = await call({ query: sql, read_only: true });
  if (r.status === 400 && /read_only/i.test(await r.clone().text())) r = await call({ query: sql });
  const text = await r.text();
  if (!r.ok) return { error: `${r.status}: ${text.slice(0, 300)}` };
  try { return JSON.parse(text); } catch { return { error: "not JSON: " + text.slice(0, 200) }; }
}

const checks = [
  ["Row counts (exact) for protected tables", `
    select 'stories' as t, count(*) from public.stories
    union all select 'story_versions', count(*) from public.story_versions
    union all select 'novels', count(*) from public.novels
    union all select 'novel_chapters', count(*) from public.novel_chapters
    union all select 'novel_chapter_versions', count(*) from public.novel_chapter_versions
    union all select 'story_series', count(*) from public.story_series
    union all select 'story_chapters', count(*) from public.story_chapters
    union all select 'story_sections', count(*) from public.story_sections
    union all select 'bot_batches', count(*) from public.bot_batches
    union all select 'admins', count(*) from public.admins`],
  ["All public tables (approximate rows)", `
    select relname as table_name, n_live_tup as approx_rows from pg_stat_user_tables
    where schemaname = 'public' order by relname`],
  ["stories fingerprints (no titles or text)", `
    select id, published, length(coalesce(body,'')) as body_chars, md5(coalesce(body,'')) as body_md5,
           updated_at from public.stories order by id`],
  ["story_versions fingerprints", `
    select id, story_id, length(coalesce(body,'')) as body_chars, md5(coalesce(body,'')) as body_md5, created_at
    from public.story_versions order by id`],
  ["Saved versions per story", `
    select story_id, count(*) as versions from public.story_versions group by story_id order by story_id`],
  ["Backup tables present", `
    select table_name from information_schema.tables where table_schema = 'public'
    and (table_name ilike '%backup%' or table_name ilike '%snapshot%') order by 1`],
  ["Live migrations", `select version, name from supabase_migrations.schema_migrations order by version`],
  ["Database functions the repo does not define (do they exist live?)", `
    select p.proname, pg_get_function_identity_arguments(p.oid) as args, p.prosecdef as security_definer
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname in ('append_story_with_versions','approve_story_bot_batch',
      'claim_story_bot_batch','reject_story_bot_batch','save_story_with_versions') order by 1`],
  ["What deleting a story does to its versions and chapters", `
    select c.conrelid::regclass as child_table, c.confrelid::regclass as parent_table,
      case c.confdeltype when 'c' then 'CASCADE (deleted with it)' when 'r' then 'RESTRICT' when 'n' then 'SET NULL'
        when 'a' then 'NO ACTION' else c.confdeltype::text end as on_delete
    from pg_constraint c where c.contype = 'f' and c.confrelid = 'public.stories'::regclass order by 1`],
  ["Scheduled jobs (names and timing only)", `select jobid, jobname, schedule, active from cron.job order by jobid`],
  ["Story series rows (ids only)", `select story_id, chapters, last_run from public.story_series order by story_id`],
];

let failed = 0;
const out = ["# Phase 0 live inventory", "", `Read-only. Run ${new Date().toISOString()}.`, ""];
for (const [title, sql] of checks) {
  const rows = await q(sql);
  out.push(`## ${title}`, "");
  if (rows.error) { failed++; out.push("Could not read: `" + rows.error.replace(/`/g, "'") + "`", ""); continue; }
  if (!rows.length) { out.push("_none_", ""); continue; }
  const cols = Object.keys(rows[0]);
  out.push("| " + cols.join(" | ") + " |", "|" + cols.map(() => "---").join("|") + "|");
  for (const r of rows) out.push("| " + cols.map((c) => String(r[c] ?? "")).join(" | ") + " |");
  out.push("");
}
const text = out.join("\n");
console.log(text);
if (process.env.GITHUB_STEP_SUMMARY) (await import("node:fs")).appendFileSync(process.env.GITHUB_STEP_SUMMARY, text + "\n");
if (failed === checks.length) process.exit(1);
