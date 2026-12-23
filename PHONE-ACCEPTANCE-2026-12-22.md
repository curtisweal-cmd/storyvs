# StoryVerse — Samsung phone acceptance evidence

First phone-verified record for this project. Reported by the owner after running the app on
their Samsung Note, 22 December 2026.

---

## Phone-verified — PASSED

Evidence category: **phone-verified**. This is the owner's own device run, not a source read and
not a database query.

| Test | Result |
|---|---|
| Login | Worked |
| Library shows stories | All stories shown |
| Close and reopen | Survived — stories still present |
| Web page matches the phone | Yes, matched |
| Overall | Everything working, a few small bugs |

This clears the item that had no evidence for the whole project. Before this run, every check
recorded was source-verified or system-verified. Nothing had been run on a device.

## Phone-verified — FAILED, partial

**Text boxes are partly broken.** The owner reports that some text boxes work and some do not —
some accept input continuously, others fail.

This is consistent with the save path. Where a box maps to a column that exists, the write
succeeds; where it maps to a column that does not exist, the write fails, and the failure path
in the frontend runs `console.warn` then `return`, so a broken box looks like nothing happened
rather than showing an error.

The boxes most likely to be among the broken set are the standing-orders and format fields:
`creativeFreedom`, `contentLevel`, `chapterHeading`, `fontFamily`, `fontPx`, `fontPt`,
`pageSize`. These exist in the shared `StoryContext` module, but the frontend has no columns
behind them and no format toolbar.

**To name them exactly:** open the browser console on the phone, and note which fields log an
error on save. Each message names the missing column. The fix then follows from the list.

## Still unverified

- The private backup of `stories`, `story_versions` and `novel_chapters` has not been produced.
  The owner holds no copy. The earlier backup tables predate the current counts (10 stories and
  14 versions, against 12 and 16 now).
- No other story was confirmed unchanged during the test.
- Repeatability has not been established — one clean run, not repeated runs.
- Account isolation, email and recovery untested.

## Bot status

Both bots remain locked. `story-bot` v49 and `story-series` v19 deployed with the autonomous-
writing release lock. Both cron jobs inactive.

The owner wants the bots running. That is a deliberate unfreeze and it needs the safeguards
proven first, on the owner's own locked rule: no autonomous writing until permissions,
preservation safeguards, budget controls, rollback and review gates are verified. Nothing in
this record changes that, and nothing here unlocks them.

## What this does not mean

The app deploys and runs on a phone with the Library and login working. It does not mean beta is
passed. Beta needs the critical path repeated, the backup produced, and the failing text boxes
fixed.

---

*Recorded from the owner's verbal report of their own test run. No test was executed by the
assistant, and no database or deployment was touched.*


---

## Follow-up — writing tools recovery, owner-confirmed 2026-12-22

The owner subsequently confirmed that the writing tools are now working. This supersedes the
partial-failure report above for the writing-tools issue. The assistant recorded the confirmation
in `WRITING-TOOLS-FIX.md` at commit
`d32bb0bf4d871aecceea3f2ab64bc3f87b3a8d86`.

Evidence category: **owner-confirmed**, based on the owner's explicit confirmation in chat.
The assistant did not independently repeat the Samsung test. Do not treat this confirmation
alone as proof of repeatability, account isolation, or that every story remained unchanged.
