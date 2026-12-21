-- StoryVerse six-hourly bot schedule.
--
-- Run this AFTER the functions are deployed and BOT_SCHEDULE_TOKEN is set as a
-- Supabase secret, or the job will call an endpoint that cannot authenticate it.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- The schedule token is read from database settings at call time, so it is not
-- written into this file. Set it once with:
--   alter database postgres set app.schedule_token = '<your BOT_SCHEDULE_TOKEN value>';
-- then reconnect, or set it in the dashboard under Database -> Settings.

select cron.unschedule('storyverse-bots-six-hourly')
where exists (select 1 from cron.job where jobname = 'storyverse-bots-six-hourly');

select cron.schedule(
  'storyverse-bots-six-hourly',
  '0 */6 * * *',
  $$
  select net.http_post(
    url := 'https://zneearpfdxhtongxzynd.supabase.co/functions/v1/story-bot',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce(current_setting('app.schedule_token', true), '')
    ),
    body := jsonb_build_object('bot', case when extract(hour from now()) < 12 then 'dark-fantasy' else 'romance' end),
    timeout_milliseconds := 120000
  );
  $$
);

-- Alternating bots: the 00:00 and 06:00 runs take dark fantasy, the 12:00 and
-- 18:00 runs take romance. If you would rather run BOTH bots every six hours,
-- replace the single job above with two jobs, one per bot, passing an explicit
-- bot value in the body.
