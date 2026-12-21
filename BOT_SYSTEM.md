# StoryVerse bot system - deployment

This branch adds the automated writing system. Nothing here is live until the steps
below are run **after** merging to `main`.

## What was added

| File | Purpose |
|---|---|
| `supabase/functions/_shared/ai.ts` | Provider chain, cost accounting, `$30` month ceiling |
| `supabase/functions/story-bot/index.ts` | Dark fantasy and romance bots. Plans, writes 3 chapters, reviews, saves |
| `supabase/functions/story-review/index.ts` | Reviewer. Structured findings for a plan or a chapter |
| `supabase/migrations/202612210001_bot_system.sql` | `ai_spend` ledger, `novels`, `bot_batches`, chapter bot columns |
| `supabase/schedule.sql` | The `pg_cron` job (apply after deploying) |
| `supabase/config.toml` | Explicit `verify_jwt` for the bot functions |

## Deploy

```sh
supabase login
supabase link --project-ref zneearpfdxhtongxzynd
supabase db push
supabase functions deploy story-bot
supabase functions deploy story-review
```

## Secrets required

Set in **Project Settings -> Edge Functions -> Secrets**:

| Name | Value |
|---|---|
| `GEMINI_API_KEY` | From https://aistudio.google.com/apikey |
| `BOT_SCHEDULE_TOKEN` | A long random string. Generate at https://1password.com/password-generator |

Optional: `AI_MODEL` (default `gemini-3.8-flash`), `AI_ORDER`, `BOT_MONTHLY_BUDGET_CENTS`
(default `3000` = `$30`).

## Schedule

The bot endpoint authenticates itself with `BOT_SCHEDULE_TOKEN`, so it is called
by `pg_cron` rather than by a signed-in user. Set the token where the database can
read it, then apply `supabase/schedule.sql`:

```sql
alter database postgres set app.schedule_token = '<your BOT_SCHEDULE_TOKEN value>';
```

Requires `pg_cron` and `pg_net`, enabled from **Database -> Extensions**.

## Verify before trusting the schedule

Invoke `story-bot` once by hand from the dashboard, then:

```sql
select s.title, c.chapter_number, length(c.body) as chars, c.bot_id, c.approved
from stories s
join story_chapters c on c.story_id = s.id
where s.ai_generated is true
order by s.created_at desc
limit 6;
```

Three rows per novel means the pipeline works end to end. Then check the Library.

## Spend

```sql
select provider, count(*), round(sum(cents), 2) as cents
from ai_spend
where month_bucket = date_trunc('month', now())::date
group by provider;
```

## Known gaps in this branch

- `novels` and `bot_batches` were previously live-only. The migration defines them,
  but if the live tables already exist with **different columns**, `create table if
  not exists` will leave them alone and the bot may expect a column that is not there.
  Check both before enabling the schedule. This is the most likely first failure.
- The `admins` table shape was never confirmed. `story-bot` probes it and reports the
  columns it finds rather than assuming `user_id`.
- The reviewer approves its own output at score >= 70. A human can override; nothing
  is lost, because drafts are kept in `story_chapter_versions`.
- Library rendering for bot novels has not been tested.
- Cost estimates use published list prices and are approximate; the ledger is the
  control, not the invoice. Compare against Google's billing page after the first week.
