-- World events for the Ninefold Expanse. An AI writes the words; everything that counts is decided here. Safe to run twice.
-- Run after expanse_nine_lands. The AI is told which land and which foe. It never picks the goal, the time, the thanks or who wins,
-- and it is never sent anything about a player.
create table if not exists public.expanse_events (
  id bigint generated always as identity primary key,
  land text not null check (land ~ '^[a-z]{4,12}$'),
  kind text not null check (kind ~ '^[a-z]{3,12}$'),
  goal integer not null check (goal between 1 and 2000),
  state text not null default 'writing' check (state in ('writing', 'on', 'won', 'lost')),
  words jsonb not null default '{}'::jsonb check (pg_column_size(words) < 8000),
  by_ai boolean not null default false,
  made_at timestamptz not null default now(), ends_at timestamptz, ended_at timestamptz);
-- One row for everybody who helped with a kill, and "fell" on one of them. Only ever added to, so players never wait on each other.
create table if not exists public.expanse_marks (
  id bigint generated always as identity primary key,
  event_id bigint not null references public.expanse_events(id) on delete cascade,
  user_id uuid references auth.users(id) on delete set null,
  fell boolean not null, thanked boolean not null default false);
create index if not exists expanse_marks_event on public.expanse_marks(event_id) where fell;
create index if not exists expanse_marks_user on public.expanse_marks(user_id, event_id);
alter table public.expanse_events enable row level security;
alter table public.expanse_marks enable row level security;
revoke all on public.expanse_events, public.expanse_marks from public, anon, authenticated;

-- The lands, the job each opens at, and the foes an event may use. Bosses are left out. scripts/check-expanse-world.mjs fails when this differs from the app.
create or replace function public.expanse_lands() returns table(land text, opens integer, kinds text[]) language sql immutable set search_path to '' as $f$
  values ('ashline', 0, array['rat','hound','red','clinker']), ('deepshelf', 9, array['crab','eel','ringer','claim']), ('ironholds', 18, array['beetle','kiln','bat','sleeper']),
    ('highreach', 27, array['gull','wing','guild','ram']), ('glassfield', 36, array['shard','unbound','census','glasshound']), ('doorlands', 45, array['shade','stairman','hinge','moth']),
    ('redcourt', 54, array['clerk','inkhound','readerman','redguard']), ('oldwalk', 63, array['terrace','borer','quarry','walker']), ('longroad', 72, array['weevil','leafman','hired','whelp']) $f$;

-- A foe that goes down counts toward the event, in any copy of the land and in any party.
create or replace function public.expanse_mark() returns trigger language plpgsql security definer set search_path to '' as $f$
declare e bigint; me uuid := (select auth.uid()); begin
  select v.id into e from public.expanse_events v where v.state = 'on' and v.ends_at > now() and v.kind = (select k.kind from public.expanse_kind(new.foe) k) limit 1;
  if e is not null then
    insert into public.expanse_marks (event_id, user_id, fell)
      select e, h.user_id, h.user_id = me from public.expanse_heroes h
      where h.user_id = any (case when old.hit_at > now() - interval '40 seconds' then old.hitters else '{}' end || me);
  end if;
  return null; end $f$;
drop trigger if exists expanse_mark on public.expanse_foes;
create trigger expanse_mark after update on public.expanse_foes for each row
  when (new.down_until is not null and new.down_until is distinct from old.down_until and new.down_until > now()) execute function public.expanse_mark();

create or replace function public.expanse_settle() returns void language sql security definer set search_path to '' as $f$
  update public.expanse_events e set state = case when c.n >= e.goal then 'won' else 'lost' end, ended_at = now()
  from (select v.id, (select count(*) from public.expanse_marks m where m.event_id = v.id and m.fell) n from public.expanse_events v where v.state = 'on') c
  where e.id = c.id and e.state = 'on' and (c.n >= e.goal or e.ends_at <= now()) $f$;
-- Room for a new event: none going, half an hour of quiet since the last, and no more than six in a day.
create or replace function public.expanse_quiet() returns boolean language sql stable security definer set search_path to '' as $f$
  select not exists (select 1 from public.expanse_events where state = 'on' or (state = 'writing' and made_at > now() - interval '4 minutes') or ended_at > now() - interval '30 minutes')
    and (select count(*) from public.expanse_events where made_at > now() - interval '1 day') < 6 $f$;

-- What a player is told. How far along it is comes as lamps out of nine, never as a count.
create or replace function public.expanse_news() returns jsonb language plpgsql security definer set search_path to '' as $f$
declare me uuid := (select auth.uid()); thanks boolean := false; now_on jsonb; last jsonb; begin
  if me is null then raise exception 'Log in first.' using errcode = '42501'; end if;
  perform public.expanse_settle();
  -- Everybody who helped win is thanked once, with three of whatever the smiths want.
  update public.expanse_marks m set thanked = true from public.expanse_events e where m.user_id = me and not m.thanked and e.id = m.event_id and e.state = 'won';
  if found then thanks := true; update public.expanse_heroes set rock = least(99, rock + 3), updated_at = now() where user_id = me; end if;
  select jsonb_build_object('id', e.id, 'land', e.land, 'kind', e.kind, 'words', e.words,
    'lamps', least(8, 9 * (select count(*) from public.expanse_marks m where m.event_id = e.id and m.fell) / e.goal)) into now_on
    from public.expanse_events e where e.state = 'on' limit 1;
  select jsonb_build_object('id', e.id, 'land', e.land, 'won', e.state = 'won', 'words', e.words) into last
    from public.expanse_events e where e.state in ('won', 'lost') and e.ended_at > now() - interval '1 day' order by e.ended_at desc limit 1;
  return jsonb_build_object('now', now_on, 'last', last, 'quiet', public.expanse_quiet(), 'thanks', thanks);
end $f$;

-- For the server's own use (the expanse-world function). Holds the place while the words are written, so two players at once make one event.
create or replace function public.expanse_event_claim() returns jsonb language plpgsql security definer set search_path to '' as $f$
declare e public.expanse_events; busy integer; far integer; l text; k text; begin
  perform pg_advisory_xact_lock(7200); perform public.expanse_settle();
  if not public.expanse_quiet() then return null; end if;
  delete from public.expanse_events where made_at < now() - interval '30 days' or (state = 'writing' and made_at < now() - interval '1 day');
  select greatest(1, count(*)), coalesce(max(job), 0) into busy, far from public.expanse_heroes where updated_at > now() - interval '1 day';
  -- Only a land that somebody playing today can walk to, and not the same foe as last time.
  select x.land, x.kind into l, k from (select n.land, unnest(n.kinds) kind from public.expanse_lands() n where n.opens <= far) x
    where x.kind is distinct from (select v.kind from public.expanse_events v order by v.id desc limit 1) order by random() limit 1;
  insert into public.expanse_events (land, kind, goal) values (l, k,
    least(2000, busy * case k when 'rat' then 24 when 'hound' then 20 when 'red' then 16 when 'crab' then 16 when 'eel' then 14 else 12 end)) returning * into e;
  return jsonb_build_object('id', e.id, 'land', e.land, 'kind', e.kind, 'past', coalesce((select jsonb_agg(jsonb_build_object('title', p.words->>'title', 'land', p.land, 'won', p.state = 'won'))
    from (select * from public.expanse_events where state in ('won', 'lost') order by id desc limit 5) p), '[]'::jsonb));
end $f$;
create or replace function public.expanse_event_open(p_id bigint, p_words jsonb, p_ai boolean) returns boolean language plpgsql security definer set search_path to '' as $f$
begin
  perform pg_advisory_xact_lock(7200);
  if exists (select 1 from public.expanse_events where state = 'on') then return false; end if;
  update public.expanse_events set state = 'on', words = p_words, by_ai = p_ai, ends_at = now() + interval '6 hours' where id = p_id and state = 'writing';
  return found; end $f$;

revoke all on function public.expanse_lands(), public.expanse_mark(), public.expanse_settle(), public.expanse_quiet(), public.expanse_news(), public.expanse_event_claim(), public.expanse_event_open(bigint, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.expanse_news() to authenticated;
grant execute on function public.expanse_event_claim(), public.expanse_event_open(bigint, jsonb, boolean) to service_role;
