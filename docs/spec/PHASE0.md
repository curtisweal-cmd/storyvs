# PHASE 0 — INSPECTION REPORT

**Date:** 24 December 2026
**Repo:** curtisweal-cmd/storyvs
**Inspected by:** Claude (builder)
**Status: CLOSED. Approved by Curtis on 23 December 2026 (Regina time). See `PHASE0-CLOSED.md` for the approval and the items finished after this report.**

The report below is as first written, when the inspection was still partial.

Nothing in this report is a claim that any feature works. It records what was read and what was not.

---

## 1. Observed

### Repository

- `main` is at `7ea0c59` (merge of PR #59, `fix/bot-restart`, 23 Dec 16:23).
- 30 branches exist. `main` is not protected.
- A `spec-handover` branch was created for this handover (`93051e1`).
- The root holds ~50 markdown documents (`S₁X-*`, `BOT-*`, `AUDIT-*`) plus `index.html`, `sql/`, `docs/`, `scripts/`, `supabase/`.

### The two commits on `feat/floating-bot-wheel`

- `13053e8` (23 Dec 22:10) — floating Bot Wheel and one shared copy of the 20 core writing rules.
- `9cebb96` (23 Dec 00:19) — chapter-length config schema and loader v2.

The branch is **frozen** and **not merged**. It is 2 commits ahead of `main`, nothing behind.

### Edge Functions present (14) — read, not run

`_shared`, `manuscript-backup`, `payments`, `paypal-checkout`, `paypal-webhook`, `story-ai`, `story-bot-decision`, `story-bot`, `story-media`, `story-narration`, `story-review`, `story-save`, `story-series`, `storyverse-billing`, `storyverse-billing-webhook`.

Writing-engine functions: **story-bot** (generation), **story-review** (review), **story-ai** (assist), **story-series** (organise). Providers named in the repo: Gemini (generation), Stripe and PayPal (payments). The call paths themselves were not read.

### Rule injection — read, not run

`supabase/functions/_shared/writing-rules.ts` is a single authoritative rule set, imported by `story-bot`, `story-review`, `story-ai` and `story-series`. It exports `rulesBlock()`, `rulesReminder()` and `withRules()`, and stamps `WRITING_RULES_VERSION = "2026-12-23.1"` onto batches. `rulesReminder()` is appended at the end of long prompts so the rules survive large contexts. This satisfies the requirement that the rules reach generation rather than only appearing on screen.

### Chapter-length config — read, not run

`CHAPTER-LENGTH-CONFIG.md` records the honest state: schema and loader are in the repo, they type-check, routing is **not** wired, and no config values exist because the workbook was not available to that session.

### Supabase — read via the connector

Project `zneearpfdxhtongxzynd`, us-east-1, postgres 17, status ACTIVE_HEALTHY.

| Table | Rows |
|---|---|
| `stories` | 10 |
| `story_versions` | 15 |
| `novels` | 3 |
| `novel_story_sync_state` | 2 |
| `story_chapters` | 0 |
| `story_sections` | 0 |

- Table count observed: **10 of ~39**. The listing was truncated; the rest were not read.
- Row-level security is enabled on every table examined.

### The ten stories in `stories` — title list read

All ten have a genre and a body. Four genres are in use. None is published. Bodies range from 3,265 to 79,071 characters.

| id | Title | Genre | Body (chars) |
|---|---|---|---|
| 4 | The Mage Who Charged One Coin | Fantasy | 9,900 |
| 5 | The Woodcutter Who Could Lift the Stars | Romance | 54,953 |
| 10 | The Lanterns of Willowmere | Fantasy | 3,265 |
| 16 | Demonspawn | Fantasy | 12,190 |
| 17 | Romance Bot | Romance | 5,254 |
| 18 | Echoes of the Skyline | Romance | 79,071 |
| 19 | The Gloamspire Covenant | Fantasy | 18,604 |
| 26 | The Ashen Covenant | Other | 13,764 |
| 29 | The Ashen Covenant (unapproved draft, chapter 2) (recovered) | Science fiction | 35,506 |
| 30 | The Ashen Covenant (unapproved draft, chapter 2) (recovered) | Science fiction | 4,345 |

Two entries share a title (29 and 30) and both are marked *recovered*. Ids 29 and 30 suggest earlier deletions. **These look like engine output, not the six classics.** No classic tale appears by title.

---

## 2. Conflicts found

### 2.1 Two projects hold the same writing engine, already separated

The Supabase project contains tables for two distinct systems:

- the **novel/bot writer** — `novels`, `novel_story_sync_state`, `story_chapters`, `story_sections`, `story_versions`, `bot_batches`;
- the **reader/library app** — `stories`, `story_series`, `story_views`, `creator_rewards`, `purchases`, `wallets`.

`stories` has 10 rows, which is the *Test Library* count. `novels` has 3. Whether the 10 test stories live in `stories` or in a separate Test Library is **not resolved by the schema alone**, and this affects the three-library requirement.

### 2.2 Hard-coded chapter length contradicts the locked spec

`story-bot` holds `BOT_MIN_CHAPTER_WORDS` 1800, `BOT_TARGET_CHAPTER_WORDS` 2000, `BOT_MAX_CHAPTER_WORDS` 2600 (~lines 71–73). Chapters under the minimum are rewritten and the batch fails if no rewrite reaches it; chapters over the maximum are trimmed.

This contradicts three locked decisions at once:

1. **Target 2000 is below the 2,200 floor.** The engine's default produces chapters the spec calls short.
2. **Chapter length is a soft signal**, never a blocker. The code blocks.
3. **A second failure flags and continues** (one repair attempt only). The code fails the batch.

The same three numbers also conflict with `max_rewrite_attempts: 2` if that value was carried from the YAML: the spec allows one repair pass.

### 2.3 Rule 20 is still sent as a writing rule

`writing-rules.ts` lists all 20 rules including R-20 Quality control, with no severity field. Under the locked ruling:

- 19 writing rules are in force; R-20 moves to **pipeline control**;
- 9 rules block, 5 are standard, 4 are advisory, 1 is frozen.

The file needs R-20 relabelled and a **severity per rule**. It does **not** need rebuilding: every rule still goes to every bot as an instruction, which is correct.

### 2.4 No classics or rights records exist

- No table matching `classic`, `reference` or `rights` exists. The only related table is `library_ai_budget`.
- `reference/` in the repo holds two files: a README about four **screen** reference pictures, and `studio-reference.html` — which the README itself calls an 11-byte placeholder containing the literal word `PLACEHOLDER` and recommends deleting.
- **None of the six classic tales is present as data or file.** The requirement that they be both readable stories and bot reference material is unmet in both places.
- The four screen reference pictures the README asks for are **not in the folder**.

### 2.5 The saved-version count is 15, not 17

`story_versions` holds **15** rows. The work order and the master package both say **17**. Unexplained. Either two rows were lost or the number always referred to something else.

Worse: `story_versions` has no `bot_id`, no `created_by` and no note field. Columns are `id`, `story_id`, `user_id`, `title`, `genre`, `description`, `body`, `story_plan`, `created_at`. It **cannot** record which bot made a change, yet the plan requires exactly that.

---

## 3. Partially inspected

| Item | What was read | What was not |
|---|---|---|
| Supabase schema | 10 tables, row counts for 6, full columns for `novels`, `story_chapters`, `story_versions` | ~29 tables; all RLS policies; `bot_batches` shape |
| `feat/floating-bot-wheel` | Both commit messages, `writing-rules.ts`, `CHAPTER-LENGTH-CONFIG.md` | The wheel UI code, `bot_batches.wheel_settings`, the config loader source |
| AI providers | Function list and provider names in the repo | Keys, call paths, model choice, cost, retry behaviour |
| Repository | Branch list, root file list, `supabase/functions` list | App source, `sql/`, `docs/`, `scripts/` |

---

## 4. Not inspected

- Live application — no deploy read, no running app tested, no URL opened.
- Open pull requests — 30 branches exist; PR state was not read, so it is unknown which are open.
- Deployment environment — Vercel project, env vars, build outputs. **Not read at all.**
- The `CHATGPT` audit findings and the `AUDIT-2026-12-22.md` document — present in the repo, not yet read.
- Whether the six classics were ever supplied as text files outside this repo.

---

## 5. Verified

**Nothing.** No feature has been verified as working by this inspection. Reading a file is not running it.

---

## 6. Unverified

Everything in the work order's locked settings, without exception:

- batches of 1, 3, 5 with default 3;
- chapter targets 2,200–5,000 applied individually;
- review after chapter 1, then every 5;
- save after each completed chapter;
- one repair attempt, then flag and continue;
- three versions, preview and restore;
- bot failure recovery (retry once, reassign, resume);
- memory isolation between novels;
- notifications and Continue Writing;
- publishing locked behind Curtis's authorization.

---

## 7. Risks

1. **No backup of the versions table has been taken.** The work order requires it before migration. It is the first task, not a later one.
2. **The 15-versus-17 discrepancy** must be settled before any migration touches `story_versions`.
3. **`story_versions` cannot record which bot made a change** — a locked requirement with no column to store it.
4. **The six classics do not exist** in either the database or the repo. Both uses — readable story and bot reference material — are unmet, and no rights record exists for them.
5. **`story_chapters` and `story_sections` are empty.** Only 15 version rows and 3 novels exist, so there is little real writing data to test continuity against.
6. **`main` is unprotected**, with 30 branches and no PR state read. A merge could overwrite working code.
7. **Two systems in one database.** Reader-app and novel-writer tables share a project; isolation testing is required before any claim about privacy.
8. **Two near-duplicate `stories` rows (29, 30)** marked *recovered*, both empty of publish state. Possible data-recovery debris.

---

## 8. Recommendation

1. **Take the backup first** — export `story_versions` (15 rows), `novels` (3), `stories` (10), `novel_story_sync_state` (2) before any migration. This is the work order's own condition.
2. **Settle three counts with Curtis**: 15 vs 17 versions; whether the 10 `stories` rows are the Test Library; and where the six classics should live.
3. **Correct `story-bot`'s chapter-length constants** to the locked 2,200–5,000 range and make them a soft signal; move the numbers into config, not code.
4. **Patch `writing-rules.ts`** — relabel R-20, add severity per rule. No rebuild.
5. **Add a version-provenance column** (or a side table) so a saved version can name the bot that made it.
6. **Finish the remaining Phase 0 items** — the live app, PR state, provider call paths, the deploy environment and the audit document — before S1 starts.
7. **Do not begin S1–S10** until Phase 0 is complete and Curtis has approved the report.

---

## 9. Evidence

- Branch list, `main` SHA and root contents: GitHub, read 24 Dec 2026.
- Commit SHAs and messages: `feat/floating-bot-wheel`.
- File contents: `writing-rules.ts`, `CHAPTER-LENGTH-CONFIG.md` at `9cebb96`; `reference/README.md` at `main`.
- Function list: `supabase/functions` at `main`.
- Row counts, columns and the ten story titles: Supabase `zneearpfdxhtongxzynd`, read 24 Dec 2026.

Every item in section 4 is a gap in this report, not a claim.
