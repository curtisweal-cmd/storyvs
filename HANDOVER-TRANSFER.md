# STORYVERSE — CONSOLIDATED HANDOVER (VERIFICATION PASS)

**Project:** StoryVerse
**Owner:** Curtis Weal
**Handover date:** 22 December 2026
**Consolidated:** 23 December 2026
**Repository:** `curtisweal-cmd/storyvs`
**Live app:** https://curtisweal-cmd.github.io/storyvs/
**Supabase project:** `zneearpfdxhtongxzynd.supabase.co`

This document consolidates the strict handover with a read-only verification pass
against the live repository and database. It is documentation only. No code,
schema, data, secret or deployment change was made.

---

# 1. MANDATORY INSTRUCTIONS — READ BEFORE DOING ANYTHING

These instructions take priority over feature requests, assumptions, convenience, and previous AI suggestions.

1. **DO NOT make changes to `main` directly.**
2. Create a separate working branch before making code changes.
3. Never push unfinished, untested, or experimental changes to `main`.
4. Never overwrite existing manuscripts, chapters, saved versions, published text, or another bot's work.
5. Never delete existing user content to make a feature work.
6. Do not run database migrations without first proving they are necessary and obtaining Curtis's approval.
7. Do not backfill `story_chapters` simply because it is empty. The current handover reports that this table is not wired into the existing manuscript system.
8. Do not change database schemas, RLS policies, Edge Functions, secrets, or production settings without explaining the exact change and obtaining approval.
9. Do not assume a GitHub commit means the live app works.
10. Do not assume a successful CI run means phone testing passed.
11. Do not claim a feature is fixed until it has been tested.
12. Do not invent missing implementation details. If something cannot be confirmed, label it UNKNOWN.
13. Preserve existing functionality unless Curtis specifically approves its removal.
14. Never silently change the app's agreed design, navigation, publishing rules, pricing, or writing workflow.
15. Do not introduce subscriptions, advertising, or monetization changes beyond the decisions recorded in this handover.
16. Do not expose API keys, service-role credentials, database passwords, or other secrets in source code, commits, logs, or reports.

**Required reporting:** Separate every finding into:

- **VERIFIED** — directly checked during this work.
- **USER-REPORTED** — supplied by Curtis, not independently checked.
- **INFERRED** — a reasonable interpretation, not confirmed.
- **UNKNOWN** — requires investigation.

Never present USER-REPORTED or INFERRED information as VERIFIED.

---

# 2. PROJECT IDENTITY AND SEPARATION

StoryVerse is the writing and reading application.

Repository: `curtisweal-cmd/storyvs`
Live URL: https://curtisweal-cmd.github.io/storyvs/
Supabase project: `zneearpfdxhtongxzynd`

**Curt's Helper is a separate app.**

Its title is “Curt's Helper.” It is not StoryVerse, must not be merged into StoryVerse, and must not be copied into StoryVerse without explicit approval.

Do not confuse:

- Curt's Helper — separate AI chat application.
- The former Helper naming — related to the StoryVerse AI assistant naming history.
- Help — a separate app idea that was later integrated into StoryVerse.

Do not create a new application or rename StoryVerse based on this confusion.

---

# 3. PROTECT THE EXISTING DATA

The existing manuscripts and saved writing are the highest priority.

## Absolute data protection rules

- Never replace a manuscript with an empty or partial body.
- Never overwrite an existing chapter with generated text.
- Never replace published text with AI-generated text.
- Never assume `story_chapters` is the authoritative source of manuscript content.
- Never treat an empty table as permission to rebuild or backfill it.
- Never delete old versions to simplify synchronization.
- Never run a synchronization script without a fresh comparison of the source and destination.
- Never let an AI bot write directly into an existing manuscript without the approved save and review process.

The reported reader-message correction is to use:

```
edited_body || body
```

Do not add an `original_body` fallback. Do not change this logic without proving the actual data flow requires it.

## Before any data change

1. Inspect the existing data read-only.
2. Identify the exact records affected.
3. Export or otherwise preserve the original content.
4. Confirm the backup can be read.
5. Compare the proposed changes against the existing content.
6. Obtain Curtis's approval.
7. Make the smallest possible change.
8. Verify the result.
9. Report exactly what changed and what did not.

If any step cannot be completed, STOP.

---

# 4. LIVE STATE — VERIFIED 23 DECEMBER 2026 (READ-ONLY)

Everything in this section was checked directly against the GitHub repository and the live Supabase project. It is VERIFIED unless marked otherwise. Where it disagrees with the supplied project report, the live reading governs and the discrepancy is named.

## 4.1 Repository

- **`main` HEAD is `7431ba40`." — matches the reported figure. VERIFIED.
- **`index.html` is 194,555 bytes, not the reported 167,215.** The report's figure is stale by roughly 27 KB. Do not rely on the reported size.
- The repository root holds 50+ tracked files, not the three documents the supplied handover lists. That list was a subset, not the full set.
- `NEW-LOOK.css` exists at the repository root, 3,375 bytes. VERIFIED.
- `HANDOVER.md` (7,856 bytes) and `BOT-FIXES-REMAINING.md` (6,859 bytes) both exist and were read during this pass.
- 47 branches exist. `main` is not protected.

## 4.2 Reported figures, checked

| Reported | Live | Result |
|---|---|---|
| 12 stories | `stories` = 12 | matches |
| 18 story versions | `story_versions` = 18 | matches |
| 5 novel chapters | `novel_chapters` = 5 | matches |
| 3 novels | `novels` = 3 | matches |
| 18 bot batches | `bot_batches` = 18 | matches |
| 53 AI spend records | `ai_spend` = 53 | matches |
| 2 profiles | `profiles` = 2 | matches |
| 1 admin | `admins` = 1 | matches |
| 0 rows in `story_chapters` | `story_chapters` = 0 | matches |

**All nine reported data figures are confirmed.** The data-protection section of the supplied handover is accurate as of this reading.

Additional tables confirmed present and holding content, not named in the supplied figures:

| Table | Rows |
|---|---:|
| `story_views` | 41 |
| `stories_backup_pre_review_gating` | 13 |
| `storyverse_manuscript_format_backup_20261221_stories` | 10 |
| `storyverse_manuscript_format_backup_20261221_story_versions` | 14 |
| `ideas` | 5 |
| `collaboration_forums` | 5 |
| `collaboration_posts` | 4 |
| `novel_chapter_versions` | 4 |
| `bot_budget_ledger` | 4 |
| `story_series` | 3 |
| `novel_story_sync_state` | 3 |
| `wallets` | 2 |
| `bot_config` | 2 |
| `novel_state` | 2 |
| `bot_daily_words` | 2 |
| `bot_writing_store` | 2 |
| `library_ai_budget` | 1 |
| `purchases` | 1 |
| `collaboration_comments` | 1 |

**Pre-existing backups exist.** `stories_backup_pre_review_gating` (13 rows) and the two `storyverse_manuscript_format_backup_20261221_*` tables (10 + 14 rows) are already in the database. Treat them as the first recovery source and do not delete or overwrite them.

**Empty tables confirmed at zero rows:** `story_chapters`, `story_sections`, `story_chapter_versions`, `story_chapters_backup_pre_review_gating`, `art`, `storyverse_subscriptions`, `storyverse_billing_events`, `storyverse_ai_usage`, `creator_rewards`.

Per mandatory rule 7, the emptiness of `story_chapters` is **not** a reason to backfill it.

## 4.3 Edge Functions — the material discrepancy

**13 functions are deployed, all with status ACTIVE.**

| Function | Version | `verify_jwt` |
|---|---:|---|
| `story-bot` | 51 | false |
| `story-ai` | 31 | true |
| `story-review` | 9 | false |
| `story-series` | 19 | **false** |
| `story-bot-decision` | 1 | true |
| `story-narration` | 4 | true |
| `story-media` | 14 | true |
| `story-save` | 1 | true |
| `payments` | 17 | false |
| `manuscript-backup` | 1 | true |
| `storyverse-billing` | 12 | true |
| `storyverse-billing-webhook` | 9 | false |
| `story-series` | 19 | false |

**`story-series` is ACTIVE in production.** The supplied handover directs that it be closed, disabled or isolated before rebuilding because it writes directly into `stories.body`, contains hardcoded IDs, and lacks adequate authentication, ownership, review and budget controls. It is still deployed and still callable. **This is the single largest gap between the handover and reality, and the first item in the queue.**

`story-series` runs with `verify_jwt: false`, so it is reachable without a JWT. That is consistent with the reported lack of authentication checks. VERIFIED as an observation; the function source was not read during this pass.

**Do not invoke `story-series` against production data.**

## 4.4 Reading of the two bot sources

`story-bot` is v51 live. `BOT-FIXES-REMAINING.md` was written against v49 and lists three defects. Whether all three remain in v51 is **UNKNOWN** and must be checked in the deployed source before the file is treated as current.

---

# 5. CONTENT AND PRICING DECISIONS

These decisions are locked unless Curtis explicitly changes them.

- Publishing is Pro-only.
- Writing remains free.
- Saving remains free.
- Collaboration remains free.
- Exporting remains free.
- Free co-authors may contribute to a Pro owner's published story under the owner's plan.
- Only the owner can publish.
- Editors and readers cannot publish.
- Chapters go live when marked final.
- A story with zero final chapters cannot publish.
- Every co-author must consent before public release.
- The publishing screen must identify outstanding consent.

Never bypass these permissions through a database call, bot, Edge Function, or alternate interface.

Do not publish a story automatically.

The agreed content dial: **Clean · Mild · Mature.** No explicit content.

Genre is locked per book. The title is generated. The owner is the only reviewer.

The writing school / Learn feature is removed. Do not rebuild it. The old route returns 410.

Pricing: **Free** — one AI chapter. **Plus** — CAD $6.99 per month, 100 generations. Do not change these limits, currencies, or prices without Curtis's approval.

`NEW-LOOK.css` must be appended at the **very end** of the existing `<style>` block in `index.html`. The two `:root` blocks already present will otherwise override it.

---

# 6. AI BOTS — STRICT SAFETY RULES

Two intended story-generation directions: **Dark Fantasy** and **Contemporary Romance**.

- Keep autonomous bot locks disabled until a clean, controlled batch has been proven.
- Keep cron inactive during investigation and testing.
- Do not launch large unattended batches.
- Do not let bots overwrite existing stories.
- Do not let bots publish.
- Do not let bots bypass ownership or review rules.
- Preserve another bot's work.
- Do not assume a successful function response means the entire generation batch completed.
- Implement reliable checkpointing before attempting long-running generation.
- Track spending and enforce the approved budget.
- Test with isolated, non-production content first.

## Reported problem: `story-series`

Reportedly writes directly into `stories.body`, contains hardcoded IDs, and lacks adequate authentication, ownership, review and budget controls. **VERIFIED as still ACTIVE in production.** Do not run it against production data. Close, disable or isolate it before rebuilding. Do not patch one visible error and declare it safe.

## Reported problem: `story-ai`

A possible unmetered Gemini provider path. Trace every provider route and ensure all generation paths are metered. Do not release a generation path with an unmetered route. `story-ai` is v31 live; the path has **not** been traced during this pass. **UNKNOWN.**

## Additional bot work

Investigate: stage-four continuity reviewer ambiguity, missing `bot_id` continuation filtering, `bot_batches` owner-read RLS, checkpointing and restart safety, bot ownership and permissions.

Do not modify bot records or existing generated writing merely to test these features.

---

# 7. NAVIGATION AND APP STRUCTURE

Agreed primary destinations: **Home / Library · Writing · Collaboration · Account.** Do not add extra top-level destinations without approval.

The Writing Studio has four tabs. Keep the writing experience focused on the manuscript and its connected planning tools: story details, story planner, plot, narrator, manuscript editor, save and version history.

The writing page must open the active story selected in the Library. Story details, planning, plot and narrator information must save and remain connected — do not create separate disconnected copies of the same story information.

The Library must hold current stories, stories in progress, selected stories and saved version history, and should present stories like books. The active story is the story opened by the Writing Studio.

The agreed version-history requirement is three saved versions. Preserve existing versions and do not delete content to enforce a limit.

Navigation: repair broken links and destinations, make the app usable on a phone, keep navigation predictable. A single back action should navigate back; a double back action should exit where supported. Do not claim navigation is fixed until tested on an actual phone.

---

# 8. AI ASSISTANT AND READ-ALOUD RULES

Read aloud belongs only inside the single AI assistant floating menu. **There must not be a duplicate sound dock in the Write tab.**

Remove the duplicate `writer-float-menu #soundDock`. Remove voice and speed rows from Reading Preferences. Keep play, pause, resume, stop, speed and voice in the assistant menu.

Read aloud and AI manuscript editing are separate functions. Read aloud must read the manuscript, not rewrite it, not alter its content, not jump the reader around the page, not interfere with writing, be minimizable, and stay accessible while the user works.

Do not reintroduce a separate audio dock. The current preference is to remove the required HeyGen dependency; keep it optional only and prioritise working free read-aloud.

---

# 9. WRITING, EDITING AND SAVING RULES

The AI must edit the manuscript when the user requests an edit, and must not confuse narration with editing.

Required writing tools: AI Edit My Work, AI Continue Writing, story guidance and writing help, selected-text editing, and whole-story editing where explicitly requested.

Before AI editing: preserve the current manuscript, save a recoverable version, apply the requested edit, allow undo or restoration, and verify that unrelated writing remains unchanged.

The writing page should not contain unnecessary helper text, draft-progress labels, saved-version clutter, or an inline AI assistant that duplicates the floating menu. The bottom of the writing page should retain **Share with everyone** and **Save**. Version history belongs in the Library.

---

# 10. REPOSITORY AND DEPLOYMENT RULES

The supplied report states GitHub Pages deploys from `main`, and that no Edge Function deployment pipeline was identified. **Both are consistent with the read-only pass; neither was independently tested by deploying.**

Required procedure:

1. Inspect the repository and current branch.
2. Record the actual current commit.
3. Inspect the working tree.
4. Read the project instructions and existing handover documents.
5. Identify the relevant code and dependencies.
6. Create a new branch.
7. Make one clearly defined change at a time.
8. Run relevant tests.
9. Inspect the diff.
10. Report the branch, commit, files changed, tests run, and outstanding problems.
11. Obtain approval before merging or deploying.

Never assume GitHub Pages automatically deploys Supabase Edge Functions. These are separate deployment concerns.

---

# 11. EXISTING DOCUMENTATION

The supplied handover names three documents. The repository holds many more that must be read before architecture or workflow changes:

`OPERATIONS_README.md` · `HANDOVER.md` · `BOT-FIXES-REMAINING.md` · `STORYVERSE-ORDERS.md` · `AUDIT-2026-12-22.md` · `LIVE-DATABASE-2026-12-22.md` · `SYNC-MIGRATION-WITHDRAWN.md` · `BOT-SYNC-PLAN.md` · `BOT-SYNC-PLAN-REVIEW.md` · `BOT-APPROVAL-AND-GRANT.md` · `APPROVAL-GATE-CHECKS.md` · `APPROVAL-GATE-PRE-APPLY.md` · `PHONE-ACCEPTANCE-2026-12-22.md` · `PHONE-FAULTS-AND-REMOVALS.md` · `REPAIR-NOTES-2026-12-22.md` · `BETA-ACCEPTANCE-STATUS-2026-12-22.md` · `READ-ALOUD-AND-NARRATION.md` · `DRAWER-LOCKED.md` · `FORMAT-REDESIGN.md` · `GENRE-FORMAT-TEXTBOXES.md` · `RIGHTS-AND-AUTHORSHIP.md` · `WRITING-TOOLS-FIX.md` · `SUPABASE_README.md` · `SUPABASE_SETUP.sql` · `STRIPE_README.md`

Do not replace these documents with a new version without checking their contents and preserving useful information.

---

# 12. THE QUEUE

Order matters. Do not skip ahead.

### 1. Deal with `story-series` first

It is ACTIVE and runs with `verify_jwt: false`. Close, disable or isolate it before any other bot work. Do not invoke it against production data in the meantime.

### 2. Change the retired model name — unblocks everything

The reported cause of two failed batches is `Gemini 404: models/gemini-2.5-flash is no longer available`. Confirm first whether the model is a secret or hard-coded in `story-review` / `story-bot`.

### 3. Apply the retry backoff and the approval gate

Per `APPROVAL-GATE-CHECKS.md`. Run the three checks first. Keep `AUTONOMOUS_WRITES_RELEASED = false`.

### 4. Run one batch by hand, schedule off

Expect a held batch at `status = 'reviewed'` or a parked batch with a written reason — never a silent publish.

### 5. Apply the genre lock and the publish guard

Per the migration named in `HANDOVER.md`. Run Step 1 first and keep the output.

### 6. Paste the look into the app

`NEW-LOOK.css` appended to the very end of the `<style>` block in `index.html`.

### 7. Build the left drawer, then the approval section

Per `DRAWER-LOCKED.md` and `APPROVAL-PAGE.md`. Approval is owner-only and enforced in the client **and** by RLS on `bot_batches`.

### 8. Wire the fields that do not save

Main character, The problem/conflict, The world and setting, Important characters, Chapter ideas. Point of view (`novelPOV`) and Tense (`novelTense`) are real; Tone and Pacing do not exist. The silent failure is the cause — use the existing `.save-status` element. **USER-REPORTED; not verified in this pass.**

### 9. Resolve the four open PRs

Per `HANDOVER.md` section 3 item 9. #15 claims v48 against a live v51 — check before merging. Work on a branch, never directly on `main`.

### 10. Back up the manuscripts

Twelve stories, eighteen versions, five chapters. Pre-existing backup tables are present in the database (see 4.2), but there is no verified current export. Take one and confirm it can be read before any further database work.

---

# 13. OPEN QUESTIONS — DO NOT GUESS

- Whether collaboration consent is required at publish or at invite. **UNKNOWN.**
- Whether narration is synced to the manuscript. **UNKNOWN.**
- The exact provider-route map in `story-ai`. **UNKNOWN.**
- Whether the three defects in `BOT-FIXES-REMAINING.md` remain in `story-bot` v51. **UNKNOWN.**
- Whether the reported fields that do not save still fail to save. **UNKNOWN.**
- Whether the live app works on a phone. **UNKNOWN** — no phone test has been reported since the restyle was specified.

---

# 14. REQUIRED COMPLETION REPORT

Every piece of work ends with a report in exactly this form:

1. **Branch** and **commit**.
2. **Files changed**, with the diff reviewed.
3. **What was verified** — and how each item was checked.
4. **What is USER-REPORTED or INFERRED**, kept separate from the above.
5. **Tests run**, and their outcome.
6. **What was not tested**, and why.
7. **Outstanding risks**, including anything that could affect existing manuscripts.
8. **The next single step.**

A commit is not a fix. A CI pass is not phone testing. A function response is not a completed batch.

---

# 15. THE ONE RULE THAT OUTRANKS THE OTHERS

**Protect the existing writing above everything.** Twelve stories, eighteen saved versions, five novel chapters and the pre-existing backup tables are the only copies that exist. No feature, no fix, no bot run and no consolidation is worth one of them.

If a step cannot be completed safely, **STOP** and report.

---

*Verification pass run read-only against `curtisweal-cmd/storyvs` at `7431ba40` and Supabase project `zneearpfdxhtongxzynd`. No code, schema, data, secret or deployment change was made. This document consolidates the supplied handover; it does not replace `HANDOVER.md`, `OPERATIONS_README.md` or `BOT-FIXES-REMAINING.md`, all of which remain authoritative and are preserved unchanged.*
