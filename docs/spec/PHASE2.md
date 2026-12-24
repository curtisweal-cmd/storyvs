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

## Found, not started

1. The credit history only records what an admin gives. Purchases, AI use, refunds, sign-up credits and story rewards are missing, and only admins can read it.
2. There is no record of who published or deleted a story from the Admin page.
3. Reject has never been used on a real batch.
4. `main` is not protected, and a merge republishes the live app.
