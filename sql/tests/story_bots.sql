-- Run on a throwaway database made from test-copy/schema.sql plus sql/live/3-story-bots.sql.
\set ON_ERROR_STOP on
begin;
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.fails(q text, want text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then if sqlerrm not ilike '%'||want||'%' then raise exception 'FAILED: % gave the wrong error: %', what, sqlerrm; end if; raise notice 'ok  %', what; return; end; raise exception 'FAILED: % was allowed', what; end $$;
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000000a');
insert into bot_config(bot_id,display_name,genre,persona_prompt) values ('contemporary_romance','Romance','Romance','x') on conflict do nothing;
create temp table b as select gen_random_uuid() id;
grant select on b to service_role, authenticated;

set local role service_role;
insert into bot_batches(batch_id,bot_id,start_chapter,end_chapter,status,review_state,working_state)
select id,'contemporary_romance',1,1,'running','pending','{"title":"Lanterns","start_number":1,"draft":"A draft in progress."}' from b;
select pg_temp.ok((select count(*)=1 from bot_writing_store where body='A draft in progress.' and kind='unapproved_draft'),'the server fills the spare copy');
select pg_temp.fails('update bot_batches set status=''published'' where batch_id='''||(select id from b)||'''','no chapters','publishing an empty batch');
update bot_batches set chapters_written=1,status='reviewed',review_state='awaiting_approval',working_state=jsonb_build_object('stage','awaiting_approval','user_id','00000000-0000-0000-0000-00000000000a','title','Lanterns','genre','Mystery','description','','story_plan','{}'::jsonb,'planned_chapters',12,'finished',false,'chapter_writers','{"1":"wren"}'::jsonb,'review_summary','{"a":1}'::jsonb,'versions',jsonb_build_array(jsonb_build_object('title','Lanterns','body','Chapter 1 — A. Words.')));
insert into bot_checks(user_id,batch_id,kind,writer,checker,score,created_at) select '00000000-0000-0000-0000-00000000000a',id,'chapter','wren','sable',80,now()-make_interval(days=>d) from b, unnest(array[1,31]) d;
select approve_story_bot_batch((select id from b));
insert into bot_writers(id,dropped) values ('quill',true) on conflict (id) do update set dropped=true;
reset role;
select pg_temp.ok((select working_state='{"chapter_writers":{"1":"wren"}}' from bot_batches),'approving keeps who wrote each chapter and nothing else');
select pg_temp.ok((select published is not true and genre='Mystery' from stories where title='Lanterns'),'the approved story is not published');
select pg_temp.ok((select genre_locked_at is not null and genre='Mystery' from novels where title='Lanterns'),'approving locks the genre');
select pg_temp.fails('update novels set genre=''Horror'' where title=''Lanterns''','locked to Mystery','changing the genre mid-book');
update novels set status='approved' where title='Lanterns';
update novels set abandoned=true where title='Lanterns';
update novels set genre='Horror' where title='Lanterns';
select pg_temp.ok((select genre='Horror' from novels where title='Lanterns'),'the genre may change once the book is finished');
insert into novels(bot_id,title,status,genre) values ('contemporary_romance','Not begun','draft','Romance');
update novels set genre='Fantasy' where title='Not begun';
select pg_temp.ok((select genre_locked_at is null from novels where title='Not begun'),'a book with nothing approved is not locked');
update bot_batches set status='reviewed',finished_at=now()-interval '31 days',working_state='{"review_summary":{"a":1},"versions":[1]}';
select sv_clear_old_bot_checks();
select pg_temp.ok((select count(*)=1 from bot_checks),'checks go after 30 days');
select pg_temp.ok((select working_state='{"versions":[1]}' from bot_batches),'old findings go and the chapters stay');
set local role authenticated;
select pg_temp.fails('select 1 from bot_checks','permission denied','reading checks around the server');
select pg_temp.fails('select 1 from bot_writers','permission denied','reading the bots around the server');
rollback;
