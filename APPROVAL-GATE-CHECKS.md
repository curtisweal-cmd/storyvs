# Approval gate — pre-apply checks

Three things to confirm before `story-bot-owner-approval.md` is applied to the deployed
`story-bot`. Each one, if wrong, stops a batch from ever reaching the owner.

---

## Check 1 — the two release functions exist

The document says `approve_story_bot_batch` and `reject_story_bot_batch` are already live. If either
is missing, a batch held as `awaiting_approval` has no way out and the bot parks forever.

```sql
select proname, pg_get_function_identity_arguments(oid) as args
from pg_proc
where proname in ('approve_story_bot_batch', 'reject_story_bot_batch')
order by proname;
```

Expect two rows. If there is one, or none, stop — the gate cannot be applied yet.

## Check 2 — the chapter prose is readable from the held batch

Edit 3 stores the batch's state in `bot_batches.working_state`. Reading that block, it carries
`versions`, `story_plan` and `expected_body` — but **no chapter bodies as such**. The approval
section has to show the owner the prose before it can be approved, so somewhere must hold it.

```sql
select batch_id, status, review_state,
       jsonb_object_keys(working_state) as state_keys
from bot_batches
where status = 'reviewed'
order by batch_id desc limit 5;
```

Run it after the first held batch exists. If `working_state` holds no chapter text, the approval
section has nothing to display and the gate produces a batch that cannot be reviewed.

**Settle this before the approval section is built, not after.** Either `versions` carries the
prose, or the chapter bodies need a place in `working_state`.

## Check 3 — a rejection clears `reviewed`

Edit 2 refuses to open a new batch while any batch has `status = 'reviewed'`:

```ts
.select("batch_id").eq("bot_id", botDbId).eq("status", "reviewed").limit(1);
```

So a rejected batch that stays `reviewed` would block that bot permanently. Reject must move the
batch out of `reviewed` — to `rejected` or `blocked`, whichever the release function uses.

```sql
select batch_id, bot_id, status, review_state, blocked_reason
from bot_batches
order by batch_id desc limit 10;
```

After rejecting a held batch, confirm its status is no longer `reviewed`, and that the next run can
open a fresh batch.

---

## Order

1. Check 1. No release functions, no gate.
2. Apply the gate and the backoff (`story-bot-retry-backoff.md` on the same branch).
3. Run one batch by hand, schedule off.
4. Check 2 against the held batch that appears.
5. Reject that batch, then Check 3.
6. Approve a second batch, and confirm the chapters land through the shared save path with an
   existing chapter number skipped, not replaced.

Both bot locks stay closed until step 6 completes cleanly.

---

*Committed to the same branch as the gate and the backoff. Nothing here is applied.*
