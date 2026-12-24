# Code on every branch, compared with main

Read 24 Dec 2026 against main `7ea0c59`. Read-only: no branch was merged, changed or deleted.

**62 branches** (including main). **35 have nothing that isn't already in main.** **26 have code main
doesn't** (listed below). Plus `feature/story-editor-workflow`, which shares no history with main at all.
"Ahead" counts non-merge commits not in main. "Behind" counts main commits the branch lacks.

## Needs a decision before any reuse

| Branch | What it holds | Verdict |
|---|---|---|
| `safety/story-context-commit` (PR #45) | Replaces `_shared/story-context.ts` with the word `PLACEHOLDER_CONTEXT` | **Never merge.** It would break every bot's instructions |
| `sync/live-supabase-functions` | A **snapshot of the deployed `story-review` v9** source, plus `docs/WHOLE_APP_GITHUB_MIGRATION.md` (live backend inventory) | **High value for Phase 0:** the only copy of live function code in GitHub. Read it for live-vs-repo comparison |
| `safety/standing-orders-enforcement`, `safety/storyverse-audit-remediation` | `supabase/patches/storyverse-bot-safety.sql`: append-only bot writes and RLS on the four backup tables. Deliberately a patch, not a migration. Also story-bot and story-series edits | **Review in Phase 1.** A safety patch that was never applied from the repo |
| `priority-1-writing-studio` (PR #47) | Separate `writing-studio.html`, phone-voice read aloud, offline recovery, and a migration creating `story_chapters`, `story_sections` and `story_chapter_versions` (chapters deleted automatically with their story) | Its tables appear to exist live, so its migration was probably applied without a merge. **Reconcile in Phase 0.** Re-check the UI against the Writing Studio spec |
| `story-context-atomic-save` | 101 commits, 15 files, including a `lib/story-context.*` module | Largest unmerged body of work. **Inspect before Phase 1** (Writing Studio and story context) |
| `feature/story-editor-workflow` | 13 commits on a separate history: writing school, background music, story plan | Early app line. Probably superseded. Unverified |

## Bot engine fixes not in main (check against main's current bot code in Phase 3)

`fix/pipeline-review-safeguards`, `fix/story-chapter-persistence`, `fix/gemini-retry-backoff`,
`work/canonical-storyverse`, `sync/story-bot-v49-to-main` and `fix/schedule-unschedule-legacy-jobs`
all edit `story-bot`, `story-review`, `_shared/ai.ts` or `schedule.sql`. Main has moved on more than 190
commits since each one, so their fixes may already be in main in another form. **Unverified.**

## Small app fixes from 20–22 Dec (index.html only)

`fix/signup-email-confirmation`, `fix/library-auth-session-restore`, `fix/library-independent-loading`,
`beta/text-backup-autosave`, `fix/phase1-cloud-story-id-parsing`, `storyverse-priority1-storage`,
`repair/phase1-writing-library`, `miniature-happiness` and `pages-copy-svg-favicon`. Whether each fix
reached main in another form is **unverified**. Check each against the phone checklist items it touches.

## Docs and this session

- `spec-handover`: specification, decisions and Phase 0 tools (docs only).
- `feat/floating-bot-wheel`: Bot Wheel prototype, **frozen**, not to be merged as is.
- `release/beta-acceptance-gates-2026-12-22`: one status document.

## Full list (ahead | behind | files changed | last commit | branch | first files)

```
101|208|15|2026-12-22|story-context-atomic-save|BOT_SYSTEM.md index.html lib/story-context.js lib/story-context.ts 
13|357|0|2026-12-19|feature/story-editor-workflow|
11|297|1|2026-12-20|repair/phase1-writing-library|index.html 
11|29|6|2026-12-23|priority-1-writing-studio|.github/workflows/pages.yml index.html service-worker.js fn/story-ai/index.ts 
8|203|4|2026-12-22|safety/standing-orders-enforcement|supabase/config.toml fn/story-bot/index.ts fn/story-series/index.ts supabase/patches/storyverse-bot-safety.sql 
7|193|7|2026-12-22|sync/live-supabase-functions|docs/WHOLE_APP_GITHUB_MIGRATION.md supabase/deployed-snapshots/story-review-v9/_shared/ai.ts fn/story-ai/index.ts fn/story-review/index.ts 
7|202|4|2026-12-22|safety/storyverse-audit-remediation|STORYVERSE-ORDERS.md supabase/config.toml fn/story-bot/index.ts fn/story-series/index.ts 
6|212|6|2026-12-21|fix/pipeline-review-safeguards|BOT_SYSTEM.md fn/_shared/ai.ts fn/story-bot/index.ts fn/story-review/index.ts 
5|0|9|2026-12-23|spec-handover|docs/spec/DECISIONS-2026-12-24.md docs/spec/HANDOFF.md docs/spec/PHASE0.md docs/spec/phase0/01_inventory.sql 
5|208|2|2026-12-21|fix/story-chapter-persistence|index.html fn/story-bot/index.ts 
3|193|3|2026-12-22|work/canonical-storyverse|index.html fn/_shared/story-context.ts fn/story-bot/index.ts 
3|195|3|2026-12-22|sync/story-bot-v49-to-main|fn/_shared/ai.ts fn/_shared/story-context.ts fn/story-bot/index.ts 
2|0|12|2026-12-23|feat/floating-bot-wheel|BOT-WHEEL.md CHAPTER-LENGTH-CONFIG.md assets/bot-wheel.js index.html 
2|208|1|2026-12-21|fix/schedule-unschedule-legacy-jobs|supabase/schedule.sql 
2|323|3|2026-12-20|miniature-happiness|.github/workflows/pages.yml favicon.svg index.html 
1|113|1|2026-12-22|fix/signup-email-confirmation|index.html 
1|189|1|2026-12-22|fix/library-auth-session-restore|index.html 
1|189|1|2026-12-22|fix/library-independent-loading|index.html 
1|190|1|2026-12-22|release/beta-acceptance-gates-2026-12-22|BETA-ACCEPTANCE-STATUS-2026-12-22.md 
1|193|1|2026-12-22|beta/text-backup-autosave|index.html 
1|197|1|2026-12-22|safety/story-context-commit|fn/_shared/story-context.ts 
1|197|1|2026-12-22|supabase/reconcile-novel-chapters-store|mig/20261222060835_reconcile_novel_chapters_store.sql 
1|202|1|2026-12-22|fix/phase1-cloud-story-id-parsing|index.html 
1|211|2|2026-12-21|fix/gemini-retry-backoff|fn/_shared/ai.ts fn/story-review/index.ts 
1|233|1|2026-12-21|storyverse-priority1-storage|index.html 
1|322|1|2026-12-20|pages-copy-svg-favicon|.github/workflows/pages.yml 
```
