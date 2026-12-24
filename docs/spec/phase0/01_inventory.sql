-- Phase 0 · step 1 · READ-ONLY inventory and fingerprints. Changes nothing.
-- Run each statement on its own through the Supabase connector (execute_sql) and save each result
-- as JSON. A statement that errors means that table is missing: record that, do not create it.
-- md5 is computed by Postgres over the UTF-8 text, so verify_backup.py can recompute it offline.

-- 1a. Row counts for every public table (estimate first, exact counts below for protected tables)
select relname as table_name, n_live_tup as approx_rows
from pg_stat_user_tables where schemaname = 'public' order by relname;

-- 1b. stories: one fingerprint row per story
select id, user_id, title, published, length(coalesce(body,'')) as body_chars,
       md5(coalesce(body,'')) as body_md5, created_at, updated_at
from public.stories order by id;

-- 1c. story_versions: one fingerprint row per saved version
select id, story_id, user_id, title, length(coalesce(body,'')) as body_chars,
       md5(coalesce(body,'')) as body_md5, created_at
from public.story_versions order by id;

-- 1d. the other manuscript-bearing tables (exact counts)
select 'novels' as t, count(*) from public.novels
union all select 'novel_chapters', count(*) from public.novel_chapters
union all select 'novel_chapter_versions', count(*) from public.novel_chapter_versions
union all select 'story_series', count(*) from public.story_series
union all select 'story_chapters', count(*) from public.story_chapters
union all select 'story_sections', count(*) from public.story_sections
union all select 'bot_batches', count(*) from public.bot_batches;
