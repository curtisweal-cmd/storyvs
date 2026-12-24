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
- **1, 3 or 5 chapters** of about 2,200 to 5,000 words. A new book can have a genre and a reading age; Young Adult is the default.
- **One repair per chapter.** If it still does not pass, the better version is kept and flagged for the owner.
- **When the free bots are used up and the $30 is spent**, the batch stops with one notice and a time. The owner taps Carry on; nothing restarts by itself, because timers are off.
- **A story changed after a batch began** stops that batch, because its chapters no longer follow on.
- **Check records** (`bot_checks`) keep who wrote, who checked and what was said, for 30 days. The owner can delete one sooner.

Tests: `scripts/bot-simulation/run.sh`, `sql/tests/story_bots.sql`, `sql/tests/reject_bot_batch.sql`.
Go live: merge, run "Deploy the story bot" with `deploy`, then Curt runs "Update the live database". The functions work before the database update; dropping a bot and check records start with it.
