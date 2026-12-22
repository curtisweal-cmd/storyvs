# Story-bot approval gate — pre-apply note

Date: 2026-12-22  
Branch: `bot-approval-and-grant`

## Verified before applying

- The live database contains `approve_story_bot_batch(uuid)` and `reject_story_bot_batch(uuid)`.
- Both functions are executable by `service_role`; neither is executable by `anon` or `authenticated`.
- Both Supabase cron jobs checked for the bot are inactive.
- The deployed `story-bot` is version 50. Its hard release constant remains `AUTONOMOUS_WRITES_RELEASED = false`.
- The deployed handler checks that release lock before parsing the request body. A normal hand-run request therefore returns `423 AUTONOMOUS_WRITES_DISABLED` before any batch work begins.

These facts mean the database decision functions exist, but the deployed writer is not yet in a state where the proposed manual batch can run.

## Required apply order

1. Apply the owner-approval gate and retry-backoff changes together to the deployed `story-bot`.
2. Keep `AUTONOMOUS_WRITES_RELEASED = false` throughout. Do not enable the autonomous-writing environment flag, reactivate cron, or open either bot lock.
3. Before attempting a batch, add and verify a deliberate, server-authorized manual acceptance-test path. It must permit exactly the requested one-off test while the autonomous release lock remains closed; it must not be a client-controlled query/body flag or a general bypass. The current deployed handler cannot do this as-is because it returns 423 before reading the request.
4. Invoke one batch manually, with the schedule still off. Record the returned batch ID and execution result. Target the existing three-chapter batch design; do not assume it produced 6,000 words until the stored chapter text and word counts prove that.
5. Inspect the held `reviewed` batch before deciding whether the owner review UI can display its prose.
6. Reject that test batch and verify the database status is no longer `reviewed`, the rejection state is recorded, and the bot is no longer blocked by the waiting-batch guard.
7. Run a separate controlled batch for the approval path. Approve it through the owner-only decision endpoint and verify that the shared save path appends the approved chapters without replacing existing manuscript text. Confirm the story remains unpublished.
8. Keep autonomous writing disabled and both schedules inactive until every check above passes.

## Two unresolved checks the first held batch must settle

### A. Does the held batch contain displayable chapter prose?

The committed writer source stores cumulative full-manuscript snapshots in `working_state.versions`, along with `story_plan` and `expected_body`. This suggests the prose may be present inside each version's `body`, but the claim is not proven by source inspection alone.

For the first held batch, inspect `working_state.versions` and confirm:
- there are the expected cumulative versions;
- each version has a non-empty `body` containing the generated chapter heading and prose;
- the new prose can be separated from `expected_body` without losing or changing the pre-existing manuscript.

Do not build or declare the approval display complete until this is confirmed.

### B. Does rejection clear the reviewed hold?

The rejection RPC source is expected to move a reviewed batch to `blocked` and record `owner_rejected`. Verify this against a real held batch:
- before rejection: `status = 'reviewed'` and `review_state = 'awaiting_approval'`;
- after rejection: `status` is no longer `reviewed`, and the rejection state/reason is recorded;
- the writer's waiting-batch guard no longer treats that batch as an outstanding review.

Do not infer this from the function definition alone; verify the persisted row and the next controlled run's ability to proceed.

## Safety constraints

- `AUTONOMOUS_WRITES_RELEASED` stays `false`.
- Both bot schedules stay inactive.
- No autonomous or scheduled run is authorized by this note.
- No test batch may be approved until its contents are inspected.
- Approval is not publication. Publishing remains a separate owner-only action.
- Preserve existing manuscript content; never use a rebuild/sync operation that overwrites the canonical body as a shortcut.
- Record test batch IDs, before/after row state, word counts, and manuscript comparison evidence in GitHub. Do not commit secrets or tokens.

## Current status

Check 1 is complete. Applying the gate/backoff, implementing the guarded manual test path, producing a held batch, verifying its prose, testing rejection, and testing approval are still outstanding. No manual batch has been proven by this note.


## Deployment update — 2026-12-22

The gate source from `owner-approval-gate` commit `c971af6b` (file blob `4ca960d00c0b96abace0eda299c479f539f8f731`) was deployed to production Supabase as `story-bot` version 51.

The shared AI helper already deployed in version 50 was byte-for-byte identical to the branch version and includes retry backoff with Retry-After handling, so it was retained in the version 51 deployment. The currently deployed `_shared/story-context.ts` was also retained rather than replaced with a different branch copy.

Post-deploy verification:
- Function status: ACTIVE, version 51.
- `AUTONOMOUS_WRITES_RELEASED = false` remains present.
- The lock check still runs before request-body parsing.
- The waiting-batch guard for `status = 'reviewed'` is present.
- Finalized batches are held with `status = 'reviewed'`.
- Both cron jobs remain inactive.
- No manual batch was invoked; no manuscript was changed.

The next blocker is the deliberately authorized one-off manual invocation path. The current hard lock correctly returns 423 before parsing a request. The available Supabase connector exposes deployment and SQL tools but no direct Edge Function invocation action, so the held-batch content and rejection behaviour remain untested from this session. Do not open the autonomous release lock or reactivate cron to work around that limitation.
