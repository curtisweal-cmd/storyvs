-- Who may do what with the games. Everything is undone at the end.
begin;
create function pg_temp.ok(v boolean, name text) returns void language plpgsql as $$
begin if v is not true then raise exception 'FAILED: %', name; end if; raise notice 'ok  %', name; end $$;
create function pg_temp.refused(q text, why text, name text) returns void language plpgsql as $$
begin
  begin execute q; exception when others then
    if sqlerrm !~* why then raise exception 'FAILED: % (%)', name, sqlerrm; end if; raise notice 'ok  %', name; return;
  end;
  raise exception 'FAILED, it was allowed: %', name;
end $$;
\set a '''aaaaaaaa-0000-4000-8000-000000000001'''
\set b '''bbbbbbbb-0000-4000-8000-000000000002'''
\set g '''cccccccc-0000-4000-8000-000000000003'''
insert into auth.users(id) values (:a), (:b);
insert into public.dungeon_games(id, user_id, title, state, scene, turn) values (:g, :a, 'Mine', '{}', '{"text":"x","choices":[]}', 1);
insert into public.dungeon_turns(game_id, n, text) values (:g, 1, 'x');

set local role authenticated; select set_config('request.jwt.claim.sub', :a, true) \g /dev/null
select pg_temp.ok((select count(*) from public.dungeon_games) = 1 and (select count(*) from public.dungeon_turns) = 1, 'I see my own game and its scenes');
select pg_temp.refused('insert into public.dungeon_games(user_id,title,state) values (auth.uid(),''x'',''{}'')', 'permission denied', 'the app cannot add a game');
select pg_temp.refused('update public.dungeon_games set state=''{"level":20}''', 'permission denied', 'the app cannot change a game');
select pg_temp.refused('insert into public.dungeon_turns(game_id,n,text) select id,2,''x'' from public.dungeon_games', 'permission denied', 'the app cannot add a scene');
select pg_temp.refused('update public.dungeon_turns set text=''y''', 'permission denied', 'the app cannot change a scene');
select pg_temp.refused('delete from public.dungeon_turns', 'permission denied', 'the app cannot remove one scene');
select pg_temp.refused('select public.dungeon_open(auth.uid(),''x'',''{}'')', 'permission denied', 'the app cannot open a game by itself');
select pg_temp.refused('select public.dungeon_claim(null,null,1)', 'permission denied', 'the app cannot hold a turn');
select pg_temp.refused('select public.dungeon_save(null,null,1,null,null)', 'permission denied', 'the app cannot save a turn');
select pg_temp.refused('select public.dungeon_release(null,null,1,''{}'')', 'permission denied', 'the app cannot let go of a turn');

select set_config('request.jwt.claim.sub', :b, true) \g /dev/null
select pg_temp.ok((select count(*) from public.dungeon_games) = 0 and (select count(*) from public.dungeon_turns) = 0, 'another person sees neither the game nor its scenes');
with gone as (delete from public.dungeon_games returning 1) select pg_temp.ok((select count(*) from gone) = 0, 'another person cannot remove it');
reset role; delete from public.dungeon_games where false;
select pg_temp.ok(exists (select 1 from public.dungeon_games where id = :g), 'it is still there');
set local role anon; select pg_temp.refused('select * from public.dungeon_games', 'permission denied', 'nobody sees games without logging in');
select pg_temp.refused('select * from public.dungeon_turns', 'permission denied', 'nor their scenes'); reset role;

set local role service_role;
insert into public.dungeon_games(user_id, title, state, turn) select :a, 'n' || n, '{}', 1 from generate_series(2, 20) n;
select pg_temp.refused(format('insert into public.dungeon_games(user_id,title,state) values (%L,''x'',''{}'')', :a), 'shelf is full', 'a 21st game is refused');
select pg_temp.refused(format('select * from public.dungeon_open(%L,''x'',''{}'')', :a), 'shelf is full', 'also through the server''s own step');
select pg_temp.ok((select count(*) from public.dungeon_open(:b, 'x', '{}')) = 1, 'someone else still has room');
select pg_temp.refused(format('insert into public.dungeon_games(user_id,title,state) values (%L,''x'',jsonb_build_object(''x'',repeat(''y'',70000)))', :b), 'check constraint', 'a huge game is refused');
select pg_temp.refused(format('insert into public.dungeon_games(user_id,title,state) values (%L,repeat(''t'',81),''{}'')', :b), 'check constraint', 'a huge title is refused');
select pg_temp.refused(format('insert into public.dungeon_games(user_id,title,state,scene) values (%L,''t'',''{}'',''{}'')', :b), 'check constraint', 'a scene without words is refused');
set local role authenticated; select set_config('request.jwt.claim.sub', :b, true) \g /dev/null
select pg_temp.ok((select count(*) from public.dungeon_games) = 0, 'a game without an opening is not listed');
select set_config('request.jwt.claim.sub', :a, true) \g /dev/null
delete from public.dungeon_games where id = :g; select pg_temp.ok((select count(*) from public.dungeon_games) = 19, 'I can remove my own game');
reset role; select pg_temp.ok(not exists (select 1 from public.dungeon_turns), 'and its scenes go with it');
delete from auth.users where id = :a; select pg_temp.ok(not exists (select 1 from public.dungeon_games where user_id = :a), 'a removed account leaves no games');
rollback;
