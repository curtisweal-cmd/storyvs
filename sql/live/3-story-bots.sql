-- Storyvs phase 3: what the story bots need from the database. It is safe to run twice.
-- No story, saved version or chapter is changed.
begin;

-- 1. The spare copy of everything the bots write. The server had no right to fill it.
grant select, insert on table public.bot_writing_store to service_role;

-- 2. A book's genre is chosen at the start and locked while the book is being written. It opens again when the
--    book is finished (novels.abandoned), which is the book boundary.
alter table public.novels
  add column if not exists genre_locked_at timestamptz,
  add column if not exists genre_locked_by text;
comment on column public.novels.genre_locked_at is 'When this book''s genre was locked: at the first approved batch.';

create or replace function public.sv_guard_novel_genre() returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $$
begin
  if tg_op = 'UPDATE' and new.genre is distinct from old.genre and old.genre_locked_at is not null and old.abandoned is not true then
    raise exception 'The genre of "%" is locked to % until the book is finished', old.title, old.genre;
  end if;
  -- Bot chapters are saved with the story itself, so the first approved batch is what starts the book.
  if new.genre_locked_at is null and new.genre is not null and new.last_batch_id is not null then
    new.genre_locked_at := now();
    new.genre_locked_by := new.bot_id;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_novel_genre on public.novels;
create trigger trg_guard_novel_genre before insert or update on public.novels
  for each row execute function public.sv_guard_novel_genre();
-- The older way of saving bot chapters, one row each, locks the genre too.
create or replace function public.sv_lock_genre_on_first_chapter() returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $$
begin
  update public.novels set genre_locked_at = now(), genre_locked_by = bot_id
   where novel_id = new.novel_id and genre_locked_at is null and genre is not null;
  return new;
end $$;
drop trigger if exists trg_lock_genre_on_first_chapter on public.novel_chapters;
create trigger trg_lock_genre_on_first_chapter after insert on public.novel_chapters
  for each row execute function public.sv_lock_genre_on_first_chapter();
update public.novels n set genre_locked_at = now(), genre_locked_by = n.bot_id
 where n.genre_locked_at is null and n.genre is not null
   and (n.last_batch_id is not null or exists (select 1 from public.novel_chapters c where c.novel_id = n.novel_id));

-- 3. A batch with nothing written can never be marked published. The four old rows from 21 December are left as they are.
create or replace function public.sv_guard_batch_publish() returns trigger
language plpgsql
set search_path to 'pg_catalog', 'public'
as $$
begin
  if new.status = 'published' and coalesce(new.chapters_written, 0) = 0 then
    raise exception 'Batch % has no chapters, so it cannot be marked published', new.batch_id;
  end if;
  return new;
end $$;
drop trigger if exists trg_guard_batch_publish on public.bot_batches;
create trigger trg_guard_batch_publish before insert or update of status, chapters_written on public.bot_batches
  for each row execute function public.sv_guard_batch_publish();

-- 4. Which writing bots the owner has dropped.
create table if not exists public.bot_writers (
  id text primary key,
  dropped boolean not null default false,
  updated_at timestamptz not null default now()
);
alter table public.bot_writers enable row level security;
revoke all on table public.bot_writers from public, anon, authenticated;
grant select, insert, update on table public.bot_writers to service_role;

-- 5. A record of every check: which bot wrote, which bot checked, and what it said. Kept 30 days (D-08).
create table if not exists public.bot_checks (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  user_id uuid not null references auth.users(id) on delete cascade,
  batch_id uuid references public.bot_batches(batch_id) on delete cascade,
  story_title text,
  kind text not null,
  chapter integer,
  writer text,
  checker text,
  score numeric,
  verdict text,
  findings jsonb not null default '{}'::jsonb,
  excerpt text
);
create index if not exists bot_checks_owner_idx on public.bot_checks (user_id, created_at desc);
alter table public.bot_checks enable row level security;
revoke all on table public.bot_checks from public, anon, authenticated;
grant select, insert, delete on table public.bot_checks to service_role;

create or replace function public.sv_clear_old_bot_checks() returns void
language sql
security definer
set search_path to 'pg_catalog', 'public'
as $$
  delete from public.bot_checks where created_at < now() - interval '30 days';
  -- The same findings also sit beside a batch that is waiting or was turned down. The chapters stay.
  update public.bot_batches set working_state = working_state - 'review_summary'
   where working_state ? 'review_summary' and coalesce(finished_at, started_at) < now() - interval '30 days';
$$;
revoke all on function public.sv_clear_old_bot_checks() from public, anon, authenticated;
do $do$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('storyverse-clear-bot-checks', '30 9 * * *', 'select public.sv_clear_old_bot_checks()');
  end if;
end
$do$;

-- 6. Approving a batch works as before, and now keeps which bot wrote which chapter.
CREATE OR REPLACE FUNCTION public.approve_story_bot_batch(p_batch_id uuid)
 RETURNS bigint
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'public'
AS $function$
declare b public.bot_batches%rowtype; w jsonb; v_story bigint;
begin
  select * into b from public.bot_batches where batch_id = p_batch_id for update;
  if not found or b.status is distinct from 'reviewed' or b.working_state->>'stage' is distinct from 'awaiting_approval' then
    raise exception 'batch is not waiting for approval';
  end if;
  w := b.working_state;
  if w->>'story_id' is null then
    v_story := public.save_story_with_versions(w->>'title', w->>'genre', w->>'description', true,
      (w->>'user_id')::uuid, w->'story_plan', w->'versions');
    insert into public.novels(bot_id,title,status,story_id,user_id,genre,planned_chapters,last_batch_id,last_written_at,status_detail)
    values (b.bot_id, w->>'title', 'approved', v_story, (w->>'user_id')::uuid, w->>'genre',
      (w->>'planned_chapters')::int, b.batch_id, now(), 'Approved by owner')
    returning novel_id into b.novel_id;
  else
    v_story := public.append_story_bot_batch(
      p_story_id => (w->>'story_id')::bigint, p_title => w->>'title', p_genre => w->>'genre',
      p_description => w->>'description', p_user_id => (w->>'user_id')::uuid, p_bot_id => b.bot_id,
      p_expected_body => w->>'expected_body', p_story_plan => w->'story_plan', p_versions => w->'versions');
    update public.novels set last_batch_id = b.batch_id, last_written_at = now(), updated_at = now(),
      status = 'approved', status_detail = 'Approved by owner', abandoned = coalesce((w->>'finished')::boolean,false)
      where story_id = v_story and bot_id = b.bot_id returning novel_id into b.novel_id;
  end if;
  update public.bot_batches set status = 'approved', review_state = 'owner_approved', novel_id = b.novel_id,
    chapters_approved = chapters_written,
    working_state = jsonb_strip_nulls(jsonb_build_object('chapter_writers', w->'chapter_writers')), finished_at = now()
    where batch_id = p_batch_id;
  return v_story;
end $function$;
revoke all on function public.approve_story_bot_batch(uuid) from public, anon, authenticated, service_role;
grant execute on function public.approve_story_bot_batch(uuid) to service_role;

-- 7. Keep a spare copy of everything written so far, then set aside the romance batch that stopped on 23 December
--    after 1 of 3 chapters. Its story was changed afterwards, so its chapters can no longer be added.
do $do$
declare b record;
begin
  for b in select batch_id, bot_id, working_state from public.bot_batches where working_state is not null and working_state <> '{}'::jsonb loop
    perform public.sv_capture_bot_writing(b.batch_id::text, b.bot_id::text, b.working_state);
  end loop;
end
$do$;
update public.bot_batches b
   set status = 'skipped', review_state = 'blocked', locked_until = null, finished_at = now(),
       blocked_reason = 'Set aside. The story was changed after this batch started, so its chapters no longer follow on from it.'
  from public.stories s
 where b.batch_id = 'f39617d3-e2af-4aad-b639-f04224d58e02' and b.status in ('running', 'blocked')
   and s.id = (b.working_state->>'story_id')::bigint and s.body is distinct from b.working_state->>'existing_body';

notify pgrst, 'reload schema';
commit;

-- What you should see: true, true, true, true, 0.
select has_table_privilege('service_role', 'public.bot_writing_store', 'insert') as spare_copy_on,
       exists (select 1 from pg_trigger where tgname = 'trg_guard_novel_genre') as genre_lock_on,
       exists (select 1 from pg_trigger where tgname = 'trg_guard_batch_publish') as empty_batch_guard_on,
       to_regclass('public.bot_checks') is not null as check_records_on,
       (select count(*) from public.bot_batches where status = 'running') as batches_left_running;
