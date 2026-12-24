# Phase 0: closed

**Approved by Curtis on 23 December 2026, 22:57 (Regina time)**, by voice in the project chat: "Oh, I'll approve it. Yeah.", then "Proceed with phase one then?" and "Proceed". The approval came before the checks below were finished, so anything new in them was reported to Curtis afterwards.

Everything here was read only. Nothing live was changed.

## Items PHASE0.md left open

| Item | Result |
|---|---|
| Backup still good | Yes. All 10 stories and 15 saved versions had the same fingerprints at 04:58 UTC on 24 Dec as when the backup was taken. |
| 15 versions, not 17 | Settled: Curtis deleted three versions, story 6 and the test book on purpose. |
| Live app | Published from `main` at `3a25a23`, and the publish succeeded. The same code, run from a local copy without signing in, starts with no errors. The live address itself could not be opened from here, and signed-in screens were not run. |
| Pull requests | 57 closed. The only one open was #64, the test copy, which is not for merging. |
| Deployment | GitHub Pages from `main`. `story-bot` and `story-review` go live through a workflow started by hand. |
| AI connections | Writing assistant: Groq, OpenRouter, then Gemini last. Bots: the same order, with reviews pinned to Gemini. The live `story-ai` and `story-save` match the repo. |
| Audit of 22 Dec | Its most serious finding is fixed: `story-series` now refuses callers without the schedule token. Both bot schedules are off. |
| Storage | Two buckets, `art` (public) and `narrations` (private), both empty. |
| Access rules | Every public table has row-level security on. |
| Five live-only database functions | Recorded in `phase0/live-functions.sql`. Fingerprints match the live ones. |
| Migrations, by content | Compared by object name. Three files in the repo were never applied: chapter sync (`202612220001_manuscript_chapter_sync`), genre lock and publish guard (`202612220002`), and PayPal orders (`202612220004`). `sv_month_ai_spend_cents` is missing too. No app or function code calls any of them except the PayPal functions, which are not deployed. |

## Still true, and carried forward

1. **The writing assistant ignored the author's request.** The app sent what the author typed, and the server never read it. It also sent line breaks as the letters `\n`, and cut any passage over 6,000 characters. Fixed in Phase 1 (`PHASE1.md`), not live yet.
2. **Deleting a story is final.** Its versions go with it until the Recovery bin (D-06) is built.
3. **Stories 10, 19, 29 and 30 have no saved version.** The backup is their only other copy.
4. **The six classic tales are not in the app or the repo**, and there is no rights record for them. The bots need them in Phase 3.
5. **Any signed-in person can turn on free beta Plus** (100 AI generations a month) through `sv_activate_beta_plus`, not only the two named testers.
6. `main` is not protected, and a merge to it republishes the live app.
7. The full master handover is not in the repo. Phases 2, 4 and 5 are not named in anything found.
