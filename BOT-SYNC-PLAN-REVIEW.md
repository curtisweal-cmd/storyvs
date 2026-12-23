# StoryVerse — bot synchronization plan review

Owner approved. This records that `BOT-SYNC-PLAN.md` at `0c078743` is the agreed sequence,
and keeps the two blockers distinct so neither is mistaken for the other.

---

## What the live database established

The bots are **not** failing because they cannot find somewhere to write. They are stopped
**before** the manuscript-save stage. From the live queries:

| Batch | Outcome |
|---|---|
| Romance, latest | Rejected at continuation-plan review, score 65. 0 chapters written, 0 approved. |
| Dark Fantasy, latest | Interrupted. 0 chapters written. |
| Dark Fantasy, another | 1 chapter approved, then the rewrite provider failed the required word-count check. Blocked before saving. |
| Others | Gemini 503 rate limits, and the Supabase 150-second execution limit. |

No prose reached the manuscripts. That is why new bot writing is not visible.

## The second blocker is real, and distinct

The manuscript/chapter split exists in the live database — the same novel holds prose in two
places that are not kept in step:

| Novel | stories.body | novel_chapters rows |
|---|---|---|
| Echoes of the Skyline | 35,023 characters | 2 |
| The Gloamspire Covenant | 18,604 characters | 2 — 3,233 words, both Gemini-approved |

This is PR #13's territory. It is a separate fault from the pipeline stopping early.

## The historical bookkeeping bug

Older batches are marked `published` with `chapters_written = 0` and `review_state = pending`.
Their story rows are not publicly published, so they are not public releases — but they are
the fingerprint of the old publish-before-write bug, and they should be corrected where a
story genuinely has no chapters.

## Agreed sequence

1. Fix canonical manuscript/chapter synchronisation under PR #13.
2. Correct historical zero-write batch statuses using database evidence.
3. Add bounded five-second provider backoff, up to three attempts.
4. Make long batch runs safely resumable around the execution limit.
5. Run one manual three-chapter batch with schedules off.
6. Complete the historical and release audit.

## One clarification to the plan

The plan review failing at score 65 is **a quality gate working correctly**, not a fault. And the
429 responses are rate limiting, which a longer backoff genuinely addresses. Those are separate
problems from the split. Fixing the split will not make a batch finish, and raising the backoff
will not reconcile the two prose stores. Both are needed, in the order above.

## Protected, and not to be changed

- The quality gate. A batch that fails review does not publish.
- Bot ownership checks: the `bot_id` filter, and the other-bot check in
  `append_story_bot_batch`.
- Versioned saves and chapter preservation. An existing chapter number is skipped, not replaced.
- Both bot locks. Nothing here unlocks them.

## Status

A plan, not the repairs. Nothing was unlocked, deployed, published or automatically started. Your
existing stories were not changed by the checks that produced this evidence.

---

*Recorded from the live database evidence in the owner's report and `BOT-SYNC-PLAN.md` at
`0c078743`. No test was run and no deployment was made by the assistant.*

## Frontend file audit — 2026-12-22

The current `main` version of `index.html` was read from GitHub after this plan was approved.

- Current blob: `871a290410e528b1f65c7894eca2b0a7715c5a1c`.
- Current file: 1,938 lines and 179,483 characters (character count, not byte count).
- Compared with the bot-correction-era file at commit `8b73c298ab3ecbbb4fea821e707c353b9ffb7a96`, the current file has additions around session restoration, account handling, independent Library loading/refresh, cloud-story mapping, and text-backup/recovery behaviour.
- New named functions in that comparison include `restoreStoryVerseSession()` and `mapCloudStories()`.
- The current blob is unchanged at the later documentation commits, including `a9306612` and `7d832fbf`. Those commits record requirements and the repair plan; they do not modify `index.html`.

This audit does **not** establish that the bot pipeline or manuscript database has been repaired. It does not replace a live Supabase check, a deployed-function check, or the required manual batch test. No frontend file was changed as part of this audit.
