-- StoryVerse bot system: spend ledger, batch records, and chapter metadata.
-- Additive only. Nothing existing is altered in a destructive way.

-- --------------------------------------------------------------- spend ledger
-- The existing credit RPCs count CALLS, not dollars. This table is what makes a
-- $30 monthly ceiling enforceable. One row per provider call.
create table if not exists public.ai_spend (
  id            bigint generated always as identity primary key,
  provider      text not null,
  model         text not null,
  function_name text not null,
  input_tokens  integer not null default 0 check (input_tokens >= 0),
  output_tokens integer not null default 0 check (output_tokens >= 0),
  cents         numeric(12,4) not null default 0 check (cents >= 0),
  month_bucket  date not null default (date_trunc('month', now())::date),
  created_at    timestamptz not null default now()
);

create index if not exists ai_spend_month_idx on public.ai_spend (month_bucket);

alter table public.ai_spend enable row level security;
revoke all on public.ai_spend from anon, public, authenticated;
grant all on public.ai_spend to service_role;

-- Month spend, rounded to cents, for the budget guard and any admin display.
create or replace function public.sv_month_ai_spend_cents()
returns numeric
language sql
security definer
set search_path = public
as $$
  select coalesce(sum(cents), 0)
  from public.ai_spend
  where month_bucket = date_trunc('month', now())::date;
$$;

revoke all on function public.sv_month_ai_spend_cents() from public, anon, authenticated;
grant execute on function public.sv_month_ai_spend_cents() to service_role;

-- ------------------------------------------------------- bot batches + novels
-- These two objects exist in the hosted project but were committed nowhere.
-- Defining them here means the schema is reproducible from the repository.

create table if not exists public.novels (
  novel_id    uuid primary key default gen_random_uuid(),
  story_id    bigint not null references public.stories(id) on delete cascade,
  user_id     uuid not null references auth.users(id) on delete cascade,
  title       text not null default 'Untitled',
  genre       text not null default 'Other',
  status      text not null default 'draft'
                check (status in ('draft','reviewing','approved','published','paused')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists novels_story_idx on public.novels (story_id);
create index if not exists novels_owner_recent_idx on public.novels (user_id, updated_at desc);

alter table public.novels enable row level security;

drop policy if exists "Owners read their novels" on public.novels;
create policy "Owners read their novels"
  on public.novels for select to authenticated
  using ((select auth.uid()) = user_id or (select public.is_admin()));

revoke insert, update, delete on public.novels from anon, authenticated;
grant select on public.novels to authenticated;
grant all on public.novels to service_role;

create table if not exists public.bot_batches (
  batch_id      uuid primary key default gen_random_uuid(),
  novel_id      uuid references public.novels(novel_id) on delete cascade,
  bot_id        text not null check (bot_id in ('dark-fantasy','romance')),
  scheduled_for timestamptz not null default now(),
  status        text not null default 'pending'
                  check (status in ('pending','running','written','reviewed','approved','failed','skipped')),
  chapters_planned integer not null default 3,
  chapters_written integer not null default 0,
  provider      text,
  cost_cents    numeric(12,4) not null default 0,
  error         text,
  created_at    timestamptz not null default now(),
  finished_at   timestamptz
);

create index if not exists bot_batches_recent_idx on public.bot_batches (scheduled_for desc);
create index if not exists bot_batches_bot_idx on public.bot_batches (bot_id, scheduled_for desc);

alter table public.bot_batches enable row level security;
revoke all on public.bot_batches from anon, public, authenticated;
grant all on public.bot_batches to service_role;

-- ------------------------------------------------- chapter bot metadata
-- story_chapters already exists (Writing Studio). These columns let a chapter
-- record which bot wrote it and what the reviewer said, without a second table.
alter table public.story_chapters
  add column if not exists bot_id text,
  add column if not exists review jsonb not null default '{}'::jsonb,
  add column if not exists approved boolean not null default false;

comment on column public.story_chapters.bot_id is
  'Which automated bot wrote this chapter, if any: dark-fantasy or romance.';
comment on column public.story_chapters.review is
  'Structured reviewer findings for this chapter, empty when not yet reviewed.';

-- Bot-set chapters are complete on write; human chapters stay draft-driven.
-- No change to the existing status check constraint is needed.
