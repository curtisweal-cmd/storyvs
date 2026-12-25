# StoryVerse bot system - deployment

This branch fixes the automated writing pipeline. Nothing here is live until the
steps below are run **after** merging to `main`.

## What changed in this branch

| Fix | Where |
|---|---|
| Publishing is gated on review | `sv_publish_story_if_approved()` + `sv_story_publish_gate()` |
| A failed review is a recorded state, not a silent skip | `reviewed_at`, `review_error`, `review_score` on `story_chapters` |
| Chapters are validated for length and rewritten when short | `story-bot/index.ts`, bounded by `BOT_MAX_REWRITES` |
| Both bots run independently every three hours | `supabase/schedule.sql`, two jobs |
| Novels are continued instead of restarted | `story-bot/index.ts` continuation block |
| Retries cannot duplicate chapters | `bot_batches.idempotency_key` (unique) |
| Second-bot review, then a Gemini creative director pass | `story-review/index.ts`, `kind=continuity` / `creative-director` |
| Daily 6,000-word progress per bot | view `sv_bot_daily_progress` |
| Which bot wrote, reviewed and approved each chapter | view `sv_chapter_provenance` |
| Chapter bodies are archived before any overwrite | trigger `sv_archive_chapter_version_trg` |

## What was already built, and is unchanged

The spend ledger (`ai_spend`), the month ceiling (`BOT_MONTHLY_BUDGET_CENTS`,
default 3000 = $30), `assertBudget()` before every provider call, `bot_batches`,
`novels`, and per-chapter version rows on first write were all already in place.
This branch adds **reservation-based** budget checking so parallel calls in one
batch cannot collectively overshoot, but the ledger itself is unchanged.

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

Optional tuning:

| Name | Default | Meaning |
|---|---|---|
| `AI_MODEL` / `GEMINI_MODEL` | `gemini-3.8-flash` | The model used for review passes |
| `AI_ORDER` | `groq,openrouter,mistral,gemini` | Writer provider order; Gemini stays last |
| `BOT_MONTHLY_BUDGET_CENTS` | `3000` | The $30 ceiling |
| `BOT_MIN_CHAPTER_WORDS` | `1500` | Below this, a chapter is rewritten |
| `BOT_TARGET_CHAPTER_WORDS` | `1800` | What the writer is asked for |
| `GOOGLE_PAID_PLAN` | off | `yes` once billing is on at Google. Until then no text is sent to Gemini. With it on, Gemini writes and repairs the chapters and the free bots plan |
| `CLOUDFLARE_PAID_PLAN` | on | The $5 Workers Paid plan has been on at Cloudflare since 25 December 2026. Set `no` if it is ever cancelled. While it is on, DeepSeek V4.1 Flash writes and repairs first, with GLM-5.3 as its backup, both on Cloudflare, every Cloudflare call counts against the limits at its price, and the $5 comes out of the monthly ceiling |
| `BOT_DAILY_BUDGET_CENTS` | `100` | Most paid AI in one UTC day |
| `BOT_NOVEL_LENGTH_CHAPTERS` | `12` | Chapters before a novel is finished |
| `BOT_ABANDON_AFTER_HOURS` | `72` | A novel untouched this long is not continued |

## Schedule

The bot endpoint authenticates itself with `BOT_SCHEDULE_TOKEN`, so it is called
by `pg_cron` rather than by a signed-in user. Set the token where the database can
read it, then apply `supabase/schedule.sql`:

```sql
alter database postgres set app.schedule_token = '<your BOT_SCHEDULE_TOKEN value>';
```

Requires `pg_cron` and `pg_net`, enabled from **Database -> Extensions**.

Both bots now run every three hours on separate jobs, and the two jobs are offset
fifteen minutes apart. The old six-hourly alternating job is unscheduled by the
same file, so applying it twice is safe.

## Read this before enabling the schedule

The cadence change is a four-fold increase in runs per bot. Eight runs per bot
per day, each writing three chapters with several review passes, is a different
cost profile from the one the ledger was sized for. Check it first:

```sql
select bot_id, count(*) as batches, round(sum(cost_cents_actual) / 100, 2) as dollars
from public.bot_batches
where scheduled_for >= now() - interval '7 days'
group by bot_id;
```

If four times that weekly figure exceeds $30, either lower the cadence or raise
`BOT_MONTHLY_BUDGET_CENTS` deliberately. The guard pauses the bots rather than
overshooting, but a guard that fires on day 10 of the month is worth knowing
about in advance rather than discovering.

## Verify before trusting the schedule

Invoke `story-bot` once by hand from the dashboard, then:

```sql
select s.title, c.chapter_number, c.word_count, c.bot_id, c.approved, c.review_error
from stories s
join story_chapters c on c.story_id = s.id
where s.ai_generated is true
order by s.created_at desc, c.chapter_number
limit 6;
```

Then confirm the gate behaved:

```sql
select status, review_state, blocked_reason, chapters_written, chapters_approved
from public.bot_batches
order by scheduled_for desc
limit 5;
```

A batch that could not be published should show `status = 'blocked'` with a
reason, **not** `published`. Three chapter rows all with `approved = true` and a
`story_chapters.published` story means the pipeline works end to end.

Provenance:

```sql
select * from public.sv_chapter_provenance order by chapter_id desc limit 10;
select * from public.sv_bot_daily_progress order by day desc;
```

Spend:

```sql
select provider, count(*), round(sum(cents), 2) as cents
from ai_spend
where month_bucket = date_trunc('month', now())::date
group by provider;
```

## Known gaps in this branch

- **`novels` and `bot_batches` may already exist on the hosted project with
  different columns.** `create table if not exists` leaves such a table alone, so
  the bot can expect a column that is not there. The migration adds the columns it
  needs with `add column if not exists`, which is safe either way, but **check the
  live tables before enabling the schedule.** This is still the most likely first
  failure.
- **The `admins` table shape was never confirmed.** `story-bot` probes it and
  reports the columns it finds rather than assuming `user_id`.
- **The second-bot review crosses genres on purpose.** The romance bot reviews
  dark fantasy batches and the reverse. That is what "the other writing bot"
  means, and it is a deliberate choice, not an accident: a reader new to the genre
  catches things the genre's own bot would not. If you would rather each bot
  reviewed its own work, set the partner to the same id in `REVIEW_PARTNER`.
- **The continuity and creative-director passes run on the free provider chain.**
  Only the plan and chapter passes are pinned to Gemini, because those are the
  ones whose approval the pipeline records as Gemini's. If you want Gemini on
  all four, move `"continuity"` into `GEMINI_KINDS` in `story-review/index.ts`
  and expect the spend to rise.
- **Library rendering for bot novels has not been tested.**
- **Cost estimates use published list prices and are approximate;** the ledger is
  the control, not the invoice. Compare against Google's billing page after the
  first week.
