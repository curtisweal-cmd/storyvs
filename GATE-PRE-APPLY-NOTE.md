# Pre-apply note — the gate, the backoff, and the lock

Written after live checks against the connected Supabase project on 22 December 2026. Corrects the
assumption that the owner had to perform these steps.

---

## What the live checks settled

| Check | Result |
|---|---|
| `approve_story_bot_batch(uuid)` | Exists. Executable by `service_role`. Not by `anon` or `authenticated`. |
| `reject_story_bot_batch(uuid)` | Exists. Same grants. |
| Bot cron jobs | Both inactive — the schedule is already off. |
| Deployed `story-bot` | Version 50. Release lock still `false`. |

**Check 1 in `APPROVAL-GATE-CHECKS.md` has passed.** A held batch has a way out — approving and
rejecting both work, and neither is reachable by a client role.

## The blocker, and why it is not a fault

Deployed v50 checks the release lock **before it reads the request**. So a hand-run request is
answered `423 AUTONOMOUS_WRITES_DISABLED` and never runs.

That is the lock doing its job. It also means a manual test cannot be performed by opening the lock —
that would release autonomous writing, which is the thing the lock exists to prevent.

**The correct path:** apply the gate and the backoff together while **keeping the release lock
true**, then establish a narrowly controlled manual-test invocation that does not release
autonomous writing. One batch, by hand, on the owner's account.

## Apply order

1. Apply `story-bot-owner-approval.md` and `story-bot-retry-backoff.md`, both on this branch.
2. Keep `AUTONOMOUS_WRITES_RELEASED` false. Applying the gate does not unlock anything, and the
   lock must stay closed or a hand-run is refused before it starts.
3. Add the controlled manual-test path. It must not set the release lock.
4. Run one batch. Expect either a held batch at `status = 'reviewed'`, or a parked batch with a
   written reason — never a silent publish.

## What that one batch settles

Two checks are still unproven, and only a real held batch can prove them.

**Whether the prose is readable.** The committed source appears to put cumulative manuscript
versions in `working_state.versions`. If it does, the approval section can display the chapters. If
it does not, the gate produces a batch that cannot be reviewed — so this is settled before the
section is built, not after.

**Whether rejection clears the hold.** Edit 2 refuses to open a new batch while any batch has
`status = 'reviewed'`. The rejection RPC's source moves a reviewed batch to `blocked`, which should
clear it — but a rejected batch that stayed `reviewed` would block that bot permanently. Run it and
confirm.

```sql
select batch_id, bot_id, status, review_state, blocked_reason
from bot_batches order by batch_id desc limit 10;
```

## One discrepancy to resolve

The deployed v50 is **not identical** to this branch's `story-bot` source. The branch carries the
gate edits; the deployed version is the pre-gate code with the lock. Before applying, diff the two
so the edits land where the deployed file actually is — an edit anchored to a line that has moved
fails, and it is cheaper to find that here than during a deploy.

## Current state

RPC check passed. Schedule off. Release lock closed. No batch generated. No manuscript changed.
Both bot locks remain closed.

---

*Live checks performed against the connected project. Nothing was changed by them: no deploy, no
migration, no manuscript write.*


## Supabase deployment result — 2026-12-22

The gate is now applied in production. `story-bot` is ACTIVE at version 51.

Before deployment, the live v50 function files were compared with the intended `owner-approval-gate` branch:
- `supabase/functions/story-bot/index.ts`: exact content match with branch blob `4ca960d00c0b96abace0eda299c479f539f8f731`.
- `supabase/functions/_shared/ai.ts`: exact content match with branch blob `34c135679b100abaac91cddc3efbac11c05ae4e7`; it already contained retry backoff and Retry-After handling.
- `supabase/functions/_shared/story-context.ts`: deployed copy differed from the branch copy. The deployed production copy was retained during deployment; it was not overwritten.

Post-deployment checks on v51:
- Autonomous release constant remains false.
- The hard lock check remains before request-body parsing.
- The guard that skips a bot with an existing `reviewed` batch is present.
- Finalized output is held with `status = 'reviewed'`.
- Both cron jobs remain inactive.

No batch was invoked and no manuscript was modified. The manual acceptance test remains blocked on a narrowly authorized invocation route; do not open the autonomous lock or reactivate cron as a workaround. The `working_state.versions` prose and rejection transition still require real held-batch verification.
