-- Alerts on the owner's own phone: bots that stopped or ran out of money, sign-ins, new people, comments, new readers and a weekly recap. Safe to run twice. It changes no existing table.
-- Nobody but the server can read or change these tables. The timer only reads sign-ins, so it can never slow or stop one.
create table if not exists public.owner_alert_key (
  id smallint primary key default 1 check (id = 1),
  public_key text not null,
  private_jwk jsonb not null,
  created_at timestamptz not null default now()
);
create table if not exists public.owner_alert_phones (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);
create table if not exists public.owner_alert_state (
  id smallint primary key default 1 check (id = 1),
  seen_to timestamptz not null default now(),
  money_day date,
  recap_day date
);
insert into public.owner_alert_state (id) values (1) on conflict (id) do nothing;

alter table public.owner_alert_key enable row level security;
alter table public.owner_alert_phones enable row level security;
alter table public.owner_alert_state enable row level security;
revoke all on public.owner_alert_key, public.owner_alert_phones, public.owner_alert_state from public, anon, authenticated;
grant select, insert, update, delete on public.owner_alert_key, public.owner_alert_phones to service_role;

create or replace function public.owner_alert_tick() returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_was public.owner_alert_state;
  -- A few seconds behind, so nothing that is still being saved is missed.
  v_to timestamptz := now() - interval '10 seconds';
  v_from timestamptz;
  v_here timestamp := now() at time zone 'America/Regina';
  v_events jsonb;
  v_recap jsonb;
begin
  select * into v_was from public.owner_alert_state where id = 1 for update;
  if random() < 0.01 then
    delete from cron.job_run_details where jobid = (select jobid from cron.job where jobname = 'storyvs-owner-alerts') and end_time < now() - interval '2 days';
  end if;
  update public.owner_alert_state set seen_to = greatest(seen_to, v_to) where id = 1;
  -- Nothing piles up while no phone has alerts on.
  if not exists (select 1 from public.owner_alert_phones) then return 0; end if;
  v_from := v_was.seen_to;

  select coalesce(jsonb_agg(e), '[]'::jsonb) into v_events from (
    (select jsonb_build_object('kind', 'joined', 'id', p.id, 'name', left(p.name, 80)) as e
       from public.profiles p where p.created_at > v_from and p.created_at <= v_to limit 3)
    union all
    (select jsonb_build_object('kind', 'signin', 'id', x.user_id, 'name', left(p.name, 80))
       from (select distinct s.user_id from auth.sessions s where s.created_at > v_from and s.created_at <= v_to
               and not exists (select 1 from public.admins a where a.user_id = s.user_id)) x
       left join public.profiles p on p.id = x.user_id limit 5)
    union all
    (select jsonb_build_object('kind', 'comment', 'id', 'c' || c.id, 'name', left(c.author, 80), 'text', left(c.body, 200))
       from public.collaboration_comments c where c.created_at > v_from and c.created_at <= v_to
        and not exists (select 1 from public.admins a where a.user_id = c.user_id) limit 3)
    union all
    (select jsonb_build_object('kind', 'comment', 'id', 'p' || c.id, 'name', left(c.author, 80), 'text', left(c.title, 200))
       from public.collaboration_posts c where c.created_at > v_from and c.created_at <= v_to
        and not exists (select 1 from public.admins a where a.user_id = c.user_id) limit 3)
    union all
    (select jsonb_build_object('kind', 'comment', 'id', 'i' || c.id, 'name', left(c.author, 80), 'text', left(c.text, 200))
       from public.ideas c where c.created_at > v_from and c.created_at <= v_to
        and not exists (select 1 from public.admins a where a.user_id = c.user_id) limit 3)
    union all
    -- A person's first look at one of the owner's stories. It says which story, never who.
    (select jsonb_build_object('kind', 'reader', 'id', s.id, 'title', left(s.title, 120), 'count', count(*))
       from public.story_views v join public.stories s on s.id = v.story_id join public.admins o on o.user_id = s.user_id
      where v.viewed_at > v_from and v.viewed_at <= v_to and v.viewer is not null and v.viewer <> s.user_id
        and not exists (select 1 from public.story_views w where w.story_id = v.story_id and w.viewer = v.viewer and w.id < v.id)
      group by s.id, s.title limit 3)
    union all
    (select jsonb_build_object('kind', 'stopped', 'id', b.batch_id, 'title', left(b.working_state->>'title', 120), 'reason', left(b.blocked_reason, 300))
       from public.bot_batches b where b.status = 'blocked' and b.finished_at > v_from and b.finished_at <= v_to
        and coalesce(b.blocked_reason, '') not like 'Paused%' limit 3)
  ) q;

  -- Out of AI money: once a day, however many books are waiting.
  if v_was.money_day is distinct from v_here::date and exists (
    select 1 from public.bot_batches b where b.status = 'blocked' and b.finished_at > v_from and b.finished_at <= v_to and b.blocked_reason like 'Paused: %') then
    v_events := v_events || jsonb_build_object('kind', 'money', 'id', v_here::date);
    update public.owner_alert_state set money_day = v_here::date where id = 1;
  end if;

  -- The week in one line, on Monday at 8 in the morning.
  if extract(isodow from v_here) = 1 and extract(hour from v_here) between 8 and 11 and v_was.recap_day is distinct from v_here::date then
    select jsonb_build_object('kind', 'recap', 'id', v_here::date,
      'chapters', (select count(distinct (w.batch_id, w.chapter_number)) from public.bot_writing_store w where w.created_at > now() - interval '7 days' and w.chapter_number is not null),
      'joined', (select count(*) from public.profiles p where p.created_at > now() - interval '7 days'),
      'readers', (select count(distinct v.viewer) from public.story_views v join public.stories s on s.id = v.story_id where v.viewed_at > now() - interval '7 days' and v.viewer <> s.user_id),
      'comments', (select count(*) from public.collaboration_comments c where c.created_at > now() - interval '7 days' and not exists (select 1 from public.admins a where a.user_id = c.user_id))) into v_recap;
    v_events := v_events || v_recap;
    update public.owner_alert_state set recap_day = v_here::date where id = 1;
  end if;

  if jsonb_array_length(v_events) = 0 then return 0; end if;
  perform net.http_post(
    url := 'https://zneearpfdxhtongxzynd.supabase.co/functions/v1/story-bot',
    headers := jsonb_build_object('Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'bot_schedule_token')),
    body := jsonb_build_object('action', 'owner_events', 'events', v_events), timeout_milliseconds := 20000);
  return jsonb_array_length(v_events);
end $$;
revoke all on function public.owner_alert_tick() from public, anon, authenticated;

select cron.schedule('storyvs-owner-alerts', '* * * * *', 'select public.owner_alert_tick()');
