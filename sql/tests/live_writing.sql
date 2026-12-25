-- Run on a throwaway database made from test-copy/schema.sql plus sql/live/4-live-writing.sql (see scripts/live-writing-test/db.sh).
\set ON_ERROR_STOP on
begin;
create function pg_temp.ok(c boolean, what text) returns void language plpgsql as $$ begin if c is not true then raise exception 'FAILED: %', what; end if; raise notice 'ok  %', what; end $$;
create function pg_temp.fails(q text, want text, what text) returns void language plpgsql as $$ begin begin execute q; exception when others then if sqlerrm not ilike '%'||want||'%' then raise exception 'FAILED: % gave the wrong error: %', what, sqlerrm; end if; raise notice 'ok  %', what; return; end; raise exception 'FAILED: % was allowed', what; end $$;
create function pg_temp.lease(r uuid) returns uuid language sql as $$ update bot_runs set next_step_at = now() - interval '1 second', lease = null, lease_until = null where run_id = r; select lease from bot_live_claim(r) $$;
create function pg_temp.seq(r uuid) returns bigint language sql as $$ select owner_edit_seq from bot_runs where run_id = r $$;
create function pg_temp.sec(r uuid, n int) returns bot_sections language sql as $$ select * from bot_sections where run_id = r and position = n $$;
create function pg_temp.body(s bigint) returns text language sql as $$ select body from stories where id = s $$;
insert into auth.users(id) values ('00000000-0000-0000-0000-00000000000a'), ('00000000-0000-0000-0000-00000000000b');
create temp table t (story bigint, run uuid, l uuid, x text);
insert into stories(user_id, title, genre, body) values ('00000000-0000-0000-0000-00000000000a', 'Mine', 'Mystery', E'Before.\n\nChapter 1\n\nOne.\n\n\nChapter 2 — Two\n\nTwo.  ');
insert into t(story) select id from stories where title = 'Mine';
\set A '''00000000-0000-0000-0000-00000000000a'''
\set B '''00000000-0000-0000-0000-00000000000b'''
\set parts '''[{"position":0,"number":null,"gap":"","raw":"Before."},{"position":1,"number":1,"gap":"\\n\\n","raw":"Chapter 1\\n\\nOne."},{"position":2,"number":2,"gap":"\\n\\n\\n","raw":"Chapter 2 — Two\\n\\nTwo.  "}]'''
\set run '''{"title":"x","writer_a":"quill","writer_b":"onyx","planned_chapters":3,"words":2600,"paid_daily_cents":0}'''

select pg_temp.fails(format('select bot_live_start(%L,%s,(select body from stories where id=%2$s),%L,%L)', :A, story, replace(:parts,'One.','Oned.'), :run), 'split into chapters', 'pieces that do not join back exactly') from t;
select pg_temp.fails(format('select bot_live_start(%L,%s,(select body from stories where id=%2$s),%L,%L)', :B, story, :parts, :run), 'no longer there', 'starting on someone else''s story') from t;
select pg_temp.ok((select not active from cron.job where jobname='storyvs-live-writing'), 'the timer is off before anything starts');
update t set x = pg_temp.body(story);
update t set run = bot_live_start(:A, story, x, :parts::jsonb, :run::jsonb);
select pg_temp.ok((select active from cron.job where jobname='storyvs-live-writing'), 'starting turns the timer on');
select bot_live_rebuild(run) from t;
select pg_temp.ok(pg_temp.body(story) = x, 'import then rebuild gives back exactly the same story') from t;
select pg_temp.fails(format('select bot_live_start(%L,%s,%L,%L,%L)', :A, story, x, :parts, :run), 'already writing', 'a second open run') from t;

-- The normal Writing page.
select pg_temp.fails('update stories set body = ''old copy'', edited_body = ''old copy'' where id = '||story, 'Live writing', 'the normal Save button with an old copy') from t;
select pg_temp.fails('update stories set edited_body = ''old copy'' where id = '||story, 'Live writing', 'changing only the edited copy') from t;
select pg_temp.fails('update stories set published = true where id = '||story, 'before you publish', 'publishing during a run') from t;
update stories set description = 'New blurb', body = body where title = 'Mine';
select pg_temp.ok((select description = 'New blurb' from stories where title = 'Mine'), 'the blurb can still be changed');

-- Planning, writing and saving.
update t set l = pg_temp.lease(run);
select pg_temp.ok((select count(*) = 0 from bot_live_claim((select run from t))), 'a second worker cannot take the same run');
select pg_temp.ok(bot_live_plan(run, l, 0, '[{"number":3,"title":"Three","goal":"g","beats":"b"},{"number":4,"title":"Four","goal":"g","beats":"b"},{"number":5,"title":"Five","goal":"g","beats":"b"}]', null, null, null) = 'ok', 'the plan is saved') from t;
update t set l = pg_temp.lease(run);
select pg_temp.ok(bot_save_section((pg_temp.sec(run,3)).id, 0, gen_random_uuid(), 0, E'Chapter 3\n\nBot.', '{"writers":["quill"],"checker":"onyx","score":80}') = 'stale_lease', 'a late reply with an old lease is refused') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,3)).id, 0, l, 0, E'Chapter 3\n\nBot.', '{"writers":["quill","onyx"],"checker":"onyx","score":80}') = 'not_checked', 'a bot that wrote any part cannot be the checker') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,1)).id, 1, l, 0, 'X', '{"writers":["quill"],"checker":"onyx"}') = 'already_done', 'a finished chapter is not changed by a bot') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,3)).id, 0, l, 0, E'Chapter 3\n\nBot.', '{"writers":["quill"],"checker":"onyx","score":80}') = 'ok', 'a checked chapter is saved') from t;
select pg_temp.ok(pg_temp.body(story) = x || E'\n\nChapter 3\n\nBot.', 'it lands after the author''s words, which are unchanged') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,3)).id, 0, l, 0, E'Chapter 3\n\nBot.', '{"writers":["quill"],"checker":"onyx","score":80}') = 'stale_lease', 'the same chapter cannot be saved twice') from t;
select pg_temp.ok((select count(*) = 0 from story_versions), 'the author''s three saved versions are not used up');

-- The author opens the chapter being written, with a reply on its way.
update t set l = pg_temp.lease(run);
select bot_live_step(run, l, jsonb_build_object('step', jsonb_build_object('section_id', (pg_temp.sec(run,4)).id, 'raw', E'Chapter 4\n\nHalf a', 'writers', '["onyx"]'::jsonb))) from t;
update t set l = pg_temp.lease(run);
select pg_temp.fails(format('select owner_open_section(%L,%s)', :B, (pg_temp.sec(run,4)).id), 'no longer there', 'someone else opening a chapter') from t;
select pg_temp.ok((owner_open_section(:A, (pg_temp.sec(run,4)).id)).raw = E'Chapter 4\n\nHalf a', 'opening it hands over the draft so far') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,4)).id, 0, l, 0, 'late', '{"writers":["onyx"],"checker":"quill"}') = 'stale_lease', 'the reply on its way is refused') from t;
select pg_temp.ok((select not saved and raw = E'Chapter 4\n\nHalf a' from owner_save_section(:A, (pg_temp.sec(run,4)).id, 0, 'from another phone')), 'two phones: the older copy is refused and the newer one shown') from t;
select pg_temp.ok((select saved from owner_save_section(:A, (pg_temp.sec(run,4)).id, 1, E'Chapter 4\n\nMy own half')), 'the author saves') from t;
update t set l = pg_temp.lease(run);
select pg_temp.ok(bot_save_section((pg_temp.sec(run,4)).id, 2, l, 1, E'Chapter 4\n\nMy own half and more', '{"writers":["onyx"],"checker":"quill"}') = 'held', 'no bot save lands on an open chapter') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,5)).id, 0, l, 1, E'Chapter 5\n\nx', '{"writers":["onyx"],"checker":"quill"}') = 'previous_held', 'nor on the one straight after it') from t;
select pg_temp.ok(owner_release_section(:A, (pg_temp.sec(run,4)).id, false) = 'ok', 'Bots, finish it') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,4)).id, 1, l, 1, E'Chapter 4\n\nMy own half and more', '{"writers":["onyx"],"checker":"quill"}') = 'stale_version', 'an old version is refused') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,4)).id, 2, l, 0, E'Chapter 4\n\nMy own half and more', '{"writers":["onyx"],"checker":"quill"}') = 'edited', 'a draft from before an edit is checked again first') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,4)).id, 2, l, 1, E'Chapter 4\n\nMy new half and more', '{"writers":["onyx"],"checker":"quill"}') = 'owner_words', 'changing one of the author''s words is refused') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,4)).id, 2, l, 1, E'Chapter 4\n\nMy own half and more', '{"writers":["onyx"],"checker":"quill"}') = 'ok', 'going on from the last word is accepted') from t;

-- An older chapter is changed, later ones are marked, and only Fix later touches them.
select owner_open_section(:A, (pg_temp.sec(run,1)).id) from t;
select owner_save_section(:A, (pg_temp.sec(run,1)).id, 1, E'Chapter 1\n\nNew one.') from t;
select owner_release_section(:A, (pg_temp.sec(run,1)).id, true) from t;
update t set l = pg_temp.lease(run);
select pg_temp.ok(bot_live_summary(run, l, (pg_temp.sec(run,1)).id, 2, 's', 'c', array[1,3,4], false), 'the change is read') from t;
select pg_temp.ok((select array_agg(position order by position) = array[3,4] from bot_sections where flags ? 'may_not_match'), 'only later chapters are marked');
select pg_temp.ok(owner_fix_later(:A, run) = 1, 'chapters holding the author''s words are never sent to be fixed') from t;
select pg_temp.ok(bot_save_section((pg_temp.sec(run,3)).id, 1, l, 2, E'Chapter 3\n\nFixed.', '{"writers":["onyx"],"checker":"wren"}') = 'ok', 'a marked bot chapter is fixed') from t;
select pg_temp.ok((select written = 2 and status = 'on' from bot_runs), 'a fixed chapter is not counted twice');

-- Pause keeps a reply on its way, and Carry on continues.
update t set l = pg_temp.lease(run);
select pg_temp.ok(bot_live_control(:A, run, 'pause') = 'paused', 'Pause') from t;
select pg_temp.ok((select not active from cron.job where jobname='storyvs-live-writing'), 'Pause turns the timer off');
select pg_temp.ok(bot_save_section((pg_temp.sec(run,5)).id, 0, l, 2, E'Chapter 5\n\nx', '{"writers":["onyx"],"checker":"quill"}') = 'not_on', 'nothing new reaches the story while paused') from t;
select pg_temp.ok(bot_live_step(run, l, '{"step":{"stage":"save","raw":"kept"}}'), 'a reply on its way is taken in') from t;
select pg_temp.ok((select status = 'paused' and step->>'raw' = 'kept' from bot_runs), 'the draft is kept');
select pg_temp.fails(format('select bot_live_control(%L,%L,''stop'')', :B, run), 'no longer there', 'someone else stopping it') from t;
select bot_live_control(:A, run, 'carry_on') from t;
-- The last chapter ends the run and unlocks the story.
update t set l = pg_temp.lease(run);
select pg_temp.ok(bot_save_section((pg_temp.sec(run,5)).id, 0, l, 2, E'Chapter 5\n\nEnd.', '{"writers":["onyx"],"checker":"quill"}') = 'ended', 'the run stops at the chosen length') from t;
select pg_temp.ok(not (select active from cron.job where jobname='storyvs-live-writing') and (select published is not true from stories where title='Mine'), 'the timer is off and the story is still private');
update stories set body = body || ' more' where title = 'Mine';
select pg_temp.ok((select edited_body like '% more' from stories where title='Mine'), 'the story is back on the normal Writing page');

-- A new book, three marked chapters, and a deleted story.
update t set run = bot_live_start(:A, null, '', '[]', '{"title":"New","genre":"Fantasy","writer_a":"quill","writer_b":"onyx","planned_chapters":9,"words":2600,"paid_daily_cents":100}');
update t set story = (select story_id from bot_runs b where b.run_id = t.run), l = pg_temp.lease(run);
select bot_live_plan(run, l, 0, '[{"number":1,"title":"A","goal":"g","beats":"b"},{"number":2,"title":"B","goal":"g","beats":"b"},{"number":3,"title":"C","goal":"g","beats":"b"}]', '{}', 'Named', null) from t;
do $$ declare n int; r uuid := (select run from t); begin for n in 1..3 loop
  perform pg_temp.ok(bot_save_section((pg_temp.sec(r,n)).id, 0, pg_temp.lease(r), 0, 'Chapter '||n||E'\n\nw', '{"writers":["quill"],"checker":"onyx","needs_a_look":true}') = 'ok', 'marked chapter '||n||' is kept'); end loop; end $$;
select pg_temp.ok(pg_temp.body(story) = E'Chapter 1\n\nw\n\nChapter 2\n\nw\n\nChapter 3\n\nw' and (select title = 'Named' from stories s where s.id = story), 'a new book starts cleanly') from t;
select pg_temp.ok((select status = 'paused' and status_reason like '3 chapters%' from bot_runs r, t where r.run_id = t.run), 'three marked in a row pause the run');
delete from stories where id = (select story from t);
select pg_temp.ok((select status = 'ended' from bot_runs r, t where r.run_id = t.run), 'deleting the story ends the run');

-- Money.
insert into ai_spend(provider, model, function_name, cents) select 'gemini', 'g', 'x', 1 from generate_series(1, 1200);
select pg_temp.ok(ai_month_spend_cents() = 1200, 'the total is right past 1,000 rows');
select pg_temp.ok((select id is null and why = 'month' from ai_reserve_paid(60, 1259)), 'over the month''s limit is refused');
create temp table m as select * from ai_reserve_paid(60, 1260, 'live', 100);
select pg_temp.ok((select id is not null from m) and (select id is null from ai_reserve_paid(1, 1260)), 'the last cents go to one call only');
select pg_temp.ok((select why = 'day' from ai_reserve_paid(41, 9999, 'live', 100)), 'the daily limit counts calls on their way');
select ai_settle_paid((select id from m), 'gemini', 'g', 'story-bot-live:write', 1, 1, 50);
select pg_temp.ok((select count(*) = 0 from ai_reservations) and ai_month_spend_cents() = 1250, 'settling records the real cost');
select pg_temp.ok((select why = 'day' from ai_reserve_paid(51, 9999, 'live', 100)) and (select id is not null from ai_reserve_paid(50, 9999, 'live', 100)), 'and the day''s spend counts');

set local role authenticated;
select pg_temp.fails('select 1 from bot_runs', 'permission denied', 'reading runs around the server');
select pg_temp.fails('select 1 from bot_sections', 'permission denied', 'reading chapters around the server');
select pg_temp.fails('select bot_live_control(null,null,''stop'')', 'permission denied', 'calling the server''s functions from a browser');
rollback;
