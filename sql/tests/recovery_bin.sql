-- Run on a throwaway database made from test-copy/schema.sql plus the recovery bin migration.
\set ON_ERROR_STOP on
begin;
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-00000000000b');
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.fails(q text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then raise notice 'ok  % (%)', what, sqlerrm; return; end; raise exception 'FAILED: % was allowed', what; end $$;
create function pg_temp.login(u text) returns void language sql as $$ select set_config('request.jwt.claims', json_build_object('sub',u,'role','authenticated')::text, true), set_config('request.jwt.claim.sub', u, true) $$;

insert into stories(user_id,title,genre,body,published,story_plan) values ('00000000-0000-0000-0000-00000000000a','Ferry','Fantasy',repeat('word ',500),true,'{"hero":"Mara"}');
create temp table t as select id from stories where title='Ferry';
grant select on t to authenticated;
insert into story_versions(story_id,user_id,title,body,created_at) select id,'00000000-0000-0000-0000-00000000000a','Ferry v'||n,'body '||n, now()-make_interval(hours=>4-n) from t, generate_series(1,3) n;
insert into story_chapters(story_id,chapter_number,title,body) select id,1,'One','ch' from t;
insert into story_chapter_versions(chapter_id,version_number,body) select c.id,1,'old ch' from story_chapters c;
insert into story_sections(story_id,section_type) select id,'plot' from t;
insert into story_series(story_id,active) select id,true from t;
insert into story_views(story_id,viewer) select id,'00000000-0000-0000-0000-00000000000b' from t;
create temp table before as select (select to_jsonb(s)-'published' from stories s, t where s.id=t.id) s,
 (select jsonb_agg(to_jsonb(v) order by v.id) from story_versions v) v, (select jsonb_agg(to_jsonb(c)) from story_chapters c) c, (select balance from wallets where user_id='00000000-0000-0000-0000-00000000000a') bal;
select pg_temp.ok((select count(*)=1 from creator_rewards),'publishing earned the reward once');

select pg_temp.login('00000000-0000-0000-0000-00000000000a');
set local role authenticated;
delete from stories where id=(select id from t);
select pg_temp.ok((select count(*)=0 from stories where id=(select id from t)),'the story leaves the Library');
select pg_temp.ok((select words=500 and versions=3 and expires_at-deleted_at='30 days' from sv_recovery_list()),'the bin shows it with 500 words, 3 versions, 30 days');
select pg_temp.fails('select * from deleted_stories','reading the bin table directly');
select pg_temp.fails('select sv_empty_expired_recovery()','a user running the clean-up');
select pg_temp.login('00000000-0000-0000-0000-00000000000b');
select pg_temp.ok((select count(*)=0 from sv_recovery_list()),'another user does not see it');
select pg_temp.fails('select sv_restore_story('||(select id from t)||')','another user restoring it');
select pg_temp.ok(not sv_delete_story_for_good((select id from t)),'another user cannot remove it');
select pg_temp.login('00000000-0000-0000-0000-00000000000a');
select pg_temp.ok(sv_restore_story((select id from t))=(select id from t),'restored under the same id');
select pg_temp.fails('select sv_restore_story('||(select id from t)||')','restoring twice');
reset role;
select pg_temp.ok((select to_jsonb(s)-'published' from stories s, t where s.id=t.id)=(select s from before),'every story field is identical');
select pg_temp.ok((select not published from stories s, t where s.id=t.id),'it comes back private');
select pg_temp.ok((select jsonb_agg(to_jsonb(v) order by v.id) from story_versions v)=(select v from before),'all 3 versions are identical');
select pg_temp.ok((select jsonb_agg(to_jsonb(c)) from story_chapters c)=(select c from before),'chapters are identical');
select pg_temp.ok((select count(*)=1 from story_chapter_versions) and (select count(*)=1 from story_sections) and (select count(*)=1 from story_views),'chapter history, sections and views are back');
select pg_temp.ok((select not active from story_series),'the series writer stays off');
update stories set published=true where id=(select id from t);
select pg_temp.ok((select balance from wallets where user_id='00000000-0000-0000-0000-00000000000a')=(select bal from before),'publishing again does not pay a second reward');

-- 30 days
delete from stories where id=(select id from t);
update deleted_stories set expires_at=now()-interval '1 second';
set local role authenticated;
select pg_temp.ok((select count(*)=0 from sv_recovery_list()),'an expired story is hidden at once');
select pg_temp.fails('select sv_restore_story('||(select id from t)||')','restoring after 30 days');
reset role;
select pg_temp.ok(sv_empty_expired_recovery()=1,'the daily clean-up finds it');
select pg_temp.ok((select count(*)=0 from deleted_stories),'and removes it');

-- for good, and account deletion
insert into stories(user_id,title,body) values ('00000000-0000-0000-0000-00000000000a','Gone','x'),('00000000-0000-0000-0000-00000000000a','Kept','y');
delete from stories where title='Gone';
set local role authenticated;
select pg_temp.ok(sv_delete_story_for_good((select story_id from sv_recovery_list())),'delete for good');
select pg_temp.ok((select count(*)=0 from sv_recovery_list()),'and it is gone');
reset role;
delete from stories where title='Kept';
insert into stories(user_id,title,body) values ('00000000-0000-0000-0000-00000000000a','Live','z');
delete from auth.users where id='00000000-0000-0000-0000-00000000000a';
select pg_temp.ok((select count(*)=0 from deleted_stories) and (select count(*)=0 from stories),'deleting an account keeps nothing');
rollback;
