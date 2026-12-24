-- Run on a throwaway database made from test-copy/schema.sql plus the two 202612240700xx/0701xx migrations.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) select ('00000000-0000-0000-0000-00000000000'||x)::uuid from unnest(array['a','b','c']) x;
insert into admins(user_id) values ('00000000-0000-0000-0000-00000000000a');
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.fails(q text, want text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then if sqlerrm not ilike '%'||want||'%' then raise exception 'FAILED: % gave the wrong error: %', what, sqlerrm; end if; raise notice 'ok  % (%)', what, sqlerrm; return; end; raise exception 'FAILED: % was allowed', what; end $$;
create function pg_temp.login(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true), set_config('request.jwt.claim.sub', u, true) $$;
create function pg_temp.spend(u text) returns jsonb language sql as $$ select public.sv_spend_plus_credit(u::uuid) $$;

select pg_temp.ok((select count(*)=3 from wallets where balance=5),'new accounts still start with 5 credits');
select pg_temp.ok(to_regprocedure('public.sv_activate_beta_plus()') is null,'the self-service way in is gone');

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select pg_temp.fails($q$select admin_set_beta_plus('00000000-0000-0000-0000-00000000000b',true)$q$,'Administrator access','an ordinary account giving itself Plus');
select pg_temp.fails($q$insert into storyverse_subscriptions(user_id,status) values ('00000000-0000-0000-0000-00000000000b','beta')$q$,'permission denied','writing the Plus table directly');
reset role;
set local role anon;
select pg_temp.fails($q$select admin_set_beta_plus('00000000-0000-0000-0000-00000000000b',true)$q$,'permission denied','a visitor who is not signed in');
reset role;
select pg_temp.ok(not (pg_temp.spend('00000000-0000-0000-0000-00000000000b')->>'member')::boolean,'that account is still not Plus');

select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select pg_temp.ok(admin_set_beta_plus('00000000-0000-0000-0000-00000000000b',true)='beta','the admin gives Plus');
select pg_temp.ok((select status='beta' and current_period_end is null from storyverse_subscriptions where user_id='00000000-0000-0000-0000-00000000000b'),'the admin can see it, and it has no end date');
select pg_temp.fails($q$select admin_set_beta_plus('00000000-0000-0000-0000-0000000000ff',true)$q$,'not found','an account that does not exist');
reset role;
select pg_temp.ok((pg_temp.spend('00000000-0000-0000-0000-00000000000b')->>'remaining')::int=99,'the first AI use leaves 99 of 100');

set local role authenticated;
select pg_temp.ok(admin_set_beta_plus('00000000-0000-0000-0000-00000000000b',false)='inactive','the admin removes it');
reset role;
select pg_temp.ok(not (pg_temp.spend('00000000-0000-0000-0000-00000000000b')->>'member')::boolean,'AI use goes back to credits');
select pg_temp.ok((select balance=5 from wallets where user_id='00000000-0000-0000-0000-00000000000b'),'their credits did not change');
set local role authenticated;
select admin_set_beta_plus('00000000-0000-0000-0000-00000000000b',true);
reset role;
select pg_temp.ok((pg_temp.spend('00000000-0000-0000-0000-00000000000b')->>'remaining')::int=98,'giving it again does not refill the month');

insert into storyverse_subscriptions(user_id,stripe_customer_id,stripe_subscription_id,status,current_period_end) values ('00000000-0000-0000-0000-00000000000c','cus_x','sub_x','active',now()+interval '20 days');
create temp table paid as select to_jsonb(s) j from storyverse_subscriptions s where user_id='00000000-0000-0000-0000-00000000000c';
set local role authenticated;
select pg_temp.fails($q$select admin_set_beta_plus('00000000-0000-0000-0000-00000000000c',true)$q$,'paid Plus','giving free Plus over a paid one');
select pg_temp.fails($q$select admin_set_beta_plus('00000000-0000-0000-0000-00000000000c',false)$q$,'paid Plus','removing a paid one');
reset role;
select pg_temp.ok((select j from paid)=(select to_jsonb(s) from storyverse_subscriptions s where user_id='00000000-0000-0000-0000-00000000000c'),'the paid membership is untouched');
update storyverse_subscriptions set status='canceled' where user_id='00000000-0000-0000-0000-00000000000c';
set local role authenticated;
select admin_set_beta_plus('00000000-0000-0000-0000-00000000000c',true);
reset role;
select pg_temp.ok((select status='beta' and stripe_customer_id='cus_x' from storyverse_subscriptions where user_id='00000000-0000-0000-0000-00000000000c'),'a cancelled member can get free Plus, and Stripe still knows them');
rollback;
