-- The world layer: where the Ninefold Expanse lives so the bots can read it.
--
-- Status: PROPOSAL. Do not apply without Curtis's explicit approval for this exact job.
-- Owner: Curtis Weal
-- Created: 30 December 2026
--
-- WHY THIS EXISTS
--   The bots write generic prose because there is nothing for them to read.
--   No worlds, no lore, no names, and no link from a story to a world.
--   This creates those four things and nothing else.
--
-- WHAT IT TOUCHES
--   Creates: public.worlds, public.world_lore, public.world_names
--   Alters:  public.stories (adds world_id), public.novels (adds world_id)
--   Both new columns are nullable and ON DELETE SET NULL, so no existing row
--   is changed and no existing story loses anything.
--
-- WHAT IT DOES NOT DO
--   It does not create or alter any bot function, any cron job, or any policy
--   for reading these tables. It creates the home, not the filling. The nine
--   elements are seeded separately by world/seed-ninefold-lore.sql, which
--   must run after this file.

begin;

-- ----------------------------------------------------------------
-- 1. The world
-- ----------------------------------------------------------------

create table if not exists public.worlds (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null,
  description text default '',
  created_at timestamptz default now()
);

comment on table public.worlds is
  'One row per setting a story can be written in. The Ninefold Expanse is one row.';

-- ----------------------------------------------------------------
-- 2. Lore, one row per fact
-- ----------------------------------------------------------------

create table if not exists public.world_lore (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete cascade,
  category text not null check (category in
    ('character','location','item','event','faction','language','magic','religion')),
  name text not null,
  body text default '',
  tags text[] default '{}',
  created_at timestamptz default now()
);

create index if not exists world_lore_world_cat on public.world_lore(world_id, category);

comment on table public.world_lore is
  'Facts a bot may use and must not contradict. One row per fact. Keep each row short enough to inject into a prompt.';

-- ----------------------------------------------------------------
-- 3. Names the bots may draw on
-- ----------------------------------------------------------------

create table if not exists public.world_names (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete cascade,
  kind text not null check (kind in
    ('person_first','person_last','place','faction','item')),
  value text not null,
  created_at timestamptz default now()
);

create index if not exists world_names_world_kind on public.world_names(world_id, kind);

comment on table public.world_names is
  'Name pool. A bot picks from here instead of inventing a name that clashes with canon.';

-- ----------------------------------------------------------------
-- 4. Link a story and a novel to a world
-- ----------------------------------------------------------------

alter table public.stories
  add column if not exists world_id bigint references public.worlds(id) on delete set null;

alter table public.novels
  add column if not exists world_id bigint references public.worlds(id) on delete set null;

comment on column public.stories.world_id is
  'Which world this story is written in. Null means no world, which is the current state of every row.';

-- ----------------------------------------------------------------
-- 5. Who can read and write what
-- ----------------------------------------------------------------

alter table public.worlds     enable row level security;
alter table public.world_lore  enable row level security;
alter table public.world_names enable row level security;

-- The owner sees and edits their own world.
drop policy if exists worlds_owner on public.worlds;
create policy worlds_owner on public.worlds
  for all to authenticated
  using (owner_id = auth.uid())
  with check (owner_id = auth.uid());

drop policy if exists lore_owner on public.world_lore;
create policy lore_owner on public.world_lore
  for all to authenticated
  using (exists (select 1 from public.worlds w
                 where w.id = world_lore.world_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.worlds w
                 where w.id = world_lore.world_id and w.owner_id = auth.uid()));

drop policy if exists names_owner on public.world_names;
create policy names_owner on public.world_names
  for all to authenticated
  using (exists (select 1 from public.worlds w
                 where w.id = world_names.world_id and w.owner_id = auth.uid()))
  with check (exists (select 1 from public.worlds w
                 where w.id = world_names.world_id and w.owner_id = auth.uid()));

-- The bots read through service_role, which bypasses RLS. No extra policy needed.

commit;

-- ----------------------------------------------------------------
-- Check it landed
-- ----------------------------------------------------------------
-- select table_name from information_schema.tables
--   where table_schema = 'public'
--     and table_name in ('worlds','world_lore','world_names');
--
-- select table_name, column_name from information_schema.columns
--   where table_schema = 'public'
--     and column_name = 'world_id';
--
-- Expected: three tables, and world_id on both stories and novels.

-- ----------------------------------------------------------------
-- NEXT
-- ----------------------------------------------------------------
-- Run world/seed-ninefold-lore.sql to put the nine elements, the laws
-- and the name pool into these tables. Nothing fires until that runs.
