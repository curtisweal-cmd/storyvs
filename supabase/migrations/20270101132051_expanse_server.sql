-- The shared world's server side. Safe to run twice. It changes no existing table.
-- A logged-in player's hero lives here. The server decides what a hit does, who a kill belongs to, what is found and what is learnt.
-- Nobody can write these tables from the app: only the functions below do. The numbers match assets/expanse-world.js and
-- assets/expanse.js; scripts/check-expanse.mjs fails when they differ.
create table if not exists public.expanse_heroes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  hero smallint not null check (hero between 0 and 10),
  stats smallint[] not null,
  level smallint not null default 1 check (level between 1 and 9),
  learn integer not null default 0 check (learn >= 0),
  wep smallint not null default 0 check (wep between 0 and 8),
  coat smallint not null default 0 check (coat between 0 and 8),
  rock integer not null default 0 check (rock between 0 and 99),
  job integer not null default 0 check (job >= 0),
  n smallint not null default 0 check (n >= 0),
  got smallint[] not null default '{}',
  swung_at timestamptz not null default '-infinity',
  did_at timestamptz not null default '-infinity',
  updated_at timestamptz not null default now()
);
create table if not exists public.expanse_foes (
  room smallint not null check (room between 1 and 50),
  foe smallint not null check (foe between 0 and 23),
  life numeric not null,
  down_until timestamptz,
  hit_at timestamptz not null default now(),
  hitters uuid[] not null default '{}',
  primary key (room, foe)
);
alter table public.expanse_heroes enable row level security;
alter table public.expanse_foes enable row level security;
revoke all on public.expanse_heroes, public.expanse_foes from public, anon, authenticated;
grant select on public.expanse_heroes to authenticated;
do $$ begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'expanse_heroes' and policyname = 'people read their own hero') then
    create policy "people read their own hero" on public.expanse_heroes for select to authenticated using (user_id = (select auth.uid()));
  end if;
end $$;

-- kind by the foe's number, then life, worth, best gear
create or replace function public.expanse_kind(p_foe integer, out kind text, out life numeric, out worth integer, out gear integer)
language sql immutable set search_path to '' as $f$
  select k.* from (values ('rat', 7, 1, 2, 0, 6), ('hound', 20, 2, 4, 7, 12), ('red', 34, 3, 6, 13, 17), ('clinker', 66, 5, 8, 18, 22), ('wyrm', 480, 20, 9, 23, 23))
    as v(kind, life, worth, gear, lo, hi), lateral (select v.kind, v.life::numeric, v.worth, v.gear) k where p_foe between v.lo and v.hi $f$;
create or replace function public.expanse_job(p_job integer, out what text, out kind text, out n integer, out learn integer)
language sql immutable set search_path to '' as $f$
  select case when p_job < 9 then (array['talk','fell','pick','forge','fell','go','fell','fell','fell'])[p_job + 1] else 'fell' end, j.kind,
    case when p_job < 9 then (array[1,5,5,1,6,1,6,5,1])[p_job + 1] when j.kind = 'wyrm' then 1 when j.kind = 'clinker' then 5 else 7 end,
    case when p_job < 9 then 5 else 4 end
  from (select case when p_job < 9 then (array[null,'rat',null,null,'hound',null,'red','clinker','wyrm'])[p_job + 1]
    else (array['hound','red','clinker','hound','wyrm','red','clinker','hound','wyrm'])[(p_job - 9) % 9 + 1] end as kind) j $f$;
create or replace function public.expanse_say(h public.expanse_heroes) returns jsonb language sql immutable set search_path to '' as $f$
  select jsonb_build_object('hero', h.hero, 'stats', h.stats, 'level', h.level, 'learn', h.learn, 'wep', h.wep, 'coat', h.coat, 'rock', h.rock, 'job', h.job, 'n', h.n, 'got', h.got) $f$;
-- One step on the job a hero has.
create or replace function public.expanse_step(h public.expanse_heroes) returns public.expanse_heroes language plpgsql set search_path to '' as $f$
declare j record; begin
  select * into j from public.expanse_job(h.job);
  h.n := h.n + 1;
  if h.n >= j.n then h.job := h.job + 1; h.n := 0; h.got := '{}'; if h.level < 9 then h.learn := h.learn + j.learn; end if; end if;
  return h; end $f$;
create or replace function public.expanse_keep(h public.expanse_heroes) returns void language sql set search_path to '' as $f$
  update public.expanse_heroes set hero = h.hero, stats = h.stats, level = h.level, learn = h.learn, wep = h.wep, coat = h.coat, rock = least(h.rock, 99),
    job = h.job, n = h.n, got = h.got, swung_at = h.swung_at, did_at = h.did_at, updated_at = now() where user_id = h.user_id $f$;

-- Everything a hero does except hitting.
create or replace function public.expanse_do(p_what text, p_arg integer default 0) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare me uuid := (select auth.uid()); h public.expanse_heroes; j record; ask integer; kits smallint[][] := array[
  [3,1,1,2,1,2,1,1,1],[1,3,1,2,2,1,1,1,1],[1,2,2,1,1,1,1,3,1],[3,1,1,1,1,2,1,1,2],[1,1,2,2,3,1,1,1,1],[1,1,1,2,1,1,3,2,1],
  [2,1,1,2,1,3,1,1,1],[2,3,1,1,1,1,1,1,2],[2,1,1,3,1,2,1,1,1],[1,2,3,1,1,1,1,2,1],[1,1,1,1,2,1,2,1,3]]::smallint[][];
begin
  if me is null then raise exception 'Log in first.' using errcode = '42501'; end if;
  if p_what = 'start' then
    if p_arg is null or p_arg not between 0 and 10 then raise exception 'No such hero.' using errcode = '22023'; end if;
    insert into public.expanse_heroes as x (user_id, hero, stats) values (me, p_arg, array(select kits[p_arg + 1][i] from generate_series(1, 9) i))
      on conflict (user_id) do update set hero = excluded.hero, stats = excluded.stats, level = 1, learn = 0, wep = 0, coat = 0, rock = 0, job = 0, n = 0, got = '{}', updated_at = now()
      returning * into h;
    return public.expanse_say(h);
  end if;
  select * into h from public.expanse_heroes where user_id = me for update;
  if not found then return null; end if;
  if p_what = 'load' then return public.expanse_say(h); end if;
  select * into j from public.expanse_job(h.job);
  if p_what in ('talk', 'go') and j.what = p_what then
    if h.did_at > now() - interval '3 seconds' then return public.expanse_say(h); end if;
    h.did_at := now(); h := public.expanse_step(h);
  elsif p_what = 'pick' and j.what = 'pick' and p_arg between 0 and 8 and not (p_arg = any (h.got)) then
    if h.did_at > now() - interval '120 milliseconds' then return public.expanse_say(h); end if;
    h.did_at := now(); h.got := h.got || p_arg::smallint; h.rock := least(99, h.rock + 1); h := public.expanse_step(h);
  elsif p_what = 'forge' then
    if j.what = 'forge' then h.wep := least(8, h.wep + 1); h.rock := greatest(0, h.rock - 3); h := public.expanse_step(h);
    else ask := greatest(2, 4 - h.stats[5] + case when h.wep > 3 then 1 else 0 end);
      if h.wep < 8 and h.rock >= ask then h.rock := h.rock - ask; h.wep := h.wep + 1; end if; end if;
  elsif p_what = 'grow' and h.level < 9 and h.learn >= 7 + h.level * 8 then
    if exists (select 1 from unnest(h.stats) v where v < 3) then
      if p_arg is null or p_arg not between 0 and 8 or h.stats[p_arg + 1] >= 3 then return public.expanse_say(h); end if;
      h.stats[p_arg + 1] := h.stats[p_arg + 1] + 1;
    end if;
    h.learn := h.learn - (7 + h.level * 8); h.level := h.level + 1;
  elsif p_what = 'fall' then h.rock := 0;
  end if;
  perform public.expanse_keep(h); return public.expanse_say(h);
end $f$;

-- One swing. It can touch a few foes at once. The answer says what life each has left, and how the hero stands.
create or replace function public.expanse_hit(p_room integer, p_foes integer[]) returns jsonb language plpgsql security definer set search_path to '' as $f$
declare me uuid := (select auth.uid()); h public.expanse_heroes; w public.expanse_heroes; f public.expanse_foes; k record; j record; x integer; dmg numeric; out jsonb := '[]'; top integer; near integer; pals boolean;
begin
  if me is null then raise exception 'Log in first.' using errcode = '42501'; end if;
  if p_room is null or p_room not between 1 and 50 or p_foes is null or cardinality(p_foes) not between 1 and 6 then raise exception 'Not a swing.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(7199, p_room); -- One swing at a time in a land, so two players never wait on each other's heroes.
  select * into h from public.expanse_heroes where user_id = me for update;
  if not found then return null; end if;
  if clock_timestamp() < h.swung_at + make_interval(secs => 0.40 - h.stats[2] * 0.05) then return jsonb_build_object('hero', public.expanse_say(h), 'foes', out); end if;
  update public.expanse_heroes set swung_at = clock_timestamp() where user_id = me;
  for x in select distinct u from unnest(p_foes) u where u between 0 and 23 loop
    select * into k from public.expanse_kind(x);
    insert into public.expanse_foes (room, foe, life) values (p_room, x, k.life) on conflict do nothing;
    select * into f from public.expanse_foes where room = p_room and foe = x for update;
    if f.down_until > now() then out := out || jsonb_build_array(jsonb_build_array(x, 0, round(extract(epoch from f.down_until - now()) * 1000))); continue; end if;
    if f.down_until is not null or f.hit_at < now() - interval '40 seconds' then f.life := k.life; f.hitters := '{}'; f.down_until := null; end if;
    near := cardinality(array_remove(f.hitters, me));
    pals := h.hero < 2 and exists (select 1 from public.expanse_heroes o where o.user_id = any (f.hitters) and o.hero < 2 and o.hero <> h.hero);
    dmg := (1.6 + h.stats[1] * 0.8 + h.stats[9] * 0.25 + h.wep * 0.95 + h.level * 0.25) * (1 + case when near > 0 then 0.08 + h.stats[9] * 0.05 else 0 end + case when pals then 0.35 else 0 end);
    f.life := f.life - dmg; if not (me = any (f.hitters)) then f.hitters := f.hitters || me; end if;
    if f.life <= 0 then
      f.down_until := now() + case when k.kind = 'wyrm' then interval '180 seconds' else interval '22 seconds' end;
      for w in select * from public.expanse_heroes where user_id = any (f.hitters) order by user_id for update loop
        if w.level < 9 then w.learn := w.learn + k.worth; end if;
        select * into j from public.expanse_job(w.job);
        if j.what = 'fell' and j.kind = k.kind then w := public.expanse_step(w); end if;
        if k.kind = 'wyrm' or random() < 0.34 + w.stats[3] * 0.08 then
          top := least(8, k.gear - 1 + case when k.kind = 'wyrm' then 1 else 0 end);
          if random() < 0.5 then if w.wep < top then w.wep := w.wep + 1; else w.rock := w.rock + 1; end if;
          else if w.coat < top then w.coat := w.coat + 1; else w.rock := w.rock + 1; end if; end if;
        end if;
        perform public.expanse_keep(w);
      end loop;
    end if;
    update public.expanse_foes set life = f.life, down_until = f.down_until, hitters = case when f.life <= 0 then '{}' else f.hitters end, hit_at = now() where room = p_room and foe = x;
    out := out || jsonb_build_array(jsonb_build_array(x, greatest(0, round(f.life, 1)), case when f.life <= 0 then round(extract(epoch from f.down_until - now()) * 1000) else 0 end));
  end loop;
  select * into h from public.expanse_heroes where user_id = me;
  return jsonb_build_object('hero', public.expanse_say(h), 'foes', out);
end $f$;

revoke all on function public.expanse_kind(integer), public.expanse_job(integer), public.expanse_say(public.expanse_heroes), public.expanse_step(public.expanse_heroes), public.expanse_keep(public.expanse_heroes) from public, anon, authenticated;
revoke all on function public.expanse_do(text, integer), public.expanse_hit(integer, integer[]) from public, anon;
grant execute on function public.expanse_do(text, integer), public.expanse_hit(integer, integer[]) to authenticated;
