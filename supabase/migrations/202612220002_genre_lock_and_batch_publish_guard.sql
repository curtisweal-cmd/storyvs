-- StoryVerse — genre lock, and a guard against a published batch with no chapters
--
-- Two things the live database is missing, read from pg_catalog on 22 December 2026.
-- Nothing here has been applied. The connection that read the database is read-only.

-- ============================================================================
-- STEP 1 — Look first
-- ============================================================================

select n.novel_id, n.title, n.bot_id, n.genre, n.status, n.abandoned,
       (select count(*) from public.novel_chapters c where c.novel_id = n.novel_id) as chapters,
       (select coalesce(sum(c.word_count),0) from public.novel_chapters c
         where c.novel_id = n.novel_id) as words
from public.novels n order by n.title;

select batch_id, bot_id, status, review_state, chapters_written, words_produced
from public.bot_batches
where status = 'published' and chapters_written = 0
order by started_at desc;

select count(*) as novels_needing_a_lock
from public.novels n
where n.genre_locked_at is null
  and exists (select 1 from public.novel_chapters c where c.novel_id = n.novel_id);

-- ============================================================================
-- STEP 2 — Give the novel a genre lock
-- ============================================================================

begin;

alter table public.novels
  add column if not exists genre_locked_at timestamptz,
  add column if not exists genre_locked_by text;

comment on column public.novels.genre_locked_at is
  'When the genre was frozen for this book. Set when the first chapter is written. A novel with '
  'this set may not change genre except at a book boundary.';
comment on column public.novels.genre_locked_by is
  'Which bot locked the genre.';

update public.novels n
   set genre_locked_at = coalesce(n.genre_locked_at, now()),
       genre_locked_by = coalesce(n.genre_locked_by, n.bot_id)
 where n.genre_locked_at is null
   and exists (select 1 from public.novel_chapters c where c.novel_id = n.novel_id);

create or replace function public.sv_guard_novel_genre() returns trigger
language plpgsql
set search_path to 'pg_catalog','public'
as $$
begin
  if tg_op = 'UPDATE' then
    if new.genre is distinct from old.genre and old.genre_locked_at is not null then
      raise exception
        'Novel % has its genre locked to "%" — a genre may only change at a book boundary',
        old.novel_id, old.genre;
    end if;
    if old.genre is null and new.genre is not null and old.genre_locked_at is null
       and exists (select 1 from public.novel_chapters c where c.novel_id = old.novel_id) then
      new.genre_locked_at := now();
      new.genre_locked_by := coalesce(new.genre_locked_by, new.bot_id);
    end if;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_novel_genre on public.novels;
create trigger trg_guard_novel_genre
before update of genre on public.novels
for each row execute function public.sv_guard_novel_genre();

create or replace function public.sv_lock_genre_on_first_chapter() returns trigger
language plpgsql
set search_path to 'pg_catalog','public'
as $$
begin
  update public.novels
     set genre_locked_at = coalesce(genre_locked_at, now()),
         genre_locked_by = coalesce(genre_locked_by, bot_id)
   where novel_id = new.novel_id and genre_locked_at is null;
  return new;
end $$;

drop trigger if exists trg_lock_genre_on_first_chapter on public.novel_chapters;
create trigger trg_lock_genre_on_first_chapter
after insert on public.novel_chapters
for each row execute function public.sv_lock_genre_on_first_chapter();

commit;

-- ============================================================================
-- STEP 3 — Stop a batch being marked published with nothing written
-- ============================================================================

begin;

create or replace function public.sv_guard_batch_publish() returns trigger
language plpgsql
set search_path to 'pg_catalog','public'
as $$
begin
  if new.status = 'published' and coalesce(new.chapters_written, 0) = 0 then
    raise exception
      'Batch % may not be marked published with 0 chapters written — park it as blocked with a reason',
      new.batch_id;
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_batch_publish on public.bot_batches;
create trigger trg_guard_batch_publish
before insert or update of status, chapters_written on public.bot_batches
for each row execute function public.sv_guard_batch_publish();

commit;

-- ============================================================================
-- STEP 4 — Correct the historical rows, deliberately
-- ============================================================================
-- Run ONLY after reading the STEP 1 output and confirming the four batch_ids.
--
-- begin;
-- update public.bot_batches
--    set status = 'blocked',
--        review_state = 'blocked',
--        blocked_reason = coalesce(blocked_reason, 'Published with 0 chapters — historical '
--          'publish-before-write bug. Corrected. No manuscript was affected.'),
--        finished_at = coalesce(finished_at, now())
--  where status = 'published' and chapters_written = 0;
-- commit;

-- ============================================================================
-- STEP 5 — Verify
-- ============================================================================

select title, genre, genre_locked_at is not null as locked, abandoned
from public.novels order by title;

select count(*) as bad_published_batches
from public.bot_batches where status = 'published' and chapters_written = 0;

-- ============================================================================
-- WHAT THIS DOES NOT DO
-- ============================================================================
-- It does not touch novel_chapters, stories, story_versions or any manuscript text.
-- It does not change the genre of any existing novel — it only freezes what is there.
-- It does not unlock either bot.
-- It does not fix the retired model name, which is the thing stopping runs. That is a secret,
-- not SQL. See FIXES-TO-APPLY.md, Fix 1.
