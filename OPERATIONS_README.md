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

The 2026-12-22 handover and `LIVE-DATABASE-2026-12-22.md` state **13 deployed functions**, but the names printed in both lists enumerate only 12. The connected Supabase `list_edge_functions` response also returned these same 12 named functions at this check:

| Function | Live version | verify_jwt |
|---|---:|---|
| `story-bot` | 51 | false |
| `story-ai` | 31 | true |
| `story-review` | 9 | false |
| `story-series` | 19 | false |
| `story-save` | 1 | true |
| `story-narration` | 4 | true |
| `story-media` | 14 | true |
| `payments` | 17 | false |
| `storyverse-billing` | 12 | true |
| `storyverse-billing-webhook` | 9 | false |
| `manuscript-backup` | 1 | true |
| `story-bot-decision` | 1 | true |

**Count discrepancy unresolved:** do not invent a thirteenth function or mark the inventory complete until the Supabase dashboard/API list and the handover are reconciled.

The exact deployed source snapshots and parity notes are in `supabase/deployed-snapshots/2026-12-22/`. They are audit evidence, **not deployment targets**. Do not overwrite newer canonical source with an older deployed snapshot without review.

The live `story-bot-decision` and `story-save` entrypoints were missing from the active GitHub source tree and have been added under `supabase/functions/` from the deployed versions. Review their dependencies and CI before any deployment.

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
- `story-bot` has a hard release lock set to false. `story-series` is closed since Phase 3 and only answers 410 (see docs/spec/PHASE3.md).
- Keep all schedules inactive and locks closed until ownership, append-only persistence, genre locking, review, publication consent, budget, rollback and phone-acceptance gates are proven.
- Never invoke a bot against production manuscripts as a test.

## 3. Outstanding code and schema fixes

### Genre lock — canonical migration already exists

The canonical migration is already on `main` at `supabase/migrations/202612220002_genre_lock_and_batch_publish_guard.sql`. It contains a read-first Step 1, genre-lock changes, and a guard against published batches with zero chapters. **Superseded on 24 December 2026 by `sql/live/3-story-bots.sql`, which holds both guards.** Do not run the older file as well. Before that: Run its Step 1 first, preserve the output, and follow its staged instructions. Step 4 is commented and must remain so until explicitly reviewed.

The migration file being present on `main` does not prove it has been applied to production. The live migration history must be checked separately.

### Owner approval gate and retry backoff — already present in live v51

The live deployed story-bot v51 was read directly on 2026-12-22. It already contains the owner-hold behavior described by the older v49 branch specification:

- A reviewed batch is not rerun, and a new batch is not opened while the same bot has a reviewed batch waiting.
- After all three chapters pass internal review, the bot stores cumulative full-manuscript snapshots in working_state.versions, marks the batch reviewed / awaiting_approval, and returns published:false. It does not write those versions to the manuscript yet.
- AUTONOMOUS_WRITES_RELEASED is hard-coded false and BOT_AUTONOMOUS_WRITES_ENABLED must also equal true. The handler remains locked.
- approve_story_bot_batch(uuid) and reject_story_bot_batch(uuid) exist and are executable by service_role, not anon or authenticated.
- Approval uses save_story_with_versions for a new story or append_story_bot_batch for a continuation. The latter checks owner, published state, expected prior manuscript body, and matching novel bot_id. It requires cumulative snapshots to preserve the complete prior body as a prefix.
- Rejection changes the batch to blocked / owner_rejected, so it no longer blocks the next batch.

The pre-apply Check 1 was run read-only and passed. Both RPCs exist with the expected UUID argument and service-role-only execution. There is currently no reviewed / awaiting_approval batch, so Checks 2 and 3 cannot yet be exercised against a real held batch. Do not unlock the bot merely to create one.

The deployed story-bot v51 and story-review v9 shared AI module already contain retry/backoff: four attempts, a 5-second exponential base (about 5/10/20 seconds plus jitter), Retry-After support, retry classification for 429/5xx/timeouts/network faults, and a 30-second cap. The old v49 retry spec asks for three attempts; do not downgrade the live implementation by applying it blindly.

The older approval-gate and retry specifications are not evidence that these changes are still missing. The owner-facing approval section has now been added to index.html on this branch. Its read query requires the prepared RLS patch at `supabase/patches/bot-batches-owner-read.sql`; that patch is not applied. The controlled end-to-end acceptance test remains outstanding because there is no held batch and the autonomous-writing hard lock is false.

### AI provider model and retries

- The live deployed story-bot v51, story-review v9 and story-ai v31 sources were inspected: none hard-codes gemini-2.5-flash. The bot/reviewer read GEMINI_MODEL then AI_MODEL; story-ai reads AI_MODEL; story-series reads AI_MODEL.
- The retired model error is not explained by a hard-coded model string in the inspected live source. Connected tools cannot read Supabase Edge Function secret values. The recorded 404 strongly points to a stale environment value, but confirm in Supabase Dashboard → Edge Functions → Secrets.
- Set the requested model variables there, without putting secret values into GitHub or chat. The current source defaults to gemini-3.8-flash if no model variable is set; the Gemini fallback configuration is environment-driven and the code includes gemini-3.5-flash-lite as a fallback.
- Retry/backoff is already present in live v51 as documented above.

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

### Owner approval UI — built on this branch, not deployed

The Account page now contains an owner-only Bot approvals section. It is hidden unless the existing `is_admin()` check succeeds. It reads pending/rejected batches and renders the full chapter prose from cumulative `working_state.versions`, with Approve, Reject and Read later actions. Approve/reject calls the already deployed `story-bot-decision` function, which revalidates the signed-in owner before invoking the service-role RPC.

The branch includes `supabase/patches/bot-batches-owner-read.sql`, which grants authenticated SELECT and adds an RLS policy matching `working_state.user_id` to `auth.uid()`. It grants no client write access. **The patch is prepared only, not applied.** The UI cannot load queue rows until the patch is applied after schema/migration reconciliation. The owner-facing code has not yet been phone-tested with a real held batch.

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
