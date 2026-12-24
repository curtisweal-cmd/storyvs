# Phase 2: credits, admin and approvals

Started 24 December 2026. The master handover has not been seen, so this scope was worked out from the documents in this repo, and Curtis said "Do it" to it. Correct it if the full document arrives. Payments stay off until launch day.

## Step 1: free Plus that only the owner can give

| Part | State |
|---|---|
| Admin page, People: **Give Plus** and **Remove Plus** | In the app code |
| The database refuses anyone who is not an admin, and never touches a paid membership | `20261224070100_admin_gives_beta_plus.sql`. **Live only after Curtis runs it.** Until then the button says the database update has not been run |
| The old way in, `sv_activate_beta_plus`, is removed | Same file |
| Free Plus has no end date. Before, the app would have stopped showing it on 1 January while the server kept allowing it | Same file |
| Live database code that was never committed: `coin_transactions`, `admin_adjust_credits`, `sv_new_wallet`, and saving and approving bot chapters | `20261224070000_record_live_credit_and_approval_code.sql`. A record only, no need to run it on the live database |
| `storyverse-billing` in the repo matches the live version 13, which only accepts a Stripe test key and checks the $6.99 CAD price | Code only. Not deployed, and nothing live changed |

Test: `sql/tests/admin_beta_plus.sql`, on a throwaway database.

## Step 2: full records, and testing Reject

| Part | State |
|---|---|
| Every credit change is recorded: welcome credits, purchases, AI use, refunds, story rewards and admin gifts. Nothing is made up for the time before | `20261224080000_credit_history_and_story_log.sql`. **Live only after Curtis runs it** |
| People see their own history on the Account page. An admin sees anyone's under Admin, People | In the app code |
| Who published, hid or deleted each story, by title only | Same database file. Shown under Admin, Activity |
| Reject | Tested on a throwaway database, through the real `story-bot-decision` code and the app's button. The text is kept, the story is untouched, and the next batch can still be approved. No fault found. Not yet used on a real batch |

Plus AI use is counted by month and does not touch credits, so it is not in the credit history.

Curtis runs one file for steps 1 and 2: `20261224070100` and `20261224080000` together.
Tests: `sql/tests/credit_history_and_story_log.sql` and `sql/tests/reject_bot_batch.sql`, on a throwaway database.

## Found, not started

1. `bot_writing_store`, the side copy of what the bots write, is not being filled: the server has no permission to write to it, and the failure is only a warning. The text itself is safe in the batch. Fix with the bots in Phase 3.
2. `main` is not protected, and a merge republishes the live app.
