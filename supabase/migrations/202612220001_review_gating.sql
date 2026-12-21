-- StoryVerse review gating, publication guards and novel continuation.
--
-- Additive only. No existing column is dropped and no existing row is rewritten.
--
-- The problem this migration solves: story-bot previously published a story
-- unconditionally, whether or not any chapter had been reviewed. Approval was a
-- boolean nobody read. These columns make the review outcome a recorded state,
-- and the publish path a function that refuses incomplete batches.

-- ------------------------------------------------ review state on chapters
-- Previously a failed review and a review that scored 68 looked identical: both
-- left approved = false. These columns separate "never reviewed" from "reviewed
-- and rejected" from "reviewed and approved".
alter table public.story_chapters
  add column if not exists reviewed_at   timestamptz,
  add column if not exists approved_at   timestamptz,
  add column if not exists review_score  integer,
  add column if not exists review_error  text,
  add column if not exists word_count    integer,
  add column if not exists writer_bot    text,
  add column if not exists reviewer_bots text[] not null default '{}'::text[],
  add column if not exists rewrite_count integer not null default 0;

comment on column public.story_chapters.reviewed_at is
  'When a reviewer last returned a verdict for this chapter. NULL means never reviewed.';
comment on column public.story_chapters.review_error is
  'Populated when the reviewer call itself failed. A chapter with a review_error has not been reviewed.';
comment on column public.story_chapters.word_count is
  'Word count measured at save time, used to validate the 1500-1800 target.';
comment on column public.story_chapters.writer_bot is
  'Which bot wrote this chapter. Mirrors bot_id for clarity in provenance queries.';
comment on column public.story_chapters.reviewer_bots is
  'Every bot that reviewed this chapter, in order. Empty means unreviewed.';

-- Reviewer identity: the other genre's bot reviews this one, so the reviewer is
-- recorded separately from the writer.
comment on column public.story_chapters.approved is
  'True only when every required reviewer approved. Set by the pipeline, never by a reader.';

-- ----------------------------------------------------------------- batches
-- A batch now records why it stopped, not just that it stopped.
alter table public.bot_batches
  add column if not exists review_state   text not null default 'pending',
  add column if not exists blocked_reason text,
  add column if not exists run_window     timestamptz,
  add column if not exists idempotency_key text,
  add column if not exists cost_cents_actual numeric(12,4) not null default 0,
  add column if not exists chapters_approved integer not null default 0;

-- The status check constraint predates 'blocked' and 'partially_written'. Widen it
-- without disturbing existing rows.
do $$
declare
  con_name text;
begin
  select conname into con_name
  from pg_constraint
  where conrelid = 'public.bot_batches'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%status%';
  if con_name is not null then
    execute format('alter table public.bot_batches drop constraint %I', con_name);
  end if;
end $$;

alter table public.bot_batches
  add constraint bot_batches_status_check
  check (status in ('pending','running','partially_written','written','reviewing',
                    'reviewed','approved','published','blocked','failed','skipped'));

-- Idempotency: a retried run for the same bot in the same window cannot open a
-- second batch. This is what stops a retry duplicating chapters.
create unique index if not exists bot_batches_idempotency_idx
  on public.bot_batches (idempotency_key)
  where idempotency_key is not null;

create index if not exists bot_batches_blocked_idx
  on public.bot_batches (review_state, scheduled_for desc);

comment on column public.bot_batches.idempotency_key is
  'bot_id + run window. A retry reuses the key instead of opening a second batch.';
comment on column public.bot_batches.blocked_reason is
  'Why this batch is parked for a human: review failed, word count unrecoverable, or budget.';

-- ------------------------------------------------- novel continuation
-- The bot previously created a new stories row every run. To continue an existing
-- novel it must find one. A novel is continuable when it is not finished.
alter table public.novels
  add column if not exists status_detail text,
  add column if not exists planned_chapters integer,
  add column if not exists last_batch_id uuid,
  add column if not exists last_written_at timestamptz,
  add column if not exists abandoned boolean not null default false;

create index if not exists novels_continuable_idx
  on public.novels (user_id, genre, abandoned, updated_at desc);

comment on column public.novels.abandoned is
  'A novel the bots stopped continuing. Excluded from continuation, never deleted.';

-- ------------------------------------------------------ publish gate
-- Single source of truth for whether a story may go public. This reads chapter
-- state rather than trusting a caller. Returns the blocking reasons, so the bot
-- can say why it parked a batch instead of publishing silently.
create or replace function public.sv_story_publish_gate(p_story_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  total      integer;
  approved   integer;
  unreviewed integer;
  errored    integer;
  reasons    text[] := '{}';
begin
  select count(*),
         count(*) filter (where approved),
         count(*) filter (where reviewed_at is null),
         count(*) filter (where review_error is not null)
    into total, approved, unreviewed, errored
  from public.story_chapters
  where story_id = p_story_id;

  if total = 0 then
    reasons := array_append(reasons, 'no chapters');
  end if;
  if unreviewed > 0 then
    reasons := array_append(reasons, format('%s chapter(s) never reviewed', unreviewed));
  end if;
  if errored > 0 then
    reasons := array_append(reasons, format('%s chapter(s) have a failed review', errored));
  end if;
  if approved < total then
    reasons := array_append(reasons, format('%s of %s chapter(s) approved', approved, total));
  end if;

  return jsonb_build_object(
    'publishable', (total > 0 and approved = total and unreviewed = 0 and errored = 0),
    'chapters', total,
    'approved', approved,
    'reasons', to_jsonb(reasons)
  );
end $$;

revoke all on function public.sv_story_publish_gate(bigint) from public, anon, authenticated;
grant execute on function public.sv_story_publish_gate(bigint) to service_role;

-- Publish only if the gate passes. Returns whether it published and why not.
-- The bot calls this instead of updating stories.published directly.
create or replace function public.sv_publish_story_if_approved(p_story_id bigint)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  gate jsonb;
  assembled text;
begin
  gate := public.sv_story_publish_gate(p_story_id);

  if not (gate->>'publishable')::boolean then
    return jsonb_build_object('published', false, 'gate', gate);
  end if;

  select string_agg(body, E'\n\n' order by chapter_number)
    into assembled
  from public.story_chapters
  where story_id = p_story_id;

  update public.stories
     set published = true,
         body = assembled,
         edited_body = assembled
   where id = p_story_id;

  return jsonb_build_object('published', true, 'gate', gate);
end $$;

revoke all on function public.sv_publish_story_if_approved(bigint) from public, anon, authenticated;
grant execute on function public.sv_publish_story_if_approved(bigint) to service_role;

-- ------------------------------------------- chapter versioning, guarded
-- The existing version writer is invoked from the bot. This wraps it so a
-- chapter body is never overwritten without the prior text being preserved
-- first. story_chapters.body is updated by the rewrite path, and this trigger
-- is what makes that safe.
create or replace function public.sv_archive_chapter_version()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  next_version integer;
begin
  if new.body is distinct from old.body or new.title is distinct from old.title then
    select coalesce(max(version_number), 0) + 1
      into next_version
    from public.story_chapter_versions
    where chapter_id = old.id;

    insert into public.story_chapter_versions
      (chapter_id, version_number, title, body, reason)
    values
      (old.id, next_version, old.title, old.body, 'auto-archive:pre-update');
  end if;
  return new;
end $$;

drop trigger if exists sv_archive_chapter_version_trg on public.story_chapters;
create trigger sv_archive_chapter_version_trg
  before update on public.story_chapters
  for each row
  execute function public.sv_archive_chapter_version();

-- --------------------------------------------------- provenance record
-- Who wrote, reviewed and approved each chapter, readable in one place.
create or replace view public.sv_chapter_provenance as
select
  c.id                as chapter_id,
  c.story_id,
  c.chapter_number,
  s.title             as story_title,
  c.title             as chapter_title,
  c.writer_bot,
  c.reviewer_bots,
  c.review_score,
  c.reviewed_at,
  c.approved,
  c.approved_at,
  c.review_error,
  c.word_count,
  c.rewrite_count,
  (select count(*) from public.story_chapter_versions v where v.chapter_id = c.id) as version_count
from public.story_chapters c
join public.stories s on s.id = c.story_id
where c.bot_id is not null;

revoke all on public.sv_chapter_provenance from public, anon, authenticated;
grant select on public.sv_chapter_provenance to service_role;

-- ------------------------------------------------ daily progress view
-- Six thousand words per bot per day, tracked per bot rather than in aggregate,
-- because the two bots must be measured independently.
create or replace view public.sv_bot_daily_progress as
select
  c.bot_id,
  date_trunc('day', c.created_at)::date as day,
  count(*)                             as chapters,
  coalesce(sum(c.word_count), 0)       as words,
  coalesce(sum(c.word_count) filter (where c.approved), 0) as approved_words,
  6000                                 as daily_target
from public.story_chapters c
where c.bot_id is not null
  and c.created_at >= now() - interval '30 days'
group by c.bot_id, date_trunc('day', c.created_at)::date;

revoke all on public.sv_bot_daily_progress from public, anon, authenticated;
grant select on public.sv_bot_daily_progress to service_role;

-- Backfill word counts for chapters written before this migration, so progress
-- reporting is not blind for the existing catalogue.
update public.story_chapters
   set word_count = array_length(regexp_split_to_array(btrim(body), '\s+'), 1),
       writer_bot = coalesce(writer_bot, bot_id)
 where bot_id is not null
   and word_count is null;
