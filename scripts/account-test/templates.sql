\set ON_ERROR_STOP on
-- The story templates are the owner's. Everything here is rolled back, so the next test starts clean.
begin;
create function pg_temp.ok(b boolean, t text) returns void language plpgsql as $$ begin if b is not true then raise exception 'FAILED: %', t; end if; raise notice 'ok  %', t; end $$;
insert into auth.users(id,email) values ('00000000-0000-4000-8000-00000000000a','a@x'),('00000000-0000-4000-8000-00000000000c','owner@x');
insert into public.admins(user_id) values ('00000000-0000-4000-8000-00000000000c');
select pg_temp.ok((select count(*) from public.story_template)=2,'running the update twice still leaves two templates');
create temp table t_id as select id from public.story_template order by sort_order limit 1;grant select on t_id to authenticated, anon;
set local role authenticated; set local request.jwt.claim.sub='00000000-0000-4000-8000-00000000000a';
select pg_temp.ok((select count(*) from public.story_template)=0,'other people see no templates in the table');
do $$ begin perform public.admin_list_story_templates(); raise exception 'FAILED: a person could list the templates'; exception when raise_exception then if sqlerrm like 'FAILED%' then raise; end if; raise notice 'ok  other people cannot list the templates'; end $$;
do $$ begin perform public.admin_seed_story_from_template((select id from t_id)); raise exception 'FAILED: a person could start a template story'; exception when raise_exception then if sqlerrm like 'FAILED%' then raise; end if; raise notice 'ok  other people cannot start a story from one'; end $$;
do $$ begin insert into public.story_template(title) values ('x'); raise exception 'FAILED: a person could add a template'; exception when insufficient_privilege then raise notice 'ok  other people cannot add one'; end $$;
set local request.jwt.claim.sub='00000000-0000-4000-8000-00000000000c';
select pg_temp.ok((select count(*) from public.admin_list_story_templates())=2,'the owner sees both templates');
select public.admin_seed_story_from_template((select id from t_id));
select pg_temp.ok((select count(*)=1 and bool_and(not published) from public.stories where title='To Hell With Being a Hero'),'the owner gets a new private story');
select pg_temp.ok((select story_plan->>'plot' like '1. The Missing Brother (hours 1-10)%Ends on:%10. The Hero Who Earned His Name%' and story_plan->>'points' like '- %' from public.stories where title='To Hell With Being a Hero'),'its ten arcs are in the plot box');
rollback;
