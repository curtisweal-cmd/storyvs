-- Phase 0 · step 2 · READ-ONLY full export. Changes nothing.
-- Run each statement on its own and save the result to a file (execute_sql with
-- _save_result_to_file: true). Each returns ONE row holding a JSON array of every row.
-- The files hold manuscripts: NEVER commit them to the storyvs repo (it is public).
-- Deliver them to Curtis directly and keep a copy outside the repo.

select coalesce(json_agg(t order by t.id), '[]'::json) as rows from public.stories t;
select coalesce(json_agg(t order by t.id), '[]'::json) as rows from public.story_versions t;
select coalesce(json_agg(t), '[]'::json) as rows from public.novels t;
select coalesce(json_agg(t), '[]'::json) as rows from public.novel_chapters t;
select coalesce(json_agg(t), '[]'::json) as rows from public.novel_chapter_versions t;
select coalesce(json_agg(t), '[]'::json) as rows from public.story_series t;
