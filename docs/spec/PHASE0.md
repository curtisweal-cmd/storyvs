# PHASE 0 — INSPECTION REPORT

**Date:** 24 December 2026
**Repo:** curtisweal-cmd/storyvs
**Inspected by:** Claude (builder)
**Status of the inspection: PARTIAL. This is not a completed Phase 0.**

Nothing in this report is a claim that any feature works. It records what was read and what was not.

---

## 1. Observed

### Repository

- `main` is at `7ea0c59` (merge of PR #59, `fix/bot-restart`, 23 Dec 16:23).
- 30 branches exist. `main` is not protected.
- A `spec-handover` branch was created for this handover (`9895aec`).

### The two commits on `feat/floating-bot-wheel`

- `13053e8` (23 Dec 22:10) — floating Bot Wheel and one shared copy of the 20 core writing rules.
- `9cebb96` (23 Dec 00:19) — chapter-length config schema and loader v2.

The branch is **frozen** and **not merged**. It is 2 commits ahead of `main`, nothing behind.

### Rule injection — read, not run

`supabase/functions/_shared/writing-rules.ts` is a single authoritative rule set, imported by `story-bot`, `story-review`, `story-ai` and `story-series`. It exports `rulesBlock()`, `rulesReminder()` and `withRules()`, and stamps `WRITING_RULES_VERSION = "2026-12-23.1"` onto batches. This satisfies the requirement that the rules reach generation rather than only appearing on screen.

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

---

## 3. Partially inspected

| Item | What was read | What was not |
|---|---|---|
| Supabase schema | 10 tables, row counts for 6 | ~29 tables; all column detail; RLS policies |
| `feat/floating-bot-wheel` | Both commit messages, `writing-rules.ts`, `CHAPTER-LENGTH-CONFIG.md` | The wheel UI code, `bot_batches.wheel_settings`, the config loader source |
| Repository | Branch list, root file list | `supabase/functions/**` beyond two files, app source, `sql/` |

---

## 4. Not inspected

- Live application (no deploy read, no running app tested).
- Open pull requests. (30 branches exist; PR state was not read.)
- AI providers and call paths — how many, which, how invoked, keys.
- Ten test stories — contents.
- Six classic stories — presence, and any rights/attribution field.
- Seventeen saved versions — **the plan says 17, the database shows 15 in `story_versions`.** This discrepancy is unexplained and matters.
- Deployment environment (Vercel project, env vars, build).
- Existing writing page behaviour.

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

1. **The 17-versus-15 version count.** The work order says 17 saved versions; the database shows 15. Either two were lost, or the number always referred to something else. Must be settled before any migration touches `story_versions`.
2. **No backup of the versions table has been verified.** The work order requires it before migration. It has not been taken.
3. **`main` is unprotected**, with 30 branches and no PR state read. A merge could overwrite working code.
4. **`story_chapters` and `story_sections` are empty.** Only 15 version rows and 3 novels exist, so there is little real writing data to test continuity against.
5. **Two systems in one database.** Reader-app and novel-writer tables share a project; isolation testing is required before any claim about privacy.

---

## 8. Recommendation

1. **Take the backup first** — export `story_versions` (15 rows), `novels`, `stories`, `novel_story_sync_state` before any migration. This is the work order's own condition.
2. **Settle the 17-versus-15 discrepancy** with Curtis before touching that table.
3. **Correct `story-bot`'s chapter-length constants** to the locked 2,200–5,000 range and make them a soft signal; move the numbers into config, not code.
4. **Patch `writing-rules.ts`** — relabel R-20, add severity per rule. No rebuild.
5. **Finish the remaining Phase 0 items** (live app, PRs, providers, classics, deploy, test-story contents) before S1 starts.
6. **Do not begin S1–S10** until Phase 0 is complete and Curtis has approved the report.

---

## 9. Evidence

- Branch list and `main` SHA: GitHub, read 24 Dec 2026.
- Commit SHAs and messages: `feat/floating-bot-wheel`.
- File contents: `writing-rules.ts`, `CHAPTER-LENGTH-CONFIG.md` at `9cebb96`.
- Row counts: Supabase `zneearpfdxhtongxzynd`, read 24 Dec 2026.

Every item in section 4 is a gap in this report, not a claim.
