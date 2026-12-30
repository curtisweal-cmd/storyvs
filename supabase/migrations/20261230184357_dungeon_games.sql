-- D&D Mode (Talebound): the games people play with the Dungeon Master, and every scene in them. Safe to run twice.
-- It changes no existing table. People can see and remove their own games. Only the server (dungeon-master) starts or
-- changes one, so nobody can write themselves a win. Deleting an account deletes its games.
create table if not exists public.dungeon_games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 80),
  state jsonb not null check (jsonb_typeof(state) = 'object' and octet_length(state::text) <= 60000),
  scene jsonb not null default '{"text":"","choices":[]}'::jsonb check (
    jsonb_typeof(scene) = 'object' and jsonb_typeof(scene->'text') is not distinct from 'string'
    and jsonb_typeof(scene->'choices') is not distinct from 'array' and octet_length(scene::text) <= 24000),
  -- The number of the last saved scene. 0 means the opening is still being written.
  turn integer not null default 0 check (turn >= 0),
  -- Set while the Dungeon Master writes. Nothing else may change the game until then.
  busy_until timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create table if not exists public.dungeon_turns (
  game_id uuid not null references public.dungeon_games (id) on delete cascade,
  n integer not null check (n > 0),
  did text check (char_length(did) <= 320),
  text text not null check (char_length(text) between 1 and 4000),
  created_at timestamptz not null default now(),
  primary key (game_id, n)
);
create index if not exists dungeon_games_user_updated on public.dungeon_games (user_id, updated_at desc);

alter table public.dungeon_games enable row level security;
alter table public.dungeon_turns enable row level security;
revoke all on public.dungeon_games, public.dungeon_turns from public, anon, authenticated;
grant select, delete on public.dungeon_games to authenticated;
grant select on public.dungeon_turns to authenticated;
grant select, insert, update, delete on public.dungeon_games, public.dungeon_turns to service_role;

-- A game whose opening is not written yet has nothing to show, so it is not listed.
drop policy if exists "people read their own games" on public.dungeon_games;
create policy "people read their own games" on public.dungeon_games
  for select to authenticated using (user_id = (select auth.uid()) and turn > 0);
drop policy if exists "people remove their own games" on public.dungeon_games;
create policy "people remove their own games" on public.dungeon_games
  for delete to authenticated using (user_id = (select auth.uid()));
drop policy if exists "people read the scenes of their own games" on public.dungeon_turns;
create policy "people read the scenes of their own games" on public.dungeon_turns
  for select to authenticated using (exists (
    select 1 from public.dungeon_games g where g.id = game_id and g.user_id = (select auth.uid())));

-- No more than 20 games each, so one account cannot fill the database.
create or replace function public.dungeon_games_limit() returns trigger
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  if (select count(*) from public.dungeon_games g where g.user_id = new.user_id) >= 20 then
    raise exception 'Your shelf is full (20 games).';
  end if;
  return new;
end $$;
drop trigger if exists dungeon_games_limit on public.dungeon_games;
create trigger dungeon_games_limit before insert on public.dungeon_games
  for each row execute function public.dungeon_games_limit();

-- The four steps of a turn. Each is one save, and only the server may call them.
-- A turn is held for three minutes at most: longer than the server can work on one, so a hold that is over belongs to nobody.

-- Makes a game that is held for its opening. No row back means this person's other new game is still being opened.
create or replace function public.dungeon_open(p_user uuid, p_title text, p_state jsonb) returns setof public.dungeon_games
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));
  -- Openings that died half way.
  delete from public.dungeon_games g where g.user_id = p_user and g.turn = 0 and (g.busy_until is null or g.busy_until < clock_timestamp());
  if exists (select 1 from public.dungeon_games g where g.user_id = p_user and g.turn = 0) then return; end if;
  return query insert into public.dungeon_games (user_id, title, state, busy_until)
    values (p_user, p_title, p_state, clock_timestamp() + interval '3 minutes') returning *;
end $$;

-- Holds the game for one turn and gives it as it is now. No row back means the turn moved on or is already being played.
create or replace function public.dungeon_claim(p_game uuid, p_user uuid, p_turn integer) returns setof public.dungeon_games
language sql security definer set search_path = '' as $$
  update public.dungeon_games g set busy_until = clock_timestamp() + interval '3 minutes'
   where g.id = p_game and g.user_id = p_user and g.turn = p_turn and g.turn > 0
     and (g.busy_until is null or g.busy_until < clock_timestamp())
  returning g.*;
$$;

-- Saves the new scene in the game and in its history, and lets go. No row back means nothing was saved.
-- p_past is the opening adventure the player brings along: [{did, text}], only for a new game.
create or replace function public.dungeon_save(p_game uuid, p_user uuid, p_turn integer, p_state jsonb, p_scene jsonb,
  p_did text default null, p_past jsonb default '[]'::jsonb) returns setof public.dungeon_games
language plpgsql security definer set search_path = '' as $$
declare v public.dungeon_games; v_past integer := case when p_turn = 0 then jsonb_array_length(coalesce(p_past, '[]'::jsonb)) else 0 end;
begin
  update public.dungeon_games g set state = p_state, scene = p_scene, turn = p_turn + v_past + 1, busy_until = null, updated_at = clock_timestamp()
   where g.id = p_game and g.user_id = p_user and g.turn = p_turn and g.busy_until is not null returning g.* into v;
  if not found then return; end if;
  if v_past > 0 then
    insert into public.dungeon_turns (game_id, n, did, text)
      select v.id, x.n, x.one->>'did', x.one->>'text' from jsonb_array_elements(p_past) with ordinality x(one, n);
  end if;
  insert into public.dungeon_turns (game_id, n, did, text) values (v.id, v.turn, p_did, p_scene->>'text');
  return next v;
end $$;

-- Lets go of a turn that was not played. With a state it saves that first: growing changes the hero, not the scene.
-- A new game that never got its opening is removed.
create or replace function public.dungeon_release(p_game uuid, p_user uuid, p_turn integer, p_state jsonb default null) returns setof public.dungeon_games
language plpgsql security definer set search_path = '' as $$
begin
  if p_turn = 0 then
    delete from public.dungeon_games g where g.id = p_game and g.user_id = p_user and g.turn = 0;
    return;
  end if;
  return query update public.dungeon_games g set busy_until = null, state = coalesce(p_state, g.state),
      updated_at = case when p_state is null then g.updated_at else clock_timestamp() end
    where g.id = p_game and g.user_id = p_user and g.turn = p_turn and g.busy_until is not null returning g.*;
end $$;

revoke all on function public.dungeon_games_limit(), public.dungeon_open(uuid, text, jsonb), public.dungeon_claim(uuid, uuid, integer),
  public.dungeon_save(uuid, uuid, integer, jsonb, jsonb, text, jsonb), public.dungeon_release(uuid, uuid, integer, jsonb)
  from public, anon, authenticated;
grant execute on function public.dungeon_open(uuid, text, jsonb), public.dungeon_claim(uuid, uuid, integer),
  public.dungeon_save(uuid, uuid, integer, jsonb, jsonb, text, jsonb), public.dungeon_release(uuid, uuid, integer, jsonb)
  to service_role;
