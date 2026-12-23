-- StoryVerse three-hourly bot schedule.
--
-- Run this AFTER the functions are deployed and BOT_SCHEDULE_TOKEN is set as a
-- Supabase secret, or the job will call an endpoint that cannot authenticate it.
--
-- READ THIS BEFORE RUNNING.
--
-- Authentication mechanism. This project reads the schedule token from Supabase
-- Vault, NOT from a database setting. The live configuration is:
--
--   Vault secret  bot_schedule_token   present
--   app.schedule_token                 NOT configured
--
-- An earlier version of this file used current_setting('app.schedule_token'),
-- which would have sent an empty bearer token and made the bot answer 401. The
-- Vault lookup is kept below. If your project does not have the Vault secret,
-- create it as bot_schedule_token before running this file.
--
-- Job names. Two jobs were running in production that this file did not know
-- about, created outside it:
--
--   job 4  story-bot-dark-fantasy-every-3h   body: {"bot":"dark_fantasy"}
--   job 5  story-bot-romance-every-3h        body: {"bot":"contemporary_romance"}
--
-- Neither name matched the three this file previously unscheduled, so running it
-- would have created two new jobs and left those two running: four jobs firing,
-- two sending identifiers the deployed code does not recognise. The fallback in
-- story-bot is focused on the romance id, so "contemporary_romance" resolves to
-- dark-fantasy and the romance job was writing dark fantasy. Both live names are
-- unscheduled below.
--
-- If you find any further job calling story-bot, add its name here before running
-- this file, or it will survive the re-run. Find them with:
--
--   select jobid, jobname, schedule, active, command
--   from cron.job
--   where command ilike '%story-bot%';

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Remove every known previous version of these jobs, so re-running this file is
-- safe and leaves exactly two jobs behind.
select cron.unschedule('storyverse-bots-six-hourly')
where exists (select 1 from cron.job where jobname = 'storyverse-bots-six-hourly');

select cron.unschedule('storyverse-bot-dark-fantasy-three-hourly')
where exists (select 1 from cron.job where jobname = 'storyverse-bot-dark-fantasy-three-hourly');

select cron.unschedule('storyverse-bot-romance-three-hourly')
where exists (select 1 from cron.job where jobname = 'storyverse-bot-romance-three-hourly');

-- The two jobs actually running in production as of December 2026.
select cron.unschedule('story-bot-dark-fantasy-every-3h')
where exists (select 1 from cron.job where jobname = 'story-bot-dark-fantasy-every-3h');

select cron.unschedule('story-bot-romance-every-3h')
where exists (select 1 from cron.job where jobname = 'story-bot-romance-every-3h');

-- Each job is offset by a few minutes from the other, so two runs do not open
-- batches at the same instant. They would not collide anyway (the batch key is
-- per bot), but staggering keeps the AI ledger readable.

select cron.schedule(
  'storyverse-bot-dark-fantasy-three-hourly',
  '0 */3 * * *',
  $$
  select net.http_post(
    url := 'https://zneearpfdxhtongxzynd.supabase.co/functions/v1/story-bot',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'bot_schedule_token')
    ),
    body := jsonb_build_object('bot', 'dark-fantasy'),
    timeout_milliseconds := 300000
  );
  $$
);

select cron.schedule(
  'storyverse-bot-romance-three-hourly',
  '15 */3 * * *',
  $$
  select net.http_post(
    url := 'https://zneearpfdxhtongxzynd.supabase.co/functions/v1/story-bot',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'bot_schedule_token')
    ),
    body := jsonb_build_object('bot', 'romance'),
    timeout_milliseconds := 300000
  );
  $$
);

-- The timeout is five minutes (300000 ms) because a run makes roughly a dozen
-- provider calls: one plan, three chapters, up to six bounded rewrites, two
-- batch reviews and any improvement passes. A shorter timeout would cut a
-- healthy run off partway, which parks its batch and looks like a failure
-- without being one.

-- Verify afterwards that exactly two jobs remain, with the correct payloads:
--
--   select jobid, jobname, schedule, active, command
--   from cron.job
--   where command ilike '%story-bot%';
--
-- Both rows should carry 'dark-fantasy' and 'romance' - with hyphens, not
-- underscores. A row still showing an underscore payload means a job survived
-- the unschedule above and must be removed by name.

-- ------------------------------------------------------------------ budget
-- Eight runs per bot per day is a real cost. Before enabling, check what three
-- hours actually costs at current prices:
--
--   select bot_id, count(*), round(sum(cost_cents_actual) / 100, 2) as dollars
--   from public.bot_batches
--   where started_at >= now() - interval '7 days'
--   group by bot_id;
--
-- If that weekly figure times four exceeds $30, either lower the cadence or set
-- BOT_MONTHLY_BUDGET_CENTS to a figure you are willing to spend. The budget guard
-- pauses the bots rather than overshooting, so the ceiling holds either way —
-- but a ceiling that pauses the bots on day 10 is worth knowing about in advance.
