-- Run on a throwaway database made from test-copy/schema.sql plus migrations 20261224070000 to 20261224080000.
\set ON_ERROR_STOP on
begin;
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.fails(q text, want text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then if sqlerrm not ilike '%'||want||'%' then raise exception 'FAILED: % gave the wrong error: %', what, sqlerrm; end if; raise notice 'ok  %', what; return; end; raise exception 'FAILED: % was allowed', what; end $$;
create function pg_temp.login(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true), set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.last(u text) returns coin_transactions language sql as $$ select * from public.coin_transactions where user_id=u::uuid order by id desc limit 1 $$;
\set a '''00000000-0000-0000-0000-00000000000a'''
\set b '''00000000-0000-0000-0000-00000000000b'''
insert into auth.users(id) values (:a),(:b);
insert into admins(user_id) values (:a);

-- Credits: every way a balance changes
select pg_temp.ok((select kind='signup' and amount=5 and balance_after=5 from pg_temp.last(:b)),'welcome credits');
set local role service_role;
select pg_temp.ok(sv_spend_credit(:b)=4,'an AI use still takes 1');
select pg_temp.ok(sv_refund_credit(:b)=5,'a failed AI use still gives it back');
select pg_temp.ok(sv_add_purchase('cs_test_1',:b,'writer',100,799,'cad')=105,'a purchase still adds its credits');
select pg_temp.ok(sv_add_purchase('cs_test_1',:b,'writer',100,799,'cad') is null,'the same purchase does not count twice');
reset role;
insert into stories(user_id,title,body,published) values (:b,'Ferry',repeat('x',2500),true);
select pg_temp.ok((select kind='reward' and amount=2 and balance_after=107 from pg_temp.last(:b)),'a story reward');
select pg_temp.login(:a);
set local role authenticated;
select pg_temp.ok((select new_balance=100 from admin_adjust_credits(:b,-7,'Correction')),'the admin takes some away');
reset role;
select pg_temp.ok((select array_agg(kind order by id)=array['signup','ai','refund','purchase','reward','admin'] from coin_transactions where user_id=:b),'one line for each change, in order');
select pg_temp.ok((select sum(amount) from coin_transactions where user_id=:b)=(select balance from wallets where user_id=:b),'the lines add up to the balance');
update wallets set balance=0 where user_id=:b;
select pg_temp.ok(sv_spend_credit(:b) is null and (select kind='admin' from pg_temp.last(:b)),'no credits: nothing taken and no line');

-- Who can read it
select pg_temp.login(:b);
set local role authenticated;
select pg_temp.ok((select count(*)=6 and bool_and(user_id=:b) from coin_transactions),'people see their own lines and nobody else''s');
select pg_temp.fails($q$insert into coin_transactions(user_id,amount,balance_after) values ('00000000-0000-0000-0000-00000000000b',999,999)$q$,'permission denied','writing a line by hand');
select pg_temp.fails($q$delete from coin_transactions$q$,'permission denied','removing lines');
select pg_temp.fails($q$select sv_spend_credit('00000000-0000-0000-0000-00000000000a')$q$,'permission denied','spending someone else''s credits');

-- Story log
update stories set title='Ferry 2', body=repeat('y',2600) where title='Ferry';
update stories set published=false where title='Ferry 2';
select pg_temp.ok((select count(*)=0 from story_log),'an ordinary account cannot read the story log');
insert into stories(user_id,title,body) values (:b,'Secret draft','x');
reset role;
select pg_temp.ok((select array_agg(action||':'||title order by id)=array['published:Ferry','hidden:Ferry 2'] from story_log),'published and hidden are logged, edits and new drafts are not');
select pg_temp.login(:a);
set local role authenticated;
update stories set published=true where title='Ferry 2';
delete from stories where title='Ferry 2';
select pg_temp.ok((select count(*)=2 and bool_and(actor_id=:a and owner_id=:b) from story_log where action in ('published','deleted') and title='Ferry 2'),'an admin acting on someone''s story is named');
select pg_temp.fails($q$delete from story_log$q$,'permission denied','an admin removing log lines');
reset role;

-- A broken log never stops a save
alter table story_log rename to story_log_x;
insert into stories(user_id,title,body,published) values (:b,'Saved anyway','x',true);
alter table story_log_x rename to story_log;
select pg_temp.ok(exists(select 1 from stories where title='Saved anyway'),'a story still saves if the log is broken');

-- Deleting an account
delete from auth.users where id=:b;
select pg_temp.ok((select count(*)=0 from stories where user_id=:b) and (select count(*)=0 from story_log where owner_id=:b) and (select count(*)=0 from coin_transactions where user_id=:b),'deleting an account works and keeps none of its lines');
rollback;
