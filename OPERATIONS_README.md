# StoryVerse — single source of truth and operations

**Last checked:** 2026-12-22  
**Canonical repository:** https://github.com/curtisweal-cmd/storyvs  
**Live app:** https://curtisweal-cmd.github.io/storyvs/  
**Supabase project:** `zneearpfdxhtongxzynd` (US East)

This is the single operational index for StoryVerse. Keep decisions, source inventory, backend parity, migrations, tests, release status and handoffs here. Do not maintain parallel status documents or treat old feature branches as alternate sources of truth.

## 1. Source-of-truth rules

- **GitHub `main`** is the reviewed source for the frontend, Edge Functions, shared modules, SQL, tests and operations documentation.
- **Supabase** is authoritative for what is actually running: schema, migration history, Auth, RLS, Storage, Edge Function versions/secrets and scheduled jobs.
- Compare the two before any production schema change or function deployment.
- Keep user manuscripts, accounts, private uploads, payment data and secrets in protected services. Never commit production data, service-role keys, JWT secrets, bot schedule tokens, AI keys or Stripe secrets.
- Consolidate related work in one short-lived branch and one PR. Do not create parallel branches for the same fix.
- Do not deploy to production, apply schema changes, enable bot schedules, unlock autonomous writing or alter payment settings without separate explicit approval.

## 2. Live Supabase inventory — 2026-12-22

Project status: **ACTIVE_HEALTHY**, PostgreSQL **17.12**.

### Deployed Edge Functions

There are **12 active functions**:

| Function | Live version | verify_jwt | GitHub source status |
|---|---:|---|---|
| `manuscript-backup` | 1 | true | Exact match |
| `payments` | 17 | false | Exact match |
| `story-ai` | 31 | true | Exact match |
| `story-bot` | 51 | false | Entrypoint differs; deployed context snapshot saved; shared AI module matches |
| `story-bot-decision` | 1 | true | Was missing; deployed entrypoint added in this branch |
| `story-media` | 14 | true | Exact match |
| `story-narration` | 4 | true | Exact match |
| `story-review` | 9 | false | Entrypoint and deployed shared-AI snapshot saved |
| `story-save` | 1 | true | Was missing; deployed entrypoint added in this branch |
| `story-series` | 19 | false | Entrypoint and deployed context snapshot saved |
| `storyverse-billing` | 12 | true | Deployed entrypoint snapshot saved; source differs |
| `storyverse-billing-webhook` | 9 | false | Exact match |

The exact deployed source snapshots and parity notes are in `supabase/deployed-snapshots/2026-12-22/`. They are audit evidence, **not deployment targets**. Do not overwrite newer canonical source with an older deployed snapshot without review.

The two missing active entrypoints, `story-bot-decision` and `story-save`, have been added under `supabase/functions/` from the deployed versions. Review their dependencies and CI before any deployment.

### Migration history

- Supabase reports **40 applied migration-history entries**.
- The previous repository inventory counted **16 checked-in SQL migration files**.
- These counts are not interchangeable. Live history and repository migrations remain unreconciled.
- Do not replay, regenerate, renumber or apply migrations based only on matching names or timestamps. Map each live version to exact reviewed SQL, identify live-only changes, and preserve the existing schema.
- A full schema snapshot and clean development-project rebuild remain open.

The 40 live migration-history entries:

| Version | Name |
|---|---|
| 20261218023306 | storyverse_setup |
| 20261218024257 | storyverse_credits |
| 20261218040029 | storyverse_grants |
| 20261218131235 | storyverse_update_with_check |
| 20261218131454 | storyverse_admin |
| 20261218133702 | storyverse_subscriptions |
| 20261219043434 | storyverse_ai_stories |
| 20261219043553 | storyverse_service_role_grants |
| 20261219043656 | storyverse_bot_character_names |
| 20261219112633 | storyverse_story_series |
| 20261219212631 | storyverse_story_versions |
| 20261219212633 | storyverse_story_plan |
| 20261219212636 | storyverse_views_rewards |
| 20261220003553 | story_versions_history |
| 20261220003720 | purchases_schema |
| 20261220003803 | trigger_function_hardening |
| 20261220080900 | create_collaboration_forums_posts_comments |
| 20261220081238 | allow_creators_to_read_own_story_views |
| 20261221003055 | priority_1_writing_studio |
| 20261221045319 | rename_stories_author_to_author_id |
| 20261221073215 | prepare_two_dedicated_library_novel_bots |
| 20261221104047 | storyverse_bot_budget_reservations |
| 20261221104215 | storyverse_bot_budget_functions |
| 20261221104302 | grant_storyverse_bot_service_role |
| 20261221111505 | sync_bot_novels_to_library_stories |
| 20261221144316 | storyverse_three_chapter_review_pipeline |
| 20261221144829 | bot_schedule_token_vault_and_cron_auth |
| 20261221145230 | require_three_approved_bot_chapters |
| 20261221145253 | secure_bot_schedule_token_rpc |
| 20261221210018 | reconcile_live_only_schema |
| 20261221210021 | preserve_bot_story_edits |
| 20261221210311 | correct_bot_story_sync_newline_escaping |
| 20261222005819 | atomic_story_versions |
| 20261222005959 | bot_batch_checkpoint_state |
| 20261222031256 | storyverse_manuscript_format_backup_20261221 |
| 20261222051259 | add_bot_writing_store |
| 20261222051436 | add_bot_store_views |
| 20261222060835 | reconcile_novel_chapters_store |
| 20261222115925 | story_bot_owner_approval |
| 20261222174934 | grant_bot_batch_decisions_to_service_role |

### Bot schedules and writing locks

- Two bot schedules exist: Dark Fantasy and Romance; both were observed **inactive**.
- No active series-bot schedule was observed.
- `story-bot` and `story-series` have hard release locks set to false and require the internal schedule token.
- Keep all schedules inactive and locks closed until ownership, append-only persistence, genre locking, review, publication consent, budget, rollback and phone-acceptance gates are proven.
- Never invoke a bot against production manuscripts as a test.

## 3. Outstanding code and schema fixes

### Genre lock — prepared, not applied

The live `public.novels` table has a `genre` column but no `genre_locked_at` or `genre_locked_by` columns and no genre-lock trigger. Existing novels have chapters, so the one-genre-per-book rule is not enforced by the database yet.

A reviewed patch is now stored at `supabase/patches/genre-lock-enforcement.sql`. It:
- adds lock metadata;
- locks existing novels using the first chapter timestamp without changing any existing genre;
- locks new novels on their first chapter insert;
- rejects genre changes after the lock and prevents clearing the lock.

**Not applied to production.** First test on a disposable development database, then reconcile the migration history and obtain explicit production-schema approval.

### Legacy series worker persistence

The current canonical `story-series` source has been synced from the deployed v19 behavior and corrects malformed escaping in the schedule-token parsing and chapter heading/body construction. Its hard release lock remains false, the live function has no active schedule, and it must stay closed.

The worker calls `append_story_with_versions`. The live RPC checks story ownership and stores versions, but it does **not** compare the expected prior manuscript body or enforce append-only prefix preservation. Do not unlock or schedule this worker until it uses a dedicated atomic append-only RPC with conflict detection and that RPC is tested in development.

### AI provider model and retries

- The current repository source contains no `gemini-2.5-flash` string.
- Shared bot AI source defaults to `gemini-3.8-flash` and includes `gemini-3.5-flash-lite` as a Gemini fallback.
- Retry/backoff logic is already present in `supabase/functions/_shared/ai.ts`; the deployed `story-bot` shared AI module matches the repository copy.
- Supabase secret values are not readable through this audit, so the configured `AI_MODEL` / `GEMINI_MODEL` values have not been independently verified. Do not change secrets blindly; verify them in the Supabase dashboard before any bot unlock.

### Security findings

- 21 tables have RLS enabled with no policies. The reviewed `novels` and `novel_chapters` grants show client roles have no DML access and `service_role` does; do not add blanket policies.
- `pg_net` is installed in the `public` schema.
- Supabase Auth leaked-password protection is disabled.
- The advisor flags `sv_log_view(bigint)` and `is_admin()` as SECURITY DEFINER. Their live definitions were inspected: `sv_log_view` only records a view for a published or owner-visible story and deduplicates signed-in views; `is_admin` returns whether `auth.uid()` is in `public.admins`. Preserve their intended callers; do not blanket-revoke.
- The health advisor returned no findings at this check.

## 4. Frontend and verification

- One canonical root `index.html`; do not add duplicate full-app frontends.
- Current `main` already contains second-person POV normalization, the third-person omniscient default, saved-context protection and account-session restoration. Do not reapply PR #21 or PR #30 blindly.
- Latest checked main commit before this consolidation: `1e5c3c5b0dec442f4174faf29ac121d0797c6748`.
- GitHub Actions on the previous checked main commit `0c77ff79d17c92585190cfb6d782980e2b4c43cb`: Validate StoryVerse **success**; GitHub Pages deploy **success**.
- Owner reported all beta tests passed on 2026-12-22. This is owner-reported acceptance, not an independent re-run of every phone/browser path by this audit.
- A successful Pages workflow does not prove Supabase source/schema parity.

## 5. Historical pull requests — do not merge blindly

These branches are substantially behind current `main`:

| PR | Subject | Current handling |
|---|---|---|
| [#15](https://github.com/curtisweal-cmd/storyvs/pull/15) | Bot manuscript safety | Preserve hard locks; compare safeguards against current live RPCs before reusing. |
| [#21](https://github.com/curtisweal-cmd/storyvs/pull/21) | Frontend/context | Relevant context/default changes are already in current `main`. |
| [#25](https://github.com/curtisweal-cmd/storyvs/pull/25) | Backend synchronization | Use as history only; current deployed source snapshots now live in this repo. |
| [#30](https://github.com/curtisweal-cmd/storyvs/pull/30) | Library session restoration | Session restore and login cloud refresh already exist in current `main`. |

Review unique changes individually; never merge a stale branch wholesale.

## 6. Release checklist

- [ ] Single canonical frontend; no duplicate entrypoints.
- [ ] All 12 deployed Edge Functions have reviewed source and dependencies.
- [ ] Deployed snapshots have been reconciled into intended source, with no accidental downgrade.
- [ ] Function JWT settings match each handler's authentication and live runtime.
- [ ] All 40 live migration entries map to reviewed SQL; no guessed or duplicate migrations.
- [ ] Genre-lock patch tested in a disposable development database and approved before production.
- [ ] Schema snapshot covers tables, views, functions/RPCs, triggers, policies, grants, extensions and indexes.
- [ ] Security findings resolved or explicitly documented with verified intended access.
- [ ] Bot release locks remain closed until every gate has evidence and owner approval.
- [ ] CI passes on the exact proposed merge commit.
- [ ] Production deploy/schema/function changes have explicit approval and rollback steps.

## 7. Data protection and rollback

- Never restore a snapshot over production without a reviewed recovery plan and explicit owner approval.
- Never overwrite a manuscript from a bot or sync job without checking the latest saved version and expected prior body.
- Prefer owner-scoped, transactional, append-only persistence with conflict detection for manuscript writes.
- Keep a known-good frontend deployment and prior Edge Function source/version for rollback.
- Backups are sensitive user data; verify restore capability without exposing manuscript content.

**Release status:** consolidation and backend parity are in progress. The reported beta pass is preserved. This branch does not apply production schema changes, redeploy Edge Functions, activate bot schedules or unlock autonomous writing.
