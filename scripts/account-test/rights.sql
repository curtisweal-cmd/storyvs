\set ON_ERROR_STOP on
create function pg_temp.ok(b boolean, t text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAILED: %', t; end if; raise notice 'ok  %', t; end $$;
insert into auth.users(id,email) values ('00000000-0000-4000-8000-00000000000a','a@x'),('00000000-0000-4000-8000-00000000000b','b@x'),('00000000-0000-4000-8000-00000000000c','owner@x');
insert into public.admins(user_id) values ('00000000-0000-4000-8000-00000000000c');
insert into public.stories(user_id,author_id,title,body,published,story_plan) values
 ('00000000-0000-4000-8000-00000000000a','Ann','Shared','first draft',true,'{"idea":"secret twist"}'),
 ('00000000-0000-4000-8000-00000000000a','Ann','Hidden','private words',false,'{}'),
 ('00000000-0000-4000-8000-00000000000b','Bob','Bob''s','bob words',false,'{}');
update public.stories set edited_body='final words' where title='Shared';
insert into public.story_views(story_id,viewer) select id,'00000000-0000-4000-8000-00000000000b' from public.stories where title='Shared';
insert into public.story_views(story_id,viewer) select id,'00000000-0000-4000-8000-00000000000a' from public.stories where title='Bob''s';
insert into public.ai_spend(provider,model,function_name) values ('c','m','story-cover:00000000-0000-4000-8000-00000000000a');
insert into public.ideas(user_id,author,text) values ('00000000-0000-4000-8000-00000000000a','Ann','an idea');
set role anon;
select pg_temp.ok((select count(*) from public.stories)=0,'a visitor cannot read the stories table');
select pg_temp.ok((select count(*)=1 and min(body)='final words' from public.sv_published_stories()),'a visitor reads the published story, as edited');
select pg_temp.ok((select to_jsonb(s)::text !~ 'first draft|secret twist|story_plan|original' from public.sv_published_stories() s),'its plan and first draft are not in the answer');
reset role; set role authenticated; set request.jwt.claim.sub='00000000-0000-4000-8000-00000000000b';
select pg_temp.ok((select count(*)=1 and min(title)='Bob''s' from public.stories),'a person reads only their own rows');
do $$ begin perform public.sv_forget_person('00000000-0000-4000-8000-00000000000a'); raise exception 'FAILED: a person could call sv_forget_person'; exception when insufficient_privilege then raise notice 'ok  a person cannot call sv_forget_person'; end $$;
set request.jwt.claim.sub='00000000-0000-4000-8000-00000000000a';
select pg_temp.ok((select count(*)=2 and bool_or(original_body='first draft') and bool_or(story_plan->>'idea'='secret twist') from public.stories),'the writer still has the plan and first draft');
with u as (update public.stories set description='x' where title='Shared' returning id) select pg_temp.ok((select count(*) from u)=1,'the writer can still save');
delete from public.stories where title='Hidden'; reset role;
select pg_temp.ok((select count(*) from public.deleted_stories)=1,'a deleted story is in the recovery bin');
set role service_role;
do $$ begin perform public.sv_forget_person('00000000-0000-4000-8000-00000000000c'); raise exception 'FAILED: the owner could be forgotten'; exception when raise_exception then if sqlerrm like 'FAILED%' then raise; end if; raise notice 'ok  the owner cannot be deleted'; end $$;
select public.sv_forget_person('00000000-0000-4000-8000-00000000000a'); reset role;
delete from auth.users where id='00000000-0000-4000-8000-00000000000a';
-- Look in every column of every table for the person who left.
do $$ declare r record; n bigint; begin
 for r in select c.table_name t from information_schema.tables c where c.table_schema='public' and c.table_type='BASE TABLE' loop
  execute format('select count(*) from public.%I x where x::text ~* %L',r.t,'00000000-0000-4000-8000-00000000000a|secret twist|private words|first draft|\mAnn\M') into n;
  if n>0 then raise exception 'FAILED: % still has % rows about them',r.t,n; end if;
 end loop; raise notice 'ok  nothing about the person is left in any table'; end $$;
select pg_temp.ok((select count(*) from public.stories)=1 and (select count(*) from public.story_views)=1,'other people''s stories and view counts stay');
