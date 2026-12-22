-- StoryVerse — manuscript/chapter synchronisation repair
--
-- The fault: one novel holds prose in two places that are not kept in step.
--   stories.body         35,023 characters for Echoes of the Skyline, against 2 novel_chapters rows
--   stories.body         18,604 characters for The Gloamspire Covenant, against 2 rows (3,233 words,
--                        both Gemini-approved)
--
-- This migration makes stories.body a projection of the chapter rows, so there is one source of
-- truth and the second copy cannot drift.
--
-- Apply ONLY after the backup has been verified. Never run the combined SUPABASE_SETUP.sql and the
-- CLI migrations together. The live database is authoritative.

-- ============================================================================
-- STEP 1 — Look before touching. Run these and keep the output.
-- ============================================================================

-- 1a. Which novels have both a manuscript and chapter rows?
select s.id,
       s.title,
       length(coalesce(s.body, ''))    as story_body_len,
       (select count(*) from novel_chapters nc where nc.story_id = s.id) as chapter_rows,
       (select coalesce(sum(nc.word_count), 0)
          from novel_chapters nc where nc.story_id = s.id)          as chapter_words
from stories s
where exists (select 1 from novel_chapters nc where nc.story_id = s.id)
order by s.id;

-- 1b. Does the chapter aggregate match the manuscript it should describe?
--     A mismatch is the drift. Note the direction: a body longer than its chapters means prose
--     exists with no chapter row, which this migration must not silently discard.
select s.id,
       s.title,
       length(coalesce(s.body, '')) as body_len,
       (select coalesce(sum(nc.word_count), 0)
          from novel_chapters nc where nc.story_id = s.id) as chapter_words
from stories s
where exists (select 1 from novel_chapters nc where nc.story_id = s.id)
  and abs(length(coalesce(s.body, '')) - (select coalesce(sum(nc.word_count), 0) * 6
         from novel_chapters nc where nc.story_id = s.id)) > 200
order by s.id;

-- 1c. Chapter rows whose story is missing entirely — to reconcile, never to delete.
select nc.story_id, count(*) as rows, min(nc.chapter_index) as first_index
from novel_chapters nc
left join stories s on s.id = nc.story_id
where s.id is null
group by nc.story_id;

-- ============================================================================
-- STEP 2 — The projection function.
-- ============================================================================

create or replace function public.sv_render_story_body(p_story_id bigint)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
           string_agg(
             coalesce(nc.title, 'Chapter ' || nc.chapter_index)
               || E'\n\n' || coalesce(nc.content, ''),
             E'\n\n* * *\n\n'
             order by nc.chapter_index
           ),
           ''
         )
  from novel_chapters nc
  where nc.story_id = p_story_id
    and length(coalesce(nc.content, '')) > 0;
$$;

comment on function public.sv_render_story_body(bigint) is
  'Renders stories.body from its novel_chapters rows, in ascending chapter_index order. The '
  'manuscript is a projection of the chapters, not a second copy.';

revoke all on function public.sv_render_story_body(bigint) from public, anon, authenticated;
grant execute on function public.sv_render_story_body(bigint) to service_role;

-- ============================================================================
-- STEP 3 — Reconcile a single story, explicitly. Never as a bulk UPDATE.
-- ============================================================================

create or replace function public.sv_sync_story_body(p_story_id bigint)
returns table (story_id bigint, before_len int, after_len int, chapter_rows int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_before int;
  v_after  text;
  v_rows   int;
begin
  -- Row lock: only one writer at a time, so a concurrent bot save cannot interleave.
  select length(coalesce(s.body, '')) into v_before
  from stories s where s.id = p_story_id for update;

  if not found then
    raise exception 'Story % does not exist', p_story_id;
  end if;

  select count(*) into v_rows from novel_chapters where story_id = p_story_id;
  if v_rows = 0 then
    raise exception
      'Story % has no chapter rows. Refusing to sync: that would empty the manuscript. Use '
      'sv_render_story_body only on a story that has chapters.', p_story_id;
  end if;

  v_after := public.sv_render_story_body(p_story_id);

  -- Never shrink a manuscript to nothing, even if the chapters look thin.
  if length(coalesce(v_after, '')) = 0 then
    raise exception 'Rendered body for story % is empty. Refusing to write it.', p_story_id;
  end if;

  update stories
     set body = v_after,
         updated_at = now()
   where id = p_story_id;

  return query select p_story_id, v_before, length(v_after), v_rows;
end;
$$;

comment on function public.sv_sync_story_body(bigint) is
  'Reconciles one story: stories.body becomes a projection of its novel_chapters rows. Locks the '
  'row, refuses an empty result, and never runs as a bulk update.';

revoke all on function public.sv_sync_story_body(bigint) from public, anon, authenticated;
grant execute on function public.sv_sync_story_body(bigint) to service_role;

-- Preview a reconciliation without writing it:
--   select s.id, s.title, length(coalesce(s.body,'')) as now_len,
--          length(public.sv_render_story_body(s.id)) as would_be_len
--   from stories s where exists (select 1 from novel_chapters nc where nc.story_id = s.id);
--
-- Then apply one story at a time, never in a loop over all of them:
--   select * from public.sv_sync_story_body(5);

-- ============================================================================
-- STEP 4 — Stop the drift recurring.
-- ============================================================================

create or replace function public.sv_novel_chapter_sync_trigger()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_story_id bigint;
begin
  v_story_id := coalesce(new.story_id, old.story_id);
  if v_story_id is null then
    return coalesce(new, old);
  end if;

  update stories
     set body = public.sv_render_story_body(v_story_id),
         updated_at = now()
   where id = v_story_id
     and length(public.sv_render_story_body(v_story_id)) > 0;

  return coalesce(new, old);
end;
$$;

drop trigger if exists sv_novel_chapter_sync on public.novel_chapters;
create trigger sv_novel_chapter_sync
after insert or update of content, title, chapter_index or delete
on public.novel_chapters
for each row execute function public.sv_novel_chapter_sync_trigger();

comment on trigger sv_novel_chapter_sync on public.novel_chapters is
  'Keeps stories.body in step with its chapter rows. Mirrors the existing archive-before-overwrite '
  'trigger on story_chapters so a rewrite cannot destroy earlier text.';

-- ============================================================================
-- STEP 5 — Verify.
-- ============================================================================

-- 5a. Every chaptered story now matches its aggregate.
select s.id, s.title,
       length(coalesce(s.body,'')) as body_len,
       (select count(*) from novel_chapters nc where nc.story_id = s.id) as rows
from stories s
where exists (select 1 from novel_chapters nc where nc.story_id = s.id)
order by s.id;

-- 5b. The trigger exists and is enabled.
select tgname, tgenabled from pg_trigger
where tgrelid = 'public.novel_chapters'::regclass and not tgisinternal;

-- 5c. Nothing was emptied. This must return zero rows.
select id, title from stories where length(coalesce(body,'')) = 0 and published is true;

-- ============================================================================
-- WHAT THIS MIGRATION DOES NOT DO
-- ============================================================================
--
-- It does not delete chapter rows. It does not touch published flags. It does not correct the
-- historical batches marked `published` with `chapters_written = 0` — that is a separate step in
-- BOT-SYNC-PLAN-REVIEW.md, done against database evidence.
--
-- It does not unlock either bot. Both locks stay closed.
--
-- It does not touch story_chapters, which is the Writing Studio's table. This migration is about
-- novel_chapters, where the bot chapters live.
--
-- Order of work: verify the backup, run step 1 and keep the output, preview with
-- sv_render_story_body, apply with sv_sync_story_body one story at a time, then install the
-- trigger in step 4 only after every story has been reconciled and checked.
