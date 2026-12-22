# StoryVerse — current fix status

This is the short pointer to the single operational record. Current live inventory, source parity, migration history, test gates and release checklist are maintained in OPERATIONS_README.md.

## Read-only findings checked 2026-12-22

- Retired Gemini model: no inspected live function hard-codes gemini-2.5-flash. story-bot v51 and story-review v9 read GEMINI_MODEL then AI_MODEL; story-ai v31 and story-series v19 read AI_MODEL. Connected tools cannot read Supabase Edge Function secret values. Check the dashboard secrets and update the stale value there; do not commit secrets.
- Retry/backoff: already deployed in live v51/shared AI. It has four attempts with a 5/10/20-second exponential base, jitter, Retry-After handling and transient-error classification. Do not replace it with the older three-attempt v49 spec.
- Owner approval gate: already present in live story-bot v51. Completed internal review is held as reviewed / awaiting_approval, with cumulative manuscript versions in working_state.versions. No manuscript write occurs until owner approval. The hard release lock remains false.
- Approval UI: owner-only Account section is built on this branch; it reads full held prose and calls the existing owner-checked decision function. Its required bot_batches RLS SELECT patch is prepared but not applied. No held batch currently exists, so the prose-display and rejection checks remain untested.
- Genre lock: the canonical migration is already on main at supabase/migrations/202612220002_genre_lock_and_batch_publish_guard.sql. Do not use a duplicate patch. Follow its read-first Step 1; do not apply Step 4.
- Backend parity: the handover says 13 functions but names 12; the connected live list also returned those 12 names. Resolve the missing-name count rather than inventing it. Deployed snapshots are under supabase/deployed-snapshots/2026-12-22/.
- Bot safety: both cron schedules are inactive; the autonomous-writing hard lock is false. No batch has completed; four records remain marked published with zero chapters. Do not enable schedules or unlock bots.
- Manuscripts: no stories, chapters or versions were changed. Keep the forum and the bot ownership filters intact.

See OPERATIONS_README.md for full evidence and remaining work.
