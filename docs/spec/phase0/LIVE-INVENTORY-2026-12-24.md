# Phase 0 — live database inventory, 24 December 2026

Read-only run of the **Phase 0 inventory** workflow (run 51491060412, on main `3a25a23`) through the
Supabase Management API. Nothing was changed. No story text, titles, emails or user ids appear here.

## Findings

1. **Counts match Curtis's intentional deletions (D-21):** 10 stories, 15 saved versions.
2. **Four stories have no saved version at all: 10, 19, 29 and 30.** Story 19 is one of the two
   protected stories. Its only copy is the live row (and possibly the older backup tables), so the
   backup is urgent.
3. **5 of the 15 saved versions are exact copies of another version** (same md5): 30 and 31 = 29;
   42 = 41; 48 = 47; 64 = 52. Under a "keep three versions" rule, duplicates use up the slots. Saving
   should skip a version identical to the previous one.
4. **Deleting a story deletes everything attached to it at once:** `story_versions`, `story_series`,
   `story_chapters`, `story_sections`, `novel_story_sync_state`, `story_views` and `creator_rewards` are
   all `ON DELETE CASCADE`. `novels` is `SET NULL`. This confirms why D-07 (Recovery bin) needs a
   database change.
5. **Both bot locks are closed live.** The two bot schedules (jobs 4 and 5) exist and are
   **inactive**. There is no `story-series` schedule. `BOT_AUTONOMOUS_WRITES_ENABLED` is not set.
6. **The budget is $30 (D-11):** `BOT_MONTHLY_BUDGET_CENTS` is not set, so the code default of 3000
   applies.
7. **The five database functions missing from the repo all exist live:**
   `append_story_with_versions`, `approve_story_bot_batch`, `claim_story_bot_batch` (security
   definer), `reject_story_bot_batch` and `save_story_with_versions`. Their definitions must be
   committed to the repo before the repo can rebuild the database.
8. **Migrations: 44 live, 27 files in the repo, and only 6 match by version number.** Many others are
   the same change under a different number (live uses the 14-digit time it was applied; the repo
   files are hand-numbered). Matching by name pairs about 9 more. That leaves about 29 live-only and
   about 13 repo-only, which need checking by content, not by name. Notably, **`review_gating`,
   `bot_system`, `genre_lock_and_batch_publish_guard`, `preserve_edited_body_on_publish` and
   `paypal_coin_orders` have no live entry under those names.** Their effects may be live under
   another name (for example `reconcile_live_only_schema`). See the full lists below.
9. **AI services:** Groq, OpenRouter and Gemini keys are set. There is no Mistral key. A HeyGen key is
   still set, although the HeyGen read-aloud dependency was removed (spec §15). It is harmless, and
   could be removed.
10. **Live functions:** 12 are deployed. `story-bot` is v58 (the 24 Dec chapter-length deploy),
    `story-review` v12, `story-series` v19, `story-ai` v31. `paypal-checkout` and `paypal-webhook` are
    in the repo but not deployed.
11. **Series rows:** stories 5 (4 chapters, last run 21 Dec), 16 and 17 (0 chapters). Story 6's row
    went with it when it was deleted.

## Still not done

- ~~The backup~~ **Done on 24 Dec** through the reconnected Supabase connector (read-only):
  `StoryVerse-backup-2026-12-24.zip` (sha256 starts `d703a7ed6c3fa1b3`), sent privately to Curtis and
  **not stored in this repo**. It holds all 10 stories and 15 saved versions with every column, plus
  novels (3), novel_chapters (5), novel_chapter_versions (4) and story_series (3).
  `verify_backup.py`: **PASS**. Counts, ids and every body's md5 match the live data, all rows were
  restored into a fresh SQLite file and read back unchanged, and nothing had changed since the 02:24
  inventory run.
- Matching migrations by content.
- Storage buckets (not read).

## Row counts (exact) for protected tables
| t | count |
|---|---|
| stories | 10 |
| story_versions | 15 |
| novels | 3 |
| novel_chapters | 5 |
| novel_chapter_versions | 4 |
| story_series | 3 |
| story_chapters | 0 |
| story_sections | 0 |
| bot_batches | 21 |
| admins | 1 |
## All public tables (approximate rows)
| table_name | approx_rows |
|---|---|
| admins | 1 |
| ai_spend | 151 |
| art | 0 |
| bot_batches | 21 |
| bot_budget_ledger | 4 |
| bot_config | 2 |
| bot_daily_words | 2 |
| bot_writing_store | 2 |
| coin_transactions | 4 |
| collaboration_comments | 1 |
| collaboration_forums | 5 |
| collaboration_posts | 4 |
| creator_rewards | 0 |
| ideas | 5 |
| library_ai_budget | 1 |
| novel_chapter_versions | 4 |
| novel_chapters | 5 |
| novel_chapters_backup_pre_review_gating | 4 |
| novel_state | 2 |
| novel_story_sync_state | 2 |
| novels | 3 |
| novels_backup_pre_review_gating | 2 |
| profiles | 3 |
| purchases | 1 |
| stories | 10 |
| stories_backup_pre_review_gating | 13 |
| story_chapter_versions | 0 |
| story_chapters | 0 |
| story_chapters_backup_pre_review_gating | 0 |
| story_sections | 0 |
| story_series | 3 |
| story_versions | 15 |
| story_views | 23 |
| storyverse_ai_usage | 1 |
| storyverse_billing_events | 0 |
| storyverse_manuscript_format_backup_20261221_stories | 10 |
| storyverse_manuscript_format_backup_20261221_story_versions | 14 |
| storyverse_subscriptions | 1 |
| wallets | 3 |
## stories fingerprints (no titles or text)
| id | published | body_chars | body_md5 | updated_at |
|---|---|---|---|---|
| 4 | false | 9900 | 3f1c732401ae17e9cbc44ff0e33e11a4 | 2026-12-23 21:25:20.693+00 |
| 5 | false | 54953 | a6544256d8af3b7ec0836a60e543ac6f | 2026-12-21 15:07:10.596+00 |
| 10 | false | 3265 | 778f7b3af5fc29edb29b429c5c07765a | 2026-12-23 14:38:05.524+00 |
| 16 | false | 12190 | 28f0b728606ba0ef0bf84d79d15cdd1e | 2026-12-21 09:33:01.009+00 |
| 17 | false | 5254 | 56e23f95aabd827b1372335e68e34b11 | 2026-12-21 09:45:32.746+00 |
| 18 | false | 79071 | b62d31d7319965ebbdef833e501bb61d | 2026-12-23 16:28:47.563246+00 |
| 19 | false | 18604 | b0e03e5bfc1e6ec30d0d2c1821a37f7b | 2026-12-21 12:00:19.778007+00 |
| 26 | false | 13764 | 4a5e7a2abf88bbb13d8813fadaf447ce | 2026-12-23 12:08:49.808+00 |
| 29 | false | 35506 | fccc44dd2c15f1b6444c872df36aa3d7 | 2026-12-23 14:37:13.791+00 |
| 30 | false | 4345 | 29415e87bbf4a25a6ac80f511b5de036 | 2026-12-23 16:02:00.284+00 |
## story_versions fingerprints
| id | story_id | body_chars | body_md5 | created_at |
|---|---|---|---|---|
| 29 | 5 | 37315 | 2d76a119c9de6e33713c953cb0ff44b9 | 2026-12-21 06:25:39.467858+00 |
| 30 | 5 | 37315 | 2d76a119c9de6e33713c953cb0ff44b9 | 2026-12-21 06:26:14.033343+00 |
| 31 | 5 | 37315 | 2d76a119c9de6e33713c953cb0ff44b9 | 2026-12-21 06:26:15.503878+00 |
| 41 | 16 | 12190 | 28f0b728606ba0ef0bf84d79d15cdd1e | 2026-12-21 09:33:00.938186+00 |
| 42 | 16 | 12190 | 28f0b728606ba0ef0bf84d79d15cdd1e | 2026-12-21 09:33:02.647645+00 |
| 46 | 17 | 2485 | ac08f42f3a50b45b72c79fcab38e64ab | 2026-12-21 09:42:16.5094+00 |
| 47 | 17 | 5254 | 56e23f95aabd827b1372335e68e34b11 | 2026-12-21 09:45:32.701164+00 |
| 48 | 17 | 5254 | 56e23f95aabd827b1372335e68e34b11 | 2026-12-21 09:45:33.698316+00 |
| 52 | 26 | 13218 | 20004ae22fddab0231ed4380974dfc4c | 2026-12-22 05:16:51.984718+00 |
| 64 | 26 | 13218 | 20004ae22fddab0231ed4380974dfc4c | 2026-12-23 10:59:10.422295+00 |
| 65 | 26 | 11001 | d96694767001f841c6af7bcb86521fe2 | 2026-12-23 11:00:41.936333+00 |
| 66 | 18 | 48918 | 132be15d72fc918362a435f3235c07b0 | 2026-12-23 16:28:47.563246+00 |
| 67 | 18 | 64621 | 4989371469f4edf682b60800daa68a15 | 2026-12-23 16:28:47.563246+00 |
| 68 | 18 | 79071 | b62d31d7319965ebbdef833e501bb61d | 2026-12-23 16:28:47.563246+00 |
| 70 | 4 | 6947 | 4c6c1aaed88a88651c13544904c4f38d | 2026-12-23 21:25:17.742283+00 |
## Saved versions per story
| story_id | versions |
|---|---|
| 4 | 1 |
| 5 | 3 |
| 16 | 2 |
| 17 | 3 |
| 18 | 3 |
| 26 | 3 |
## Backup tables present
| table_name |
|---|
| novel_chapters_backup_pre_review_gating |
| novels_backup_pre_review_gating |
| stories_backup_pre_review_gating |
| story_chapters_backup_pre_review_gating |
| storyverse_manuscript_format_backup_20261221_stories |
| storyverse_manuscript_format_backup_20261221_story_versions |
## Live migrations
| version | name |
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
| 20261223040208 | add_owner_read_policies_for_novels_and_bot_batches |
| 20261223071253 | admin_coin_gifting_and_ledger |
| 20261223071518 | storyverse_free_beta_plus |
| 20261223145514 | bot_batches_owner_read_by_novel |
## Database functions the repo does not define (do they exist live?)
| proname | args | security_definer |
|---|---|---|
| append_story_with_versions | p_story_id bigint, p_title text, p_genre text, p_description text, p_user_id uuid, p_story_plan jsonb, p_versions jsonb | false |
| approve_story_bot_batch | p_batch_id uuid | false |
| claim_story_bot_batch | p_batch_id uuid, p_lock_seconds integer | true |
| reject_story_bot_batch | p_batch_id uuid | false |
| save_story_with_versions | p_title text, p_genre text, p_description text, p_ai_generated boolean, p_user_id uuid, p_story_plan jsonb, p_versions jsonb | false |
## What deleting a story does to its versions and chapters
| child_table | parent_table | on_delete |
|---|---|---|
| story_series | stories | CASCADE (deleted with it) |
| story_views | stories | CASCADE (deleted with it) |
| creator_rewards | stories | CASCADE (deleted with it) |
| story_versions | stories | CASCADE (deleted with it) |
| story_chapters | stories | CASCADE (deleted with it) |
| story_sections | stories | CASCADE (deleted with it) |
| novels | stories | SET NULL |
| novel_story_sync_state | stories | CASCADE (deleted with it) |
## Scheduled jobs (names and timing only)
| jobid | jobname | schedule | active |
|---|---|---|---|
| 4 | story-bot-dark-fantasy-every-3h | 0 */3 * * * | false |
| 5 | story-bot-romance-every-3h | 15 */3 * * * | false |
## Story series rows (ids only)
| story_id | chapters | last_run |
|---|---|---|
| 5 | 4 | 2026-12-21 15:07:10.596+00 |
| 16 | 0 |  |
| 17 | 0 |  |

## Live Edge Functions and secret names

12 functions (name and version): story-review 12, story-save 1, manuscript-backup 1, story-bot-decision 1, storyverse-billing-webhook 9, story-ai 31, storyverse-billing 13, story-media 14, story-bot 58, payments 17, story-series 19, story-narration 4.

Secret names: BOT_SCHEDULE_TOKEN, GEMINI_API_KEY, GROQ_API_KEY, HEYGEN_API_KEY, OPENROUTER_API_KEY, STORYVERSE_PLUS_PRICE_ID, STRIPE_BILLING_WEBHOOK_SECRET, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, SUPABASE_ANON_KEY, SUPABASE_DB_URL, SUPABASE_JWKS (plus Supabase's built-in ones).

## Migration reconciliation (by version number)

Live applied: 44 · Repo files: 27 (22 distinct versions)

## Repo version numbers used by more than one file

- `202612190001`: story_plan, storyverse_versions, storyverse_views_rewards_series
- `202612220001`: manuscript_chapter_sync, review_gating
- `202612220002`: genre_lock_and_batch_publish_guard, preserve_bot_story_edits
- `202612230003`: bot_batches_owner_read, commit_sv_add_purchase

## In both (version match; check the name too)

- `20261221210018` reconcile_live_only_schema
- `20261221210021` preserve_bot_story_edits
- `20261221210311` correct_bot_story_sync_newline_escaping
- `20261222031256` storyverse_manuscript_format_backup_20261221
- `20261222060835` reconcile_novel_chapters_store
- `20261222174934` grant_bot_batch_decisions_to_service_role

## Live only (applied in production, no file in the repo)

- `20261218023306` storyverse_setup
- `20261218024257` storyverse_credits
- `20261218040029` storyverse_grants
- `20261218131235` storyverse_update_with_check
- `20261218131454` storyverse_admin
- `20261218133702` storyverse_subscriptions
- `20261219043434` storyverse_ai_stories
- `20261219043553` storyverse_service_role_grants
- `20261219043656` storyverse_bot_character_names
- `20261219112633` storyverse_story_series
- `20261219212631` storyverse_story_versions
- `20261219212633` storyverse_story_plan
- `20261219212636` storyverse_views_rewards
- `20261220003553` story_versions_history
- `20261220003720` purchases_schema
- `20261220003803` trigger_function_hardening
- `20261220080900` create_collaboration_forums_posts_comments
- `20261220081238` allow_creators_to_read_own_story_views
- `20261221003055` priority_1_writing_studio
- `20261221045319` rename_stories_author_to_author_id
- `20261221073215` prepare_two_dedicated_library_novel_bots
- `20261221104047` storyverse_bot_budget_reservations
- `20261221104215` storyverse_bot_budget_functions
- `20261221104302` grant_storyverse_bot_service_role
- `20261221111505` sync_bot_novels_to_library_stories
- `20261221144316` storyverse_three_chapter_review_pipeline
- `20261221144829` bot_schedule_token_vault_and_cron_auth
- `20261221145230` require_three_approved_bot_chapters
- `20261221145253` secure_bot_schedule_token_rpc
- `20261222005819` atomic_story_versions
- `20261222005959` bot_batch_checkpoint_state
- `20261222051259` add_bot_writing_store
- `20261222051436` add_bot_store_views
- `20261222115925` story_bot_owner_approval
- `20261223040208` add_owner_read_policies_for_novels_and_bot_batches
- `20261223071253` admin_coin_gifting_and_ledger
- `20261223071518` storyverse_free_beta_plus
- `20261223145514` bot_batches_owner_read_by_novel

## Repo only (file in the repo, never applied live)

- `202612180001` storyverse_subscriptions
- `202612180002` storyverse_core_schema
- `202612190001` story_plan, storyverse_versions, storyverse_views_rewards_series
- `202612200001` story_versions_history
- `202612200002` purchases_schema
- `202612200003` trigger_function_hardening
- `202612200004` collaboration_forums
- `202612200005` creator_story_views_policy
- `202612210001` bot_system
- `202612220001` manuscript_chapter_sync, review_gating
- `202612220002` genre_lock_and_batch_publish_guard, preserve_bot_story_edits
- `202612220003` preserve_edited_body_on_publish
- `202612220004` paypal_coin_orders
- `202612230002` commit_is_admin
- `202612230003` bot_batches_owner_read, commit_sv_add_purchase
- `202612230004` commit_sv_log_view
