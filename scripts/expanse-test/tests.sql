-- Plays the shared world's server side as two players, a cheat and a guest.
\set ON_ERROR_STOP 1
insert into auth.users(id) values ('aaaaaaaa-0000-0000-0000-000000000001'),('bbbbbbbb-0000-0000-0000-000000000002');
set role authenticated;
create or replace function pg_temp.be(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub', u, false) $$;
create or replace function pg_temp.ok(b boolean, t text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAILED %', t; end if; raise notice 'ok  %', t; end $$;
select pg_temp.be('');
do $$ begin perform public.expanse_do('load'); raise exception 'FAILED a guest got in'; exception when insufficient_privilege then raise notice 'ok  a guest is turned away'; end $$;
select pg_temp.be('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.ok(public.expanse_do('load') is null, 'no hero before one is picked');
select pg_temp.ok((public.expanse_do('start', 0)->>'level')::int = 1, 'Curtis starts');
do $$ begin update public.expanse_heroes set level = 9; raise exception 'FAILED a player wrote their own hero'; exception when insufficient_privilege then raise notice 'ok  a player cannot write their own hero'; end $$;
do $$ begin perform 1 from public.expanse_foes; raise exception 'FAILED foes can be read'; exception when insufficient_privilege then raise notice 'ok  the foes table is closed'; end $$;
do $$ begin perform public.expanse_keep(null); raise exception 'FAILED the inside functions are open'; exception when insufficient_privilege then raise notice 'ok  the inside functions are closed'; end $$;
select pg_temp.ok((public.expanse_do('pick', 1)->>'rock')::int = 0, 'no picking rock before its job');
select pg_temp.ok((public.expanse_do('grow', 0)->>'level')::int = 1, 'no growing before it is earned');
select pg_temp.ok((public.expanse_do('forge')->>'wep')::int = 0, 'the smith wants rock');
select pg_temp.ok((public.expanse_do('talk')->>'job')::int = 1, 'the Reader gives the next job');
select public.expanse_hit(1, array[0]); 
select pg_temp.ok((public.expanse_hit(1, array[0])->'foes') = '[]'::jsonb, 'a second swing straight away does nothing');
select pg_temp.be('bbbbbbbb-0000-0000-0000-000000000002'); select public.expanse_do('start', 1); select public.expanse_do('talk');
select pg_temp.ok((select count(*) from public.expanse_heroes) = 1, 'a player sees only their own hero');
select pg_temp.ok((public.expanse_hit(1, array[0])->'foes'->0->>1)::numeric = 0, 'Demi finishes what Curtis started');
select pg_temp.ok((public.expanse_do('load')->>'n')::int = 1, 'Demi gets the kill');
select pg_sleep(0.4); select pg_temp.ok((public.expanse_hit(1, array[0])->'foes'->0->>2)::int > 15000, 'a foe that is down stays down');
select pg_temp.be('aaaaaaaa-0000-0000-0000-000000000001');
select pg_temp.ok((public.expanse_do('load')->>'n')::int = 1, 'Curtis gets the kill too');
do $$ begin perform public.expanse_hit(99, array[0]); raise exception 'FAILED a land that is not there'; exception when invalid_parameter_value then raise notice 'ok  a land that is not there is refused'; end $$;
select pg_sleep(0.4); select pg_temp.ok((public.expanse_hit(64000999, array[1])->'foes'->0->>1)::numeric > 0, 'a party has a land of its own');
do $$ begin perform public.expanse_hit(1, array(select generate_series(0, 51))); raise exception 'FAILED hit everything'; exception when invalid_parameter_value then raise notice 'ok  nobody hits the whole land at once'; end $$;
select pg_sleep(0.4); select pg_temp.ok((public.expanse_hit(1, array[79, 500])->'foes') = '[]'::jsonb, 'a foe that is not there is left alone');
reset role;
-- All nine jobs and the board after them, from start to end.
do $$ declare j record; h jsonb; i int := 0; lo int; hi int; x int; begin
 perform set_config('request.jwt.claim.sub', 'aaaaaaaa-0000-0000-0000-000000000001', false); h := public.expanse_do('load');
 while (h->>'job')::int < 38 and i < 9000 loop i := i + 1;
  update public.expanse_heroes set swung_at = '-infinity', did_at = '-infinity'; update public.expanse_foes set down_until = '-infinity' where down_until is not null;
  if (h->>'learn')::int >= 7 + (h->>'level')::int * 8 and (h->>'level')::int < 9 then
   select u.o - 1 into x from public.expanse_heroes e, unnest(e.stats) with ordinality u(v, o) where e.user_id = 'aaaaaaaa-0000-0000-0000-000000000001' and u.v < 3 order by u.o limit 1;
   h := public.expanse_do('grow', x); continue; end if;
  select * into j from public.expanse_job((h->>'job')::int);
  if j.what = 'fell' then lo := case j.kind when 'rat' then 1 when 'hound' then 7 when 'red' then 13 when 'clinker' then 18 when 'wyrm' then 23 when 'crab' then 24 when 'eel' then 32 when 'ringer' then 39 when 'claim' then 45 when 'bellwright' then 51 when 'beetle' then 52 when 'kiln' then 59 when 'bat' then 66 when 'sleeper' then 72 else 78 end; h := public.expanse_hit(2, array[lo])->'hero';
  elsif j.what = 'pick' then h := public.expanse_do('pick', (h->>'n')::int); else h := public.expanse_do(j.what); end if; end loop;
 if (h->>'job')::int < 38 then raise exception 'FAILED stuck at %', h; end if;
 raise notice 'ok  every job can be done, and the board goes on: %', h; end $$;
delete from auth.users; select pg_temp.ok((select count(*) from public.expanse_heroes) = 0, 'deleting an account takes its hero with it');
