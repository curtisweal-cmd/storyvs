-- Worlds, their lore and their names. The bots read the owner's entries for the world a book is set in
-- (supabase/functions/_shared/lore.ts), so a new entry needs no new code. Every writer has their own worlds.
create table if not exists public.worlds (
  id bigint generated always as identity primary key,
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 120),
  description text not null default '' check (length(description) <= 4000),
  created_at timestamptz not null default now(),
  unique (owner_id, name)
);

create table if not exists public.world_lore (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete cascade,
  category text not null check (category in ('character','location','item','event','faction','language','magic','religion')),
  name text not null check (length(btrim(name)) between 1 and 120),
  body text not null default '' check (length(body) <= 2000),
  tags text[] not null default '{}',
  -- The bots read an entry only once its owner approves it.
  approved boolean not null default false,
  created_at timestamptz not null default now(),
  unique (world_id, category, name)
);

create table if not exists public.world_names (
  id bigint generated always as identity primary key,
  world_id bigint not null references public.worlds(id) on delete cascade,
  kind text not null check (kind in ('person_first','person_last','place','faction','item')),
  value text not null check (length(btrim(value)) between 1 and 60),
  created_at timestamptz not null default now(),
  unique (world_id, kind, value)
);

alter table public.worlds enable row level security;
alter table public.world_lore enable row level security;
alter table public.world_names enable row level security;

revoke all on public.worlds, public.world_lore, public.world_names from public, anon, authenticated;
grant select, insert, update, delete on public.worlds, public.world_lore, public.world_names to authenticated, service_role;

drop policy if exists "own worlds" on public.worlds;
create policy "own worlds" on public.worlds for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
drop policy if exists "lore of own worlds" on public.world_lore;
create policy "lore of own worlds" on public.world_lore for all to authenticated
  using (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = (select auth.uid())));
drop policy if exists "names of own worlds" on public.world_names;
create policy "names of own worlds" on public.world_names for all to authenticated
  using (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = (select auth.uid())))
  with check (exists (select 1 from public.worlds w where w.id = world_id and w.owner_id = (select auth.uid())));

-- The app owner's Ninefold Expanse, from world/ninefold-expanse.json. The guild names are left out until a Northern
-- Tutchone speaker has checked them, and the class names until the owner says whether there are nine classes or twelve.
insert into public.worlds (owner_id, name, description)
select a.user_id, 'The Ninefold Expanse', 'One being existed, whole and alone. It broke itself into nine so the world could be many.'
from public.admins a on conflict (owner_id, name) do nothing;

-- They wait in the app's Lore Codex: the owner reads and edits each one there, then taps "Add to lore".
insert into public.world_lore (world_id, category, name, body, tags, approved)
select w.id, 'location', l.name, l.body, array[l.element], false
from public.worlds w join public.admins a on a.user_id = w.owner_id
cross join (values
  ('The Ashline', 'Fire', 'The Ashborn live on the cooled side and mine the warm. Their law: what burns ends. Nothing that burned is gone, it is only changed.'),
  ('The Deepshelf', 'Water', 'The Deeplurk build on tide-time, not land. Their law: everything that goes out comes back.'),
  ('The Ironholds', 'Earth', 'Every door has an oath carved on it. Their law: what is sworn holds. An unkept promise is a form of theft.'),
  ('The Highreach', 'Wind', 'You arrive by weather or not at all. Their law: it arrives whether or not you are ready.'),
  ('The Glassfield', 'Light', 'Nothing can hide here and no one lies. Their law: what is seen cannot be unseen, and the one who looks pays for the truth.'),
  ('The Doorlands', 'Dark', 'The Doorsworn guard the crossings. Their law: a boundary is a mercy. Some doors stay shut for the sake of what is behind them.'),
  ('The Redcourt', 'Blood', 'Every title was won here. Their law: everything has a price, and the price is always paid.'),
  ('The Oldwalk', 'Bone', 'The road was laid before any of the nine could write. Their law: what is built outlasts what built it.'),
  ('The Longroad', 'Spirit', 'The route between all the other lands. Their law: what is carried forward survives.')
) as l(name, element, body)
where w.name = 'The Ninefold Expanse'
on conflict (world_id, category, name) do nothing;
