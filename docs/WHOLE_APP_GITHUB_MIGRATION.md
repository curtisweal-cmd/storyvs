# Whole-app GitHub source-of-truth migration

Status: **in progress — source synchronization only; not a production deployment**.

This document is the migration ledger for making `curtisweal-cmd/storyvs` the canonical, reproducible source repository for the complete StoryVerse application.

## What “whole app” means

GitHub must contain the complete version-controlled source and rebuild/deployment instructions for:

- The canonical mobile-first frontend and its assets.
- Every Supabase Edge Function and its source dependencies.
- Every database schema migration, database function, trigger, policy, and required seed/configuration script.
- Supabase project configuration, function JWT settings, scheduled jobs, and safe setup instructions.
- Authentication and storage configuration instructions (never private user content).
- AI provider integration code, the two novel bots, review pipeline, narration, save/sync, and payment/billing code.
- Automated checks, test scripts, acceptance tests, CI workflows, and operational runbooks.
- Product requirements, standing orders, security rules, known blockers, and release/rollback procedures.

GitHub is the source of truth for code and configuration. A live deployment is not considered synchronized merely because a file exists in GitHub: compare deployed versions, record evidence, and test before changing production.

## Live Supabase inventory (checked 2026-12-22)

Connected project: `zneearpfdxhtongxzynd` (ACTIVE_HEALTHY).

Ten active Edge Functions were returned by Supabase:

| Function | Live version | JWT verification | Migration status |
|---|---:|---|---|
| `story-ai` | 30 | enabled | Source synchronized in this migration branch |
| `story-bot` | 49 | disabled; function authenticates its schedule token | Already matched repository source at audit time |
| `story-review` | 9 | disabled; function authenticates its schedule token | Entry point synchronized; deployed shared dependency snapshot preserved separately |
| `story-series` | 19 | disabled in live project | Entry point synchronized; configuration mismatch requires review |
| `story-save` | 1 | enabled | Added from deployed source in this migration branch |
| `story-narration` | 4 | enabled | Already matched repository source at audit time |
| `story-media` | 14 | enabled | Already matched repository source at audit time |
| `payments` | 17 | disabled | Already matched repository source at audit time |
| `storyverse-billing` | 12 | enabled | Updated from deployed source in this migration branch |
| `storyverse-billing-webhook` | 9 | disabled | Already matched repository source at audit time |

### Edge Function source sync performed in this branch

The branch `sync/live-supabase-functions` captures deployed source for:
- `story-ai` v30
- `story-series` v19
- `story-review` v9
- `story-save` v1 (new repository file)
- `storyverse-billing` v12

Five other function entry points matched the repository at audit time: `story-bot` v49, `story-narration` v4, `story-media` v14, `payments` v17, and `storyverse-billing-webhook` v9.

**Shared dependency discrepancy:** the deployed `story-review` v9 bundle contains an `_shared/ai.ts` snapshot that differs from the current shared file used by `story-bot` v49. The review-specific deployed copy is preserved at `supabase/deployed-snapshots/story-review-v9/_shared/ai.ts`. Do not overwrite the canonical shared dependency or redeploy either function until this difference is reviewed.

### Configuration discrepancy requiring review

The current `supabase/config.toml` says `story-series` has `verify_jwt = true`, while Supabase reports the live function has JWT verification disabled. Do not silently change either side. Review the function's own schedule-token authentication and the intended release lock, then explicitly reconcile the config and live setting.

The current config explicitly lists only a subset of deployed functions. Reconcile all ten function settings in a reviewed change.

## Database migration inventory

Supabase reports 37 applied migration entries in the connected project, with the latest live migration version `20261222060835` (`reconcile_novel_chapters_store`).

**Not yet verified:** one-to-one parity between all 37 live migration entries and committed files under `supabase/migrations/`. This must be audited by exact version/name and file contents. Do not generate replacement migrations from guesses, replay production-only patches blindly, or apply migrations as part of this documentation/source sync.

Known history divergence and preservation-sensitive patches must remain explicit. In particular, validate the existing bot manuscript preservation/append-only protections against the actual live schema before any migration or deployment.

## Data and secrets boundary

The following are runtime/production state, not source files to commit to a Git repository:

- User accounts, authentication credentials/sessions, private drafts, manuscripts, comments, and user-generated content.
- Uploaded images, artwork, audio, and other Storage objects.
- Production database rows and payment/customer records.
- API keys, service-role keys, signing secrets, webhook secrets, bot schedule tokens, and other credentials.

GitHub must contain safe schema/configuration/setup instructions and environment-variable **names**, not secret values or private user data. Production data remains in its protected hosted services unless a separate, explicit, secure backup/export plan is approved. Never commit a database dump containing real user data.

## Remaining whole-app migration gates

1. **Frontend inventory:** enumerate every tracked asset, script, stylesheet, manifest, service worker, and deployed Pages artifact; identify the single canonical frontend and verify its build output.
2. **Edge Functions:** compare all deployed source files and shared dependencies with the branch, review the preserved story-review dependency divergence, reconcile JWT settings, and add exact deployment instructions.
3. **Database:** compare all 37 live migration entries to repository files; identify live-only schema changes, RPCs, triggers, RLS policies, grants, and scheduled jobs; create reviewed, non-destructive source records.
4. **Storage:** inventory buckets, object policies, upload/download code, retention, and private/public access. Record configuration, not users' files.
5. **Auth and integrations:** document providers, redirect URLs, email templates/limits, Stripe mode/webhooks, AI providers, and required environment-variable names without recording secrets.
6. **Automation:** capture cron schedules, bot locks, budgets, approval requirements, and rollback procedures. Bot locks stay CLOSED until the existing acceptance gates are proven.
7. **Tests and deployment:** add reproducible static, unit, database-contract, and browser/mobile checks; verify GitHub Actions; document how Pages and Supabase deploy from a clean checkout.
8. **Data recovery:** define a separate encrypted backup/restore plan for production data. Do not move production data into the public repository.
9. **Final parity gate:** demonstrate that a clean checkout can rebuild the frontend and reproduce the backend configuration, then compare deployed commit/version identifiers and run the phone acceptance tests. No completion claim before evidence exists.

## Safety constraints

- Source synchronization does not deploy code or alter production services.
- Do not enable autonomous novel writing, cron schedules, payment collection, or new public endpoints as a side effect of repository migration.
- Do not merge unrelated draft PRs or bypass the existing sequential acceptance gates.
- Do not commit secrets, production data, or private manuscripts.
- Keep the StoryVerse continuity and standing-order records in this repository; chat is not the only record.
