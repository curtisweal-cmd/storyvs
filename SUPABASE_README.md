# StoryVerse — Supabase backend reference

> **Audit snapshot: 2026-12-22.** This document records what was visible in the connected Supabase project and repository at the time of the audit. It is an inventory and handoff, not proof that the GitHub checkout can recreate production. Re-audit before deployment.

## Project identity

- Supabase project ref: `zneearpfdxhtongxzynd`
- Project status at audit: `ACTIVE_HEALTHY`
- Region: `us-east-1`
- PostgreSQL: major version 17 (reported database version `17.12.0.009`)
- Project URL: `https://zneearpfdxhtongxzynd.supabase.co`
- App URL recorded in repository: `https://curtisweal-cmd.github.io/storyvs/`
- Repository: [curtisweal-cmd/storyvs](https://github.com/curtisweal-cmd/storyvs)

Never commit access tokens, database passwords, JWT secrets, service-role keys, provider API keys, webhook signing secrets, user data, or production exports.

## What Supabase provides

The app uses Supabase for:
- Postgres database and schema.
- Authentication (email/password is described by the current repository README).
- Row Level Security (RLS) and database functions/triggers.
- Edge Functions for AI writing, bots, review, series, saving, narration, media and payment workflows.
- Storage for artwork and narration audio.
- Scheduled bot orchestration through pg_cron and a protected schedule-token mechanism.

This list describes observed architecture; it does not imply every feature is enabled or safe for public launch.

## Live Edge Functions observed

The Supabase dashboard inventory returned these 10 deployed functions:

| Function | Deployed version | JWT verification reported |
|---|---:|---|
| `story-ai` | 30 | true |
| `story-bot` | 49 | false |
| `story-review` | 9 | false |
| `story-series` | 19 | false |
| `story-save` | 1 | true |
| `story-narration` | 4 | true |
| `story-media` | 14 | true |
| `payments` | 17 | false |
| `storyverse-billing` | 12 | true |
| `storyverse-billing-webhook` | 9 | false |

JWT=false is not authentication by itself. Each such endpoint must enforce its own intended authentication, such as a Stripe signature or the bot schedule token. Do not expose an endpoint merely because it is deployed.

### Function responsibilities (based on names and repository code)

- `story-ai`: authenticated AI writing requests and credit/usage integration.
- `story-bot`: scheduled autonomous novel-writing orchestration.
- `story-review`: internal review stage called by the bot pipeline.
- `story-series`: series-related AI workflow.
- `story-save`: authenticated story save path.
- `story-narration`: authenticated narration service; browser/device speech is the default product direction, with external TTS optional only when deliberately configured.
- `story-media`: media-related operations.
- `payments`: credit-pack payment workflow and its webhook handling.
- `storyverse-billing`: authenticated membership checkout/portal workflow.
- `storyverse-billing-webhook`: Stripe membership webhook receiver.

Confirm exact request/response contracts and source parity against the deployed code before changing any function.

## Critical repository parity warning

The audit found a material difference between the live project and the default GitHub `main` branch:

- Live Supabase reports **38 applied migration-history entries**.
- GitHub `main` contains **16 SQL migration files** in `supabase/migrations/`.
- Live Supabase reports **10 Edge Functions**.
- The previous repository tree audit found only **9 Edge Function directories on `main`**.
- Branch/PR #25 was created to synchronize deployed Edge Function entrypoints and add a migration/parity inventory. It is a draft PR and is not merged into `main`.
- Exact one-to-one comparison of all live migration SQL with repository migration files has not been completed.
- A clean checkout has not been proven to recreate the live database and functions.
- `supabase/config.toml` on `main` says `story-series.verify_jwt = true`, while the live function inventory reported `verify_jwt = false`. Do not silently change either side; investigate the intended authentication contract first.

**Therefore, GitHub main is not currently a verified, complete backup or reproducible source of the live Supabase backend.** Do not run `supabase db push` or deploy every function from an unverified checkout.

## Database objects observed

The live project includes, among other objects, these application areas:

- Accounts and creator profiles: `profiles`, `admins`.
- Stories and manuscripts: `stories`, `novels`, `novel_chapters`, `novel_chapter_versions`, `novel_state`, `novel_story_sync_state`.
- Chapter/editor history: `story_chapters`, `story_sections`, `story_versions`, `story_chapter_versions`.
- AI bot pipeline and budget: `bot_config`, `bot_batches`, `bot_daily_words`, `bot_writing_store`, `bot_budget_ledger`, `ai_spend`, `library_ai_budget`.
- Community and creator features: `ideas`, `art`, `collaboration_forums`, `collaboration_posts`, `collaboration_comments`.
- Usage, wallet and commerce: `wallets`, `purchases`, `creator_rewards`, `story_views`, `storyverse_subscriptions`, `storyverse_ai_usage`, `storyverse_billing_events`.

There are also backup/reconciliation tables in the live database. The list above is not a complete schema export. Generate and commit a reviewed schema snapshot and every required migration only after resolving the live-vs-repo migration history safely.

### Database automation and triggers observed

- Two pg_cron jobs exist: `story-bot-dark-fantasy-every-3h` and `story-bot-romance-every-3h`. Both were **inactive** at the audit.
- Triggers observed include bot writing-state capture, novel-to-story synchronization, creator reward processing, story version synchronization, chapter version archival, chapter word-count updates, and keeping the three most recent story versions.
- Security-definer RPCs observed include bot batch claiming, admin checks, library AI budget reservation/settlement, purchase recording, schedule-token functions, wallet/credit operations, story publishing gate, and view logging. Review execute grants and caller identity for every one.

Do not activate bot schedules or autonomous writes as part of documentation work.

## Storage buckets observed

| Bucket | Public | Size limit | Allowed MIME types |
|---|---|---:|---|
| `art` | yes | 5 MiB | JPEG, PNG, WebP, GIF |
| `narrations` | no | 25 MiB | MP3 |

The public artwork bucket means its objects are publicly retrievable. The narration bucket is private. Confirm object-level policies, signed URL handling, retention, and ownership checks before release.

## RLS and security audit notes

The live Supabase linter reported warnings at audit time. These are not all necessarily exploitable, but each needs an owner and disposition:

1. `public.sv_log_view(bigint)` is a SECURITY DEFINER function executable by the `anon` role. Verify that public invocation is intentional; otherwise revoke anon execute or redesign the function.
2. Supabase Auth leaked-password protection was disabled.
3. Multiple permissive RLS policies exist on several tables, including `art`, `ideas`, `profiles`, `stories`, `purchases`, `story_views`, and `storyverse_subscriptions`. Consolidate only after testing the exact access behavior.
4. Twenty-one tables were flagged as RLS enabled with no policies. Some may be deliberately service-role-only; confirm table grants, API exposure, and service-role usage rather than blindly adding public policies.
5. Seven foreign keys were flagged without covering indexes.
6. Several RLS policies were flagged for repeated per-row auth function evaluation.
7. Backup tables without primary keys and unused indexes were also reported.

Do not disable RLS to make the app work. Do not add broad `anon` or `authenticated` policies as a shortcut. Capture the current policies and grants before any changes.

## Environment variables and secrets

Source inspection found references to the following environment-variable names. This is a **code-derived list**, not confirmation that every variable is currently configured in Supabase:

- Core: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `APP_URL`.
- AI providers/models: `AI_ORDER`, `AI_MODEL`, `AI_MAX_ATTEMPTS`, `AI_BACKOFF_MS`, `AI_MAX_BACKOFF_MS`, `GEMINI_API_KEY`, `GEMINI_MODEL`, `GEMINI_FALLBACK_MODELS`, `GROQ_API_KEY`, `GROQ_MODEL`, `MISTRAL_API_KEY`, `MISTRAL_MODEL`, `OPENROUTER_API_KEY`, `OPENROUTER_MODEL`.
- Bot controls: `BOT_SCHEDULE_TOKEN`, `BOT_AUTONOMOUS_WRITES_ENABLED`, `BOT_ABANDON_AFTER_HOURS`, `BOT_MAX_CHAPTER_WORDS`, `BOT_MAX_REWRITES`, `BOT_MIN_CHAPTER_WORDS`, `BOT_MONTHLY_BUDGET_CENTS`, `BOT_NOVEL_LENGTH_CHAPTERS`, `BOT_DAILY_BUDGET_CENTS`, `CLOUDFLARE_PAID_PLAN`, `BOT_TARGET_CHAPTER_WORDS`.
- Narration/voice integrations: `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `HEYGEN_API_KEY`, `HEYGEN_TTS_MODEL`.
- Stripe: `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_BILLING_WEBHOOK_SECRET`, `STORYVERSE_PLUS_PRICE_ID`.

Set and rotate secrets only in Supabase Edge Function Secrets (or an approved secret manager). Never paste their values into GitHub, issue comments, documentation, browser code, or chat. The public/anon Supabase key may be used by a browser client only when RLS and grants are correctly configured; service-role keys must remain server-side.

## Safe local setup

Prerequisites: Git, Node.js (for frontend checks), and the Supabase CLI.

1. Clone this repository and inspect the current branch and migration files.
2. Use a separate Supabase development project for experiments. Do not link a local checkout to production by default.
3. Configure local environment values using an ignored `.env.local` or Supabase local secrets. Never commit it.
4. Start with `supabase start` for local development if Docker is available.
5. Review migration history and the schema before applying any migration.
6. Run frontend syntax/tests and backend tests locally.
7. Apply migrations only to a disposable development project first.
8. Deploy functions only after source parity, secrets, auth settings, and integration tests have been reviewed.

The repository's existing README contains a quick-start command sequence, but that sequence must not be treated as safe for production until the migration discrepancy documented above is resolved.

## Required completion checklist

- [ ] Export and reconcile all 38 live migration-history entries with version-controlled migrations.
- [ ] Capture a reviewed schema snapshot: tables, columns, constraints, indexes, grants, RLS policies, views, RPCs, triggers, extensions and storage policies.
- [ ] Confirm every deployed function's complete source and shared dependencies are represented in Git.
- [ ] Reconcile `verify_jwt` settings and function-level authentication.
- [ ] Document Auth providers, redirect URLs, email templates and password-security settings.
- [ ] Document Storage policies and backup/retention.
- [ ] Document cron schedules, token rotation, and why both bot jobs are inactive.
- [ ] Resolve or explicitly accept each Supabase linter warning.
- [ ] Prove a clean development project can be built from the repository.
- [ ] Run end-to-end tests for signup, save/sync, AI writing, version restore, narration, media, and payment test mode.
- [ ] Only then consider a production deployment, with a reviewed rollback plan.

## Audit boundary

This document records metadata and security findings. It intentionally excludes user records, story manuscripts, private files, database passwords, JWTs, service-role keys, provider keys, and webhook signing secrets.
