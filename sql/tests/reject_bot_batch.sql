-- Reject and Approve on a bot batch. Run on a throwaway database built from supabase/migrations and sql/live.
\set ON_ERROR_STOP on
begin;
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.fails(q text, want text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then if sqlerrm not ilike '%'||want||'%' then raise exception 'FAILED: % gave the wrong error: %', what, sqlerrm; end if; raise notice 'ok  %', what; return; end; raise exception 'FAILED: % was allowed', what; end $$;
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000000a');
insert into bot_config(bot_id,display_name,genre,persona_prompt) values ('contemporary_romance','Romance','Romance','x') on conflict do nothing;
insert into stories(user_id,title,genre,body) values ('00000000-0000-0000-0000-00000000000a','Lanterns','Romance','Chapter one.');
insert into novels(bot_id,title,status,story_id,user_id,genre) select 'contemporary_romance','Lanterns','approved',id,user_id,'Romance' from stories where title='Lanterns';
create temp table b as select gen_random_uuid() id, n from generate_series(1,2) n;
grant select on b to service_role, authenticated;
insert into bot_batches(batch_id,bot_id,start_chapter,end_chapter,chapters_written,status,review_state,working_state)
select b.id,'contemporary_romance',2,2,1,'reviewed','awaiting_approval',jsonb_build_object('stage','awaiting_approval','user_id',s.user_id,'story_id',s.id,'title','Lanterns','genre','Romance','description','','story_plan','{}'::jsonb,'expected_body','Chapter one.','versions',jsonb_build_array(jsonb_build_object('title','Lanterns','body',E'Chapter one.\n\nChapter two.')))
from b, stories s where s.title='Lanterns';
create temp table before as select (select to_jsonb(s) from stories s where title='Lanterns') s,(select count(*) from story_versions) v,(select jsonb_agg(to_jsonb(n)) from novels n) n,(select working_state from bot_batches where batch_id=(select id from b where n=1)) w;
set local role service_role;
select reject_story_bot_batch((select id from b where n=1));
reset role;
select pg_temp.ok((select status='blocked' and review_state='owner_rejected' and finished_at is not null from bot_batches where batch_id=(select id from b where n=1)),'the batch is marked rejected');
select pg_temp.ok((select working_state from bot_batches where batch_id=(select id from b where n=1))=(select w from before),'its text is kept');
select pg_temp.ok((select to_jsonb(s) from stories s where title='Lanterns')=(select s from before) and (select count(*) from story_versions)=(select v from before) and (select jsonb_agg(to_jsonb(n)) from novels n)=(select n from before),'the story, its versions and the book are untouched');
select pg_temp.fails('select reject_story_bot_batch('''||(select id from b where n=1)||''')','not waiting','rejecting twice');
select pg_temp.fails('select approve_story_bot_batch('''||(select id from b where n=1)||''')','not waiting','approving a rejected batch');
set local role service_role;
select approve_story_bot_batch((select id from b where n=2));
reset role;
select pg_temp.ok((select body=E'Chapter one.\n\nChapter two.' and not coalesce(published,false) from stories where title='Lanterns'),'after a rejection the next batch can still be approved, and it stays unpublished');
select pg_temp.fails('select reject_story_bot_batch('''||(select id from b where n=2)||''')','not waiting','rejecting an approved batch');
set local role authenticated;
select pg_temp.fails('select reject_story_bot_batch('''||(select id from b where n=1)||''')','permission denied','calling Reject around the server');
rollback;
