# Phase 3: story bots

Started 24 December 2026. Curt confirmed the whole list the same day. Limits: nothing is published without Curt, the bots' timers and automatic writing stay off, paid Gemini stays within $30 a month, and only Curt starts "Update the live database".

| Step | State |
|---|---|
| 1. Story picker, carry on, Young Adult by default | Live (PR 105) |
| 2. Romance batch that stopped after 1 of 3 chapters | Its story was changed afterwards, so it can never be added. The database update copies its chapter to `bot_writing_store` and sets it aside |
| 3. One full batch, then Approve and Reject on real batches | Curt starts it on Admin, Bots. Only the owner's sign-in can |
| 4. Genre lock and empty-batch guard | `sql/live/3-story-bots.sql`. The four old published rows with no chapters are left as they are |
| 5. Old series writer | Its summary and style live in `_shared/series.ts` and go into ordinary batches. `story-series` answers 410 |
| 6. Spare copy of bot writing | Same database file: the server may now fill `bot_writing_store`, and older batches are copied in |
| 7. Bot decisions | Below |

## How the bots work now

- **Seven free writers and two reserves** (`_shared/writers.ts`), on Groq, Cloudflare and OpenRouter. The file says why each service was picked and when its terms were read. Read them again before adding one. Google's free tier trains on what it is sent, so it is never used.
- **One bot leads a batch** and the lead rotates. A bot never checks its own chapter. Paid Gemini is the backup for chapters, and goes first for the plan and the final read.
- **1, 3, 5 or 10 chapters** of about 2,200 to 5,000 words. A new book can have a genre and a reading age; Young Adult is the default.
- **One repair per chapter.** If it still does not pass, the better version is kept and flagged for the owner.
- **When the free bots are used up and the $30 is spent**, the batch stops with one notice and a time. The owner taps Carry on; nothing restarts by itself, because timers are off.
- **A story changed after a batch began** stops that batch, because its chapters no longer follow on.
- **Check records** (`bot_checks`) keep who wrote, who checked and what was said, for 30 days. The owner can delete one sooner.

Tests: `scripts/bot-simulation/run.sh`, `sql/tests/story_bots.sql`, `sql/tests/reject_bot_batch.sql`.
Go live: merge, run "Deploy the story bot" with `deploy`, then Curt runs "Update the live database". The functions work before the database update; dropping a bot and check records start with it.

## Live writing (approved by Curt on 25 December 2026)

Two bots take turns, a chapter each, on one private story. A third bot checks every chapter. The author reads along, edits any chapter, hands it back, pauses, carries on or stops.

- **Server:** `supabase/functions/story-bot-live`. One timer call does one AI job and saves it (`bot_runs.step`), so a lost worker costs one step and never doubles a chapter.
- **Database:** `sql/live/4-live-writing.sql`. Only `bot_save_section` puts a bot's words into a story. It refuses a lost lease, an old version, a chapter the author has open, any reply that changes the author's words, and a chapter that nobody else checked. While a run is open, the normal Save and Publish are refused for that story.
- **Screen:** `assets/live-writing.js`, opened from Bot Writing.
- **It restarts by itself** after a wait for free AI or a lost step. The timer `storyvs-live-writing` is on only while a run is on. This is a change from the rule for batches above.
- **It stops for the author** after 3 flagged chapters in a row, 3 poor plans, or 20 failed tries on one step.
- **Money:** free AI only, unless the owner ticks paid Google when starting: then up to $1 a day, inside the same $30 a month. Every paid call, from batches too, is now reserved and written down in one place in the database (`ai_reserve_paid`, `ai_settle_paid`).
- **Everyone (Curt, 25 December 2026):** other people get free AI only, up to 10 chapters a run and 3 runs at once between them. The free limits are shared by everybody.

| Setting | What it does |
|---|---|
| `BOT_LIVE_ENABLED` | `true` lets runs start and move. Anything else is off. Pause, edit and Stop always work |
| `BOT_LIVE_AUDIENCE` | `everyone` opens it to every account. Anything else means the owner only |
| `BOT_LIVE_GUEST_RUNS` | How many runs other people may have going at once (3) |

Order: merge, "Deploy the story bot" with `deploy`, Curt runs "Update the live database", then `BOT_LIVE_ENABLED`, then 2 chapters on a new test story with free AI, then one edit in the middle of a run. Only after that a real story, and only then `BOT_LIVE_AUDIENCE`.

The Live writing button and menu row stay hidden, from the owner too, until the database update is in and `BOT_LIVE_ENABLED` is `true`.

To undo it: set `BOT_LIVE_ENABLED` to `false` and stop the run on its page. The words are already in the story.

Tests: `scripts/live-writing-test/run.sh` (needs PostgreSQL; a throwaway database called `storyvs_test`, the real server code and a stand-in AI).
