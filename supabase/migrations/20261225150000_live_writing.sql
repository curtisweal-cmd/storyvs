-- Storyvs live writing: two bots take turns writing one private story, a chapter each. It is safe to run twice.
-- No story, saved version or chapter is changed. Nothing starts: the timer is made switched off, and the server's
-- own switch (BOT_LIVE_ENABLED) is off until the owner sets it.
begin;

-- 1. Paid AI: one place that adds up, reserves and settles, so two workers can never spend the same cents.
create table if not exists public.ai_reservations (
  id uuid primary key default gen_random_uuid(),
  cents numeric not null check (cents >= 0),
  feature text not null default 'bots',
  created_at timestamptz not null default now()
);
create index if not exists ai_spend_month_idx on public.ai_spend (month_bucket);
create index if not exists ai_spend_live_idx on public.ai_spend (created_at) where function_name like 'story-bot-live%';

create or replace function public.ai_month_spend_cents() returns numeric
language sql stable security definer set search_path to 'pg_catalog', 'public'
as $$ select coalesce(sum(cents), 0) from public.ai_spend
      where month_bucket >= date_trunc('month', now() at time zone 'utc')::date $$;

-- Null id means no: "spent" is this month's total and "why" says which limit was in the way.
create or replace function public.ai_reserve_paid(p_cents numeric, p_month_cap numeric, p_feature text default 'bots', p_day_cap numeric default null)
returns table (id uuid, spent numeric, why text)
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare v_month numeric; v_day numeric; v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('storyvs-paid-ai'));
  -- A call lasts at most a few minutes. A worker that died never settles, so its place is given back.
  delete from public.ai_reservations r where r.created_at < now() - interval '10 minutes';
  v_month := public.ai_month_spend_cents();
  if v_month + p_cents + (select coalesce(sum(r.cents), 0) from public.ai_reservations r) > p_month_cap then
    return query select null::uuid, v_month, 'month'::text; return;
  end if;
  if p_day_cap is not null then
    select coalesce(sum(s.cents), 0) into v_day from public.ai_spend s
     where s.function_name like 'story-bot-live%' and s.created_at >= date_trunc('day', now() at time zone 'utc') at time zone 'utc';
    if v_day + p_cents + (select coalesce(sum(r.cents), 0) from public.ai_reservations r where r.feature = p_feature) > p_day_cap then
      return query select null::uuid, v_month, 'day'::text; return;
    end if;
  end if;
  insert into public.ai_reservations (cents, feature) values (p_cents, p_feature) returning ai_reservations.id into v_id;
  return query select v_id, v_month, null::text;
end $$;

-- The spend row and the end of its reservation are one save. No provider means the call failed and cost nothing.
create or replace function public.ai_settle_paid(p_id uuid, p_provider text default null, p_model text default null,
  p_function text default null, p_input bigint default 0, p_output bigint default 0, p_cents numeric default 0) returns void
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
begin
  perform pg_advisory_xact_lock(hashtext('storyvs-paid-ai'));
  if p_provider is not null then
    insert into public.ai_spend (provider, model, function_name, input_tokens, output_tokens, cents)
    values (p_provider, p_model, p_function, p_input, p_output, p_cents);
  end if;
  delete from public.ai_reservations where id = p_id;
end $$;

-- 2. The run, its chapters and every saved copy of each chapter.
create table if not exists public.bot_runs (
  run_id uuid primary key default gen_random_uuid(),
  story_id bigint references public.stories(id) on delete set null,
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null default 'Untitled',
  status text not null default 'on' check (status in ('on', 'paused', 'waiting', 'ended')),
  status_reason text,
  writer_a text not null,
  writer_b text not null,
  planned_chapters integer not null check (planned_chapters between 1 and 100),
  words integer not null,
  wheel jsonb,
  facts jsonb not null default '{}',
  paid_daily_cents integer not null default 100 check (paid_daily_cents between 0 and 100),
  step jsonb,
  rest jsonb not null default '{}',
  lease uuid,
  lease_until timestamptz,
  next_step_at timestamptz not null default now(),
  busy_count integer not null default 0,
  written integer not null default 0,
  turn integer not null default 0,
  marked_in_a_row integer not null default 0,
  replan boolean not null default false,
  owner_edit_seq bigint not null default 0,
  created_at timestamptz not null default now(),
  ended_at timestamptz
);
create unique index if not exists bot_runs_one_open_per_person on public.bot_runs (user_id) where status <> 'ended';
create unique index if not exists bot_runs_one_open_per_story on public.bot_runs (story_id) where status <> 'ended';

create table if not exists public.bot_sections (
  id bigint generated always as identity primary key,
  run_id uuid not null references public.bot_runs(run_id) on delete cascade,
  story_id bigint not null references public.stories(id) on delete cascade,
  position integer not null check (position >= 0),
  number integer,
  title text not null default '',
  gap text not null default '',            -- the blank lines before this chapter, so the pieces join back exactly
  raw text not null default '',            -- heading and text
  version integer not null default 0,
  state text not null default 'planned' check (state in ('planned', 'writing', 'done')),
  held_at timestamptz,
  owner_touched boolean not null default false,
  counted boolean not null default false,  -- already one of the chapters the author asked for
  fix_asked boolean not null default false,
  goal text not null default '',
  beats text not null default '',
  writer_bots text[] not null default '{}',
  checker_bot text,
  score numeric,
  flags jsonb not null default '{}',
  summary text,
  summary_version integer,
  change_note text,
  updated_at timestamptz not null default now(),
  unique (run_id, position),
  check (checker_bot is null or not (checker_bot = any (writer_bots)))
);
create index if not exists bot_sections_story_idx on public.bot_sections (story_id);

create table if not exists public.bot_section_versions (
  section_id bigint not null references public.bot_sections(id) on delete cascade,
  version integer not null,
  raw text not null,
  editor text not null check (editor in ('import', 'owner', 'bot')),
  created_at timestamptz not null default now(),
  primary key (section_id, version)
);

-- The browser reaches none of this. Everything goes through the story-bot-live function.
do $$ declare t text; begin
  foreach t in array array['ai_reservations', 'bot_runs', 'bot_sections', 'bot_section_versions'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from public, anon, authenticated', t);
    execute format('grant select, insert, update, delete on table public.%I to service_role', t);
  end loop;
end $$;

-- 3. While a run is open, only the functions below may change that story's words, and nothing may publish it.
create or replace function public.sv_zz_guard_live_story() returns trigger
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
begin
  if (new.body is distinct from old.body or new.edited_body is distinct from old.edited_body)
     and current_setting('storyvs.live_save', true) is distinct from 'on'
     and exists (select 1 from public.bot_runs r where r.story_id = old.id and r.status <> 'ended') then
    raise exception 'The bots are writing this story. Open it on Live writing to edit it.' using errcode = 'P0001', hint = 'LIVE_RUN';
  end if;
  if new.published is true and old.published is not true
     and exists (select 1 from public.bot_runs r where r.story_id = old.id and r.status <> 'ended') then
    raise exception 'The bots are still writing this story. Stop them before you publish it.' using errcode = 'P0001', hint = 'LIVE_RUN';
  end if;
  return new;
end $$;
-- Named to run after sv_sync_story_versions, so it sees the words that are really about to be saved.
drop trigger if exists sv_zz_guard_live_story on public.stories;
create trigger sv_zz_guard_live_story before update on public.stories
  for each row execute function public.sv_zz_guard_live_story();

-- The timer is on only while a run is on or waiting.
create or replace function public.bot_live_timer() returns boolean
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare v_on boolean := exists (select 1 from public.bot_runs where status in ('on', 'waiting')); v_job bigint;
begin
  if to_regclass('cron.job') is null then return v_on; end if;
  execute 'select jobid from cron.job where jobname = $1' into v_job using 'storyvs-live-writing';
  if v_job is not null then execute 'select cron.alter_job(job_id := $1, active := $2)' using v_job, v_on; end if;
  return v_on;
end $$;

create or replace function public.sv_live_story_deleted() returns trigger
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
begin
  update public.bot_runs set status = 'ended', status_reason = 'The story was deleted.', lease = null, lease_until = null, ended_at = now()
   where story_id = old.id and status <> 'ended';
  if found then perform public.bot_live_timer(); end if;
  return old;
end $$;
drop trigger if exists sv_live_story_deleted on public.stories;
create trigger sv_live_story_deleted before delete on public.stories
  for each row execute function public.sv_live_story_deleted();

-- Puts the chapters back together into the story. Always called in the same save as the chapter.
create or replace function public.bot_live_rebuild(p_run uuid) returns void
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare v_story bigint; v_body text;
begin
  select story_id into v_story from public.bot_runs where run_id = p_run;
  select coalesce(string_agg(gap || raw, '' order by position), '') into v_body from public.bot_sections where run_id = p_run and raw <> '';
  perform set_config('storyvs.live_save', 'on', true);
  update public.stories set body = v_body, edited_body = v_body, updated_at = now() where id = v_story;
  perform set_config('storyvs.live_save', 'off', true);
end $$;

-- 4. Start. The pieces must join back into exactly the story that is saved, or nothing starts.
create or replace function public.bot_live_start(p_user uuid, p_story bigint, p_expected text, p_sections jsonb, p_run jsonb) returns uuid
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare v_story public.stories%rowtype; v_id bigint := p_story; v_run uuid; v_joined text;
begin
  if exists (select 1 from public.bot_runs where user_id = p_user and status <> 'ended') then
    raise exception 'The bots are already writing a story. Stop that one first.';
  end if;
  if p_story is null then
    insert into public.stories (user_id, title, genre, description, body, published, ai_generated, author_id, story_plan)
    values (p_user, p_run->>'title', p_run->>'genre', '', '', false, true, p_run->>'author', coalesce(p_run->'story_plan', '{}'))
    returning id into v_id;
  else
    select * into v_story from public.stories where id = p_story and user_id = p_user for update;
    if not found then raise exception 'That story is no longer there. Pick another one.'; end if;
    if v_story.published then raise exception 'That story is published. Hide it before the bots add to it.'; end if;
    if exists (select 1 from public.bot_batches b where b.status in ('running', 'reviewed') and (b.working_state->>'story_id') = p_story::text) then
      raise exception 'That story has a bot batch that is not finished. Decide on it first.';
    end if;
    if coalesce(v_story.edited_body, '') <> '' and v_story.edited_body is distinct from v_story.body then
      raise exception 'That story has two different copies saved. Open it on the Writing page and save it once, then start again.';
    end if;
    select coalesce(string_agg((x->>'gap') || (x->>'raw'), '' order by (x->>'position')::int), '') into v_joined from jsonb_array_elements(p_sections) x;
    if coalesce(v_story.body, '') is distinct from p_expected or v_joined is distinct from p_expected then
      raise exception 'The story could not be split into chapters without changing it, or it was saved a moment ago. Nothing was started.';
    end if;
  end if;
  insert into public.bot_runs (story_id, user_id, title, writer_a, writer_b, planned_chapters, words, wheel, facts, paid_daily_cents)
  values (v_id, p_user, coalesce(v_story.title, p_run->>'title'), p_run->>'writer_a', p_run->>'writer_b', (p_run->>'planned_chapters')::int,
          (p_run->>'words')::int, p_run->'wheel', coalesce(p_run->'facts', '{}'), (p_run->>'paid_daily_cents')::int)
  returning run_id into v_run;
  if p_story is not null then
    insert into public.bot_sections (run_id, story_id, position, number, title, gap, raw, version, state, owner_touched, counted)
    select v_run, v_id, (x->>'position')::int, (x->>'number')::int, coalesce(x->>'title', ''), x->>'gap', x->>'raw', 1, 'done', true, true
      from jsonb_array_elements(p_sections) x;
    insert into public.bot_section_versions (section_id, version, raw, editor)
    select id, 1, raw, 'import' from public.bot_sections where run_id = v_run;
  end if;
  perform public.bot_live_timer();
  return v_run;
end $$;

-- 5. One worker at a time for each run. A lease lasts 170 seconds; Supabase stops a worker at 150.
create or replace function public.bot_live_due() returns setof uuid
language sql stable security definer set search_path to 'pg_catalog', 'public'
as $$
  select r.run_id from public.bot_runs r
   where r.status in ('on', 'waiting') and r.next_step_at <= now() and (r.lease_until is null or r.lease_until < now())
   order by r.next_step_at limit 5
$$;
create or replace function public.bot_live_claim(p_run uuid) returns setof public.bot_runs
language sql security definer set search_path to 'pg_catalog', 'public'
as $$
  update public.bot_runs r set lease = gen_random_uuid(), lease_until = now() + interval '170 seconds', status = 'on',
         status_reason = case when r.status = 'waiting' then null else r.status_reason end
   where r.run_id = p_run and r.status in ('on', 'waiting') and r.next_step_at <= now() and (r.lease_until is null or r.lease_until < now())
  returning r.*
$$;

-- Saves a step and lets the run go. While paused, a reply that was on its way is still kept here as a draft.
-- A key left out of p_change keeps what it was.
create or replace function public.bot_live_step(p_run uuid, p_lease uuid, p_change jsonb) returns boolean
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
begin
  update public.bot_runs r set
    step = case when p_change ? 'step' then nullif(p_change->'step', 'null'::jsonb) else r.step end,
    rest = coalesce(p_change->'rest', r.rest),
    facts = coalesce(p_change->'facts', r.facts),
    title = coalesce(p_change->>'title', r.title),
    replan = coalesce((p_change->>'replan')::boolean, r.replan),
    busy_count = coalesce((p_change->>'busy_count')::int, 0),
    status = case when r.status = 'paused' then 'paused' else coalesce(p_change->>'status', r.status) end,
    status_reason = case when r.status = 'paused' then r.status_reason else p_change->>'status_reason' end,
    next_step_at = coalesce((p_change->>'next_step_at')::timestamptz, now()),
    lease = null, lease_until = null
   where r.run_id = p_run and r.lease = p_lease and r.status in ('on', 'paused');
  if not found then return false; end if;
  if p_change->>'status' = 'paused' then perform public.bot_live_timer(); end if;
  return true;
end $$;

-- The outline of the next chapters replaces the one before. Chapters that hold any words are never touched.
create or replace function public.bot_live_plan(p_run uuid, p_lease uuid, p_seq bigint, p_chapters jsonb, p_facts jsonb, p_title text, p_story_plan jsonb) returns text
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r public.bot_runs%rowtype; v_last int;
begin
  select * into r from public.bot_runs where run_id = p_run for update;
  if not found or r.lease is distinct from p_lease then return 'stale_lease'; end if;
  if r.status <> 'on' then return 'not_on'; end if;
  if r.owner_edit_seq <> p_seq then return 'edited'; end if;
  delete from public.bot_sections where run_id = p_run and state = 'planned' and raw = '' and held_at is null;
  select coalesce(max(position), 0) into v_last from public.bot_sections where run_id = p_run;
  insert into public.bot_sections (run_id, story_id, position, number, title, gap, goal, beats)
  select p_run, r.story_id, v_last + n, (x->>'number')::int, x->>'title', case when v_last + n > 1 or exists (select 1 from public.bot_sections where run_id = p_run) then E'\n\n' else '' end, x->>'goal', x->>'beats'
    from jsonb_array_elements(p_chapters) with ordinality t(x, n);
  update public.bot_runs set step = null, replan = false, busy_count = 0, facts = coalesce(p_facts, facts), title = coalesce(p_title, title),
         status_reason = null, next_step_at = now(), lease = null, lease_until = null where run_id = p_run;
  if p_title is not null or p_story_plan is not null then
    update public.stories set title = coalesce(p_title, title), story_plan = coalesce(p_story_plan, story_plan) where id = r.story_id;
  end if;
  return 'ok';
end $$;

-- What a chapter says in one line, and for an edit by the author, what they changed. Never touches the chapter's words.
create or replace function public.bot_live_summary(p_run uuid, p_lease uuid, p_section bigint, p_version int, p_summary text, p_change text, p_affects int[], p_replan boolean) returns boolean
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare v_number int;
begin
  perform 1 from public.bot_runs where run_id = p_run and lease = p_lease for update;
  if not found then return false; end if;
  update public.bot_sections set summary = p_summary, summary_version = p_version, change_note = coalesce(p_change, change_note)
   where id = p_section and run_id = p_run and version = p_version returning number into v_number;
  if not found then return false; end if;
  if cardinality(coalesce(p_affects, '{}')) > 0 then
    update public.bot_sections s set flags = s.flags || jsonb_build_object('may_not_match', v_number)
     where s.run_id = p_run and s.number = any (p_affects) and s.raw <> '' and s.position > (select position from public.bot_sections where id = p_section);
  end if;
  if p_replan then update public.bot_runs set replan = true where run_id = p_run; end if;
  return true;
end $$;

-- 6. The only way a bot's chapter reaches the story. Anything but 'ok' or 'ended' means nothing was written.
create or replace function public.bot_save_section(p_section bigint, p_expected_version int, p_lease uuid, p_seq bigint, p_raw text, p_meta jsonb) returns text
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r public.bot_runs%rowtype; s public.bot_sections%rowtype; v_run uuid; v_new boolean; v_writers text[]; v_marked boolean; v_end boolean; v_row int;
begin
  select run_id into v_run from public.bot_sections where id = p_section;
  -- The run is always locked before the chapter, here and in every function below, so two saves cannot wait on each other.
  select * into r from public.bot_runs where run_id = v_run for update;
  if not found or r.lease is null or r.lease is distinct from p_lease or r.lease_until < now() then return 'stale_lease'; end if;
  if r.status <> 'on' then return 'not_on'; end if;
  select * into s from public.bot_sections where id = p_section for update;
  if s.held_at is not null then return 'held'; end if;
  if s.version <> p_expected_version then return 'stale_version'; end if;
  if exists (select 1 from public.bot_sections b where b.run_id = v_run and b.held_at is not null
     and b.position = (select max(position) from public.bot_sections where run_id = v_run and position < s.position)) then return 'previous_held'; end if;
  if r.owner_edit_seq <> p_seq then return 'edited'; end if;
  if s.state = 'done' and not s.fix_asked then return 'already_done'; end if;
  if s.state = 'done' and s.owner_touched then return 'owner_words'; end if;
  if s.owner_touched and not starts_with(p_raw, s.raw) then return 'owner_words'; end if;
  if btrim(p_raw, E' \n\t') = '' then return 'empty'; end if;

  v_new := not s.counted;
  select array_agg(distinct w) into v_writers from (
    select jsonb_array_elements_text(p_meta->'writers') w union select unnest(s.writer_bots)) x;
  if coalesce(p_meta->>'checker', '') = '' or p_meta->>'checker' = any (v_writers) then return 'not_checked'; end if;
  v_marked := coalesce((p_meta->>'needs_a_look')::boolean, false);
  update public.bot_sections set raw = p_raw, version = s.version + 1, state = 'done', counted = true, fix_asked = false, writer_bots = v_writers,
         checker_bot = p_meta->>'checker', score = (p_meta->>'score')::numeric,
         flags = case when v_marked then jsonb_build_object('needs_a_look', true, 'why', left(coalesce(p_meta->>'why', ''), 600)) else '{}'::jsonb end, updated_at = now() where id = p_section;
  insert into public.bot_section_versions (section_id, version, raw, editor) values (p_section, s.version + 1, p_raw, 'bot');
  perform public.bot_live_rebuild(v_run);
  v_end := v_new and r.written + 1 >= r.planned_chapters;
  v_row := case when v_marked then r.marked_in_a_row + 1 else 0 end;
  update public.bot_runs set step = null, busy_count = 0, written = r.written + v_new::int, turn = r.turn + 1, marked_in_a_row = v_row,
         status = case when v_end then 'ended' when v_row >= coalesce((p_meta->>'max_marked')::int, 3) then 'paused' else 'on' end,
         status_reason = case when v_end then 'The book is finished.' when v_row >= coalesce((p_meta->>'max_marked')::int, 3) then
           v_row || ' chapters in a row need a look, so the bots stopped for you to read them.' end,
         ended_at = case when v_end then now() end, next_step_at = now(), lease = null, lease_until = null where run_id = v_run;
  perform public.bot_live_timer();
  return case when v_end then 'ended' else 'ok' end;
end $$;

-- 7. The author's side. A hold never runs out by itself.
create or replace function public.bot_live_own(p_user uuid, p_section bigint) returns public.bot_runs
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r public.bot_runs%rowtype;
begin
  select * into r from public.bot_runs where run_id = (select run_id from public.bot_sections where id = p_section) and user_id = p_user for update;
  if not found then raise exception 'That chapter is no longer there.'; end if;
  if r.status = 'ended' then raise exception 'The bots have finished with this story. Edit it on the Writing page.'; end if;
  return r;
end $$;

create or replace function public.owner_open_section(p_user uuid, p_section bigint) returns public.bot_sections
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r public.bot_runs%rowtype; s public.bot_sections%rowtype; v_draft text;
begin
  r := public.bot_live_own(p_user, p_section);
  select * into s from public.bot_sections where id = p_section for update;
  -- This is the chapter being written: the writer is stopped and the draft so far is handed over.
  if s.held_at is null and (r.step->>'section_id') = p_section::text then
    v_draft := r.step->>'raw';
    if coalesce(v_draft, '') <> '' and v_draft <> s.raw and s.state <> 'done' and (not s.owner_touched or starts_with(v_draft, s.raw)) then
      update public.bot_sections set raw = v_draft, version = version + 1, updated_at = now(),
             writer_bots = array(select distinct w from (select unnest(s.writer_bots) w union select jsonb_array_elements_text(coalesce(r.step->'writers', '[]'))) x),
             checker_bot = null where id = p_section returning * into s;
      insert into public.bot_section_versions (section_id, version, raw, editor) values (s.id, s.version, s.raw, 'bot');
    end if;
    if s.state = 'planned' then update public.bot_sections set state = 'writing' where id = p_section; end if;
    update public.bot_runs set step = null, lease = null, lease_until = null, next_step_at = now() where run_id = r.run_id;
    perform public.bot_live_rebuild(r.run_id);
  elsif s.state = 'planned' then
    raise exception 'That chapter has not been started yet.';
  end if;
  update public.bot_sections set held_at = coalesce(held_at, now()) where id = p_section returning * into s;
  return s;
end $$;

-- "saved" false means someone saved this chapter in between: the row returned is the newer copy and nothing was written.
create or replace function public.owner_save_section(p_user uuid, p_section bigint, p_expected_version int, p_raw text)
returns table (saved boolean, version int, raw text)
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r public.bot_runs%rowtype; s public.bot_sections%rowtype;
begin
  r := public.bot_live_own(p_user, p_section);
  select * into s from public.bot_sections b where b.id = p_section for update;
  if s.version <> p_expected_version then return query select false, s.version, s.raw; return; end if;
  if s.held_at is null then raise exception 'Tap Edit on this chapter first.'; end if;
  if btrim(p_raw, E' \n\t') = '' then raise exception 'The chapter is empty, so it was not saved.'; end if;
  if p_raw <> s.raw then
    update public.bot_sections b set raw = p_raw, version = s.version + 1, owner_touched = true, fix_asked = false, flags = '{}', updated_at = now() where b.id = p_section;
    insert into public.bot_section_versions (section_id, version, raw, editor) values (p_section, s.version + 1, p_raw, 'owner');
    update public.bot_runs set owner_edit_seq = owner_edit_seq + 1 where run_id = r.run_id;
    perform public.bot_live_rebuild(r.run_id);
    return query select true, s.version + 1, p_raw; return;
  end if;
  return query select true, s.version, s.raw;
end $$;

create or replace function public.owner_release_section(p_user uuid, p_section bigint, p_finished boolean) returns text
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r public.bot_runs%rowtype; s public.bot_sections%rowtype; v_new boolean; v_end boolean;
begin
  r := public.bot_live_own(p_user, p_section);
  select * into s from public.bot_sections where id = p_section for update;
  if p_finished and s.raw = '' then raise exception 'The chapter is empty. Tap "Bots, finish it" instead.'; end if;
  v_new := p_finished and not s.counted;
  update public.bot_sections set held_at = null, state = case when p_finished then 'done' else 'writing' end, counted = counted or p_finished where id = p_section;
  v_end := v_new and r.written + 1 >= r.planned_chapters;
  update public.bot_runs set written = written + v_new::int, turn = turn + v_new::int, next_step_at = least(next_step_at, now()),
         status = case when v_end then 'ended' else status end, status_reason = case when v_end then 'The book is finished.' else status_reason end,
         ended_at = case when v_end then now() end, lease = case when v_end then null else lease end where run_id = r.run_id;
  perform public.bot_live_timer();
  return case when v_end then 'ended' else 'ok' end;
end $$;

-- "Fix later chapters": only the marked ones, and never one the author has saved words in.
create or replace function public.owner_fix_later(p_user uuid, p_run uuid) returns integer
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare n integer;
begin
  perform 1 from public.bot_runs where run_id = p_run and user_id = p_user and status <> 'ended' for update;
  if not found then raise exception 'The bots have finished with this story.'; end if;
  update public.bot_sections set fix_asked = true where run_id = p_run and flags ? 'may_not_match' and state = 'done' and not owner_touched;
  get diagnostics n = row_count;
  if n > 0 then update public.bot_runs set next_step_at = now() where run_id = p_run; end if;
  return n;
end $$;

create or replace function public.bot_live_control(p_user uuid, p_run uuid, p_action text) returns text
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare r public.bot_runs%rowtype;
begin
  select * into r from public.bot_runs where run_id = p_run and user_id = p_user for update;
  if not found then raise exception 'That run is no longer there.'; end if;
  if r.status = 'ended' then return 'ended'; end if;
  if p_action = 'pause' then
    update public.bot_runs set status = 'paused', status_reason = 'Paused by you.' where run_id = p_run;
  elsif p_action = 'carry_on' then
    update public.bot_runs set status = 'on', status_reason = null, rest = '{}', busy_count = 0, marked_in_a_row = 0, next_step_at = now() where run_id = p_run;
  elsif p_action = 'stop' then
    update public.bot_runs set status = 'ended', status_reason = 'Stopped by you.', lease = null, lease_until = null, ended_at = now() where run_id = p_run;
    update public.bot_sections set held_at = null where run_id = p_run;
  else raise exception 'Unknown action.';
  end if;
  perform public.bot_live_timer();
  return (select status from public.bot_runs where run_id = p_run);
end $$;

-- 8. The timer: every 30 seconds while a run is on, and made switched off. It calls the server only when a step is due.
create or replace function public.bot_live_tick() returns integer
language plpgsql security definer set search_path to 'pg_catalog', 'public'
as $$
declare v_run uuid; n integer := 0;
begin
  for v_run in select public.bot_live_due() loop
    perform net.http_post(
      url := 'https://zneearpfdxhtongxzynd.supabase.co/functions/v1/story-bot-live',
      headers := jsonb_build_object('Content-Type', 'application/json',
        'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'bot_schedule_token')),
      body := jsonb_build_object('action', 'tick', 'run_id', v_run), timeout_milliseconds := 10000);
    n := n + 1;
  end loop;
  -- Supabase keeps a line for every time a timer runs and never clears them.
  if random() < 0.01 then
    delete from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'storyvs-live-writing') and end_time < now() - interval '7 days';
  end if;
  return n;
end $$;
do $$ begin
  if not exists (select 1 from cron.job where jobname = 'storyvs-live-writing') then
    perform cron.alter_job(job_id := cron.schedule('storyvs-live-writing', '30 seconds', 'select public.bot_live_tick()'), active := false);
  end if;
end $$;

-- 9. Only the server may call any of these.
do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'public'::regnamespace and p.proname in
    ('ai_month_spend_cents', 'ai_reserve_paid', 'ai_settle_paid', 'sv_zz_guard_live_story', 'sv_live_story_deleted', 'bot_live_timer', 'bot_live_rebuild',
     'bot_live_start', 'bot_live_due', 'bot_live_claim', 'bot_live_step', 'bot_live_plan', 'bot_live_summary', 'bot_save_section', 'bot_live_own',
     'owner_open_section', 'owner_save_section', 'owner_release_section', 'owner_fix_later', 'bot_live_control', 'bot_live_tick') loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

notify pgrst, 'reload schema';
commit;

-- What you should see: true, true, 0.
select to_regclass('public.bot_runs') is not null as live_writing_tables_on,
       (select not active from cron.job where jobname = 'storyvs-live-writing') as timer_is_off,
       (select count(*) from public.bot_runs where status <> 'ended') as open_runs;
