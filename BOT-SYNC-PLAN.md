# StoryVerse Bot Synchronisation Plan

**Status:** Repair plan — not an authorization to unlock autonomous writing or enable schedules.  
**Repository:** `curtisweal-cmd/storyvs`  
**Related work:** Issue #33 (safe bot-writing repair); PR #13 (manuscript/chapter synchronisation).

## Purpose

Restore reliable bot writing without weakening ownership, review, preservation, or publishing safeguards. The latest live checks show two separate blockers:

1. **Batch completion failures:** recent batches stopped before a complete manuscript save. Causes observed include continuation-plan quality rejection, Gemini/provider availability errors, rewrite word-count rejection, interrupted execution, and the Supabase Edge Function wall-clock limit.
2. **Manuscript/chapter divergence:** the same bot novel has substantial text in `stories.body` while only two rows exist in `novel_chapters`. The two stores are not demonstrably in step. This is a distinct data-integrity/UI visibility issue and must be resolved before trusting a novel's saved manuscript.

A plan-review rejection is not itself a bug. The quality gate must remain effective.

## Evidence captured from the live database (2026-12-22)

| Novel | `stories.body` length | `novel_chapters` rows | Chapter words | Approval state |
|---|---:|---:|---:|---|
| Echoes of the Skyline | 35,023 characters | 2 | 5,773 | Not all approved |
| The Gloamspire Covenant | 18,604 characters | 2 | 3,233 | Both rows Gemini-approved |

The two bot story IDs had zero `story_versions` rows in the inspected query. Recent batches also show pre-save failures: a continuation plan rejected at score 65; an interrupted Dark Fantasy batch with zero chapters; a rewrite-provider/word-count failure after one chapter was approved; Gemini 503 responses; and a run stopped by the 150-second Edge Function limit.

Historical `bot_batches` rows were found with `status = 'published'` while `chapters_written = 0`, `chapters_approved = 0`, and `review_state = 'pending'`. The associated `stories.published` values inspected were false. These are inconsistent batch records, **not evidence that the stories were publicly released**.

## Ordered repair sequence

### 1. Resolve the canonical manuscript/chapter write path (PR #13)

- Trace the actual Library, Writing Studio, reader, and bot read/write paths before changing storage.
- Choose and document one authoritative representation for chapter prose. Do not leave two independently mutable copies of the same manuscript.
- Make bot and human saves, chapter append, version snapshots, and UI reads agree on that authority.
- If a derived aggregate or compatibility field must remain, make it explicitly derived/rebuildable from the canonical data; never let it become a second independent source of truth.
- Backfill/reconcile existing bot novels without losing text, chapter order, titles, approval metadata, or version history. Preserve a recoverable pre-migration snapshot and verify content hashes/word counts.
- Preserve the bot ownership protections: the continuation query's `bot_id` filter and the other-bot check inside `append_story_bot_batch`. Do not weaken either.
- Keep bot saves on the same protected versioned save path required for human saves. No direct unversioned manuscript updates.

**Gate 1:** For both existing bot novels, every chapter is represented exactly once in the canonical store; the Library/Writing Studio/reader show the same saved content; snapshots and rollback are available; no text is lost or duplicated.

### 2. Correct historical batch bookkeeping

- Audit each suspicious historical row against its actual `novel_chapters`, manuscript, and review records.
- Where a batch genuinely wrote and approved no chapters, correct its batch status from `published` to a non-published terminal state (for example, `blocked` or `failed`, matching the schema's allowed values), and retain the reason/audit trail.
- Do not change `stories.published` based solely on a batch status. A story's public visibility must be determined by the actual story publishing state and the publishing gate.
- Do not relabel a row as failed if it did persist valid chapters; reconcile it to the evidence.

**Gate 2:** No batch is marked published unless the required chapters were actually persisted and approved, and the story-level public publishing state remains accurate.

### 3. Improve transient provider retry handling

- Add approximately **5 seconds initial backoff** for transient provider failures, with at most **3 attempts** per eligible request.
- Respect provider `Retry-After` guidance when present; use bounded backoff/jitter where appropriate.
- Retry transient 429/rate-limit and 5xx/503 failures only. Do not retry quality-gate rejections, invalid output, ownership failures, or other permanent errors as if they were rate limits.
- Record attempt count, provider, wait duration, and final failure reason in batch diagnostics.
- Keep provider fallback behavior explicit and validate output after every provider response.

**Gate 3:** A controlled provider test demonstrates bounded retries for transient failures while quality rejections remain rejected and no duplicate chapter writes occur.

### 4. Address execution-time limits and checkpointing

- Do not rely on one long Edge Function execution to complete an entire three-chapter cycle if it can exceed the 150-second limit.
- Make the batch resumable from durable, validated checkpoints, with idempotency protection at every stage.
- Persist progress only through the approved protected save/version path. A checkpoint must not make an unreviewed chapter visible as approved or publishable.
- Keep the existing three-chapter, six-stage review sequence and approval gates intact.

**Gate 4:** A deliberately interrupted run resumes safely without duplicate chapters, lost work, skipped review, or partial publication.

### 5. Run one controlled hand-run batch

- Keep the schedule/cron jobs **off**.
- Keep both autonomous-writing release locks **off** during repairs.
- After Gates 1–4 pass, manually run exactly one test batch in a controlled environment.
- Verify the expected three chapters are persisted in the canonical manuscript store, with matching version snapshots, correct novel/bot ownership, word counts, and review outcomes.
- Verify the Library and Writing Studio display the saved chapters from the same canonical data.
- Capture the batch ID, chapter IDs, status, provider attempts, word counts, approvals, and relevant logs in the repository.

**Gate 5:** One full hand-run batch completes and is repeatable, with database evidence and phone/UI verification. A blocked or rejected batch is a valid safe outcome; it must not be misreported as a successful write.

### 6. Final historical and release audit

- Re-run the historical batch audit and confirm all zero-write/pending-review rows have accurate non-published statuses.
- Confirm no story was made public by batch bookkeeping.
- Confirm ownership isolation, chapter immutability, version snapshots, rollback, budget limits, and publish approval/consent gates.
- Only after all evidence is committed and reviewed should a separate explicit release decision be considered. This plan does **not** authorize turning on autonomous writing or cron schedules.

**Gate 6:** Evidence-backed sign-off. No release lock or schedule changes as part of this repair plan.

## Non-negotiable safeguards

- Preserve the continuation query's `bot_id` filter and the other-bot check in `append_story_bot_batch`.
- Never overwrite an existing chapter or another bot's work.
- Never silently alter published text.
- Never bypass versioned save functions or the shared story context.
- Never treat a plan-review rejection as a transport failure.
- Never publish a story with missing, unreviewed, or unapproved chapters.
- Keep schedules off and release locks off until the separate release gate is passed.

## Acceptance evidence to attach

- Before/after canonical-store counts and content hashes for both existing bot novels.
- Verified Library, Writing Studio, and reader behavior on a real phone.
- Version/snapshot and rollback test results.
- Historical batch status audit.
- Retry test showing transient 429/503 handling and permanent quality rejection.
- Interrupted-run/resume test.
- One full manual three-chapter batch report with chapter IDs, word counts, approvals, and batch ID.
- Confirmation that cron remains inactive and autonomous release locks remain disabled.
