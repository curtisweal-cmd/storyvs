-- Run on a throwaway database made from test-copy/schema.sql, after sql/live/0-invite-only.sql.
-- The accounts a and b must exist before that file is run, as the live accounts did.
\set ON_ERROR_STOP on
begin;
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.fails(q text, want text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then if sqlerrm not ilike '%'||want||'%' then raise exception 'FAILED: % gave the wrong error: %', what, sqlerrm; end if; raise notice 'ok  % (%)', what, sqlerrm; return; end; raise exception 'FAILED: % was allowed', what; end $$;
create function pg_temp.login(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true), set_config('request.jwt.claim.sub', u, true) $$;
insert into admins(user_id) values ('00000000-0000-0000-0000-00000000000a') on conflict do nothing;

select pg_temp.ok((select count(*)=2 from auth.users),'existing accounts are still there');
update auth.users set email_confirmed_at=now() where id='00000000-0000-0000-0000-00000000000b';
select pg_temp.ok(found_b,'an existing account can still be updated, which every login does') from (select email_confirmed_at is not null found_b from auth.users where id='00000000-0000-0000-0000-00000000000b') x;

select pg_temp.fails($q$insert into auth.users(id,email) values (gen_random_uuid(),'stranger@example.com')$q$,'invitation only','a stranger making an account');
select pg_temp.fails($q$insert into auth.users(id) values (gen_random_uuid())$q$,'invitation only','an account without an email');

select pg_temp.login('00000000-0000-0000-0000-00000000000b');
set local role authenticated;
select pg_temp.fails($q$select admin_invite('friend@example.com')$q$,'Administrator access','an ordinary account inviting someone');
select pg_temp.fails($q$select * from admin_invites()$q$,'Administrator access','an ordinary account reading the invited emails');
select pg_temp.fails($q$select admin_uninvite('friend@example.com')$q$,'Administrator access','an ordinary account taking back an invitation');
select pg_temp.fails($q$select * from signup_invites$q$,'permission denied','reading the table directly');
select pg_temp.fails($q$insert into signup_invites(email) values ('friend@example.com')$q$,'permission denied','writing the table directly');
reset role;
set local role anon;
select pg_temp.fails($q$select admin_invite('friend@example.com')$q$,'permission denied','a visitor inviting themselves');
select pg_temp.fails($q$select * from signup_invites$q$,'permission denied','a visitor reading the table');
reset role;

select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
select pg_temp.ok(admin_invite('  Friend@Example.com ')='friend@example.com','the owner invites someone, capitals and spaces tidied');
select pg_temp.ok(admin_invite('friend@example.com')='friend@example.com','inviting twice is harmless');
select pg_temp.fails($q$select admin_invite('not an email')$q$,'does not look like','a mistyped email');
select pg_temp.fails($q$select admin_invite('b@example.com')$q$,'already has an account','inviting someone who is already in');
select pg_temp.ok((select count(*)=1 and min(status)='waiting' from admin_invites()),'the list shows one person, waiting');
reset role;
insert into auth.users(id,email) values ('00000000-0000-0000-0000-00000000000c','friend@example.com');
select pg_temp.ok((select balance=5 from wallets where user_id='00000000-0000-0000-0000-00000000000c'),'the invited person gets an account, with the 5 welcome credits');
set local role authenticated;
select pg_temp.ok((select status='unconfirmed' from admin_invites()),'the list shows they still have to confirm');
reset role;
update auth.users set email_confirmed_at=now() where email='friend@example.com';
set local role authenticated;
select pg_temp.ok((select status='joined' from admin_invites()),'then it shows they joined');
select pg_temp.ok(admin_invite('second@example.com') is not null and admin_uninvite('second@example.com'),'an invitation can be taken back');
reset role;
select pg_temp.fails($q$insert into auth.users(id,email) values (gen_random_uuid(),'second@example.com')$q$,'invitation only','using an invitation that was taken back');
rollback;
