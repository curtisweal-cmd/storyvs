# StoryVerse — live database record

Read directly from the connected Supabase project `zneearpfdxhtongxzynd` on 22 December 2026. This is
the first record written from the live system rather than from reports about it.

**Status: read-only inspection. Nothing was changed.**

---

## The project

`zneearpfdxhtongxzynd` · us-east-1 · Postgres 17.12.0.009 · ACTIVE_HEALTHY · created 18 December 2026.

## Migrations applied — 40 entries, and they moved today

The last four show work landing while this was being written:

| Version | Name |
|---|---|
| 20261222060835 | reconcile_novel_chapters_store |
| 20261222115925 | **story_bot_owner_approval** |
| 20261222174934 | **grant_bot_batch_decisions_to_service_role** |

**The approval gate is already live in the database.** The table-side half is done. What is missing is
the screen to use it — see `APPROVAL-PAGE.md`.

`approve_story_bot_batch` and `reject_story_bot_batch` exist and are executable by `service_role`, not
by `anon` or `authenticated`.

## Batches — 18 recorded, none completed

| Status | Batches | Chapters written | Approved |
|---|---:|---:|---:|
| blocked | 9 | 1 | 1 |
| failed | 5 | 0 | 0 |
| published | 4 | 0 | 0 |

**Four batches are marked `published` with zero chapters and `review_state: pending`.** Their reasons
read `APPROVE` and two `REVISE` with real editorial notes, and `words_produced` of 2,869, 2,904, 2,551
and 682. The prose was counted and never reached a manuscript. Their `working_state` holds no chapter
text, so it is not recoverable from the batch record.

## Why runs stop, in the batches' own words

| Cause | Seen in |
|---|---|
| `Gemini 404: models/gemini-2.5-flash is no longer available to new users` | 2 batches |
| `gemini 503: This model is currently experiencing high demand` | 5 batches |
| `groq 429; openrouter returned too little text` | 1 batch |
| `No rewrite provider produced a complete chapter of at least 1800 words` | 1 batch |
| `Edge Function exceeded the 150-second wall-clock limit` | 1 batch |
| `Continuation plan review rejected the next batch (score 65)` | 1 batch |
| `Plan review rejected the premise (score 58)` | 1 batch |

**Two of these are configuration, not load.** A retired model name returns 404 every time; the code
needs `gemini-3.5-flash-lite`. The rest are retry-and-timing behaviour, which the backoff change
addresses.

## Novels

| Novel | Status | Bot | Genre | Chapters | Words |
|---|---|---|---|---:|---:|
| Echoes of the Skyline | reviewing | contemporary_romance | Romance | 2 | 5,773 |
| The Gloamspire Covenant | reviewing | dark_fantasy | Dark fantasy | 2 | 3,233 |
| GATE1-SAVE-SYNC-TEST-20261221 | test | dark_fantasy | test | 1 | 24 |

## Tables and counts

`stories` 12 · `story_versions` 18 · `novel_chapters` 5 · `novel_chapter_versions` 4 · `novels` 3 ·
`bot_batches` 18 · `story_series` 3 · `ai_spend` 53 · `profiles` 1 · `admins` 1.

**`story_chapters` is empty — 0 rows.** The chapter-table architecture the repository's `story-bot` is
written against has nothing in it. `novel_chapters` is where bot prose lives.

### Backups present

| Table | Rows |
|---|---:|
| `stories_backup_pre_review_gating` | 13 |
| `storyverse_manuscript_format_backup_20261221_stories` | 10 |
| `storyverse_manuscript_format_backup_20261221_story_versions` | 14 |
| `novels_backup_pre_review_gating` | 2 |
| `novel_chapters_backup_pre_review_gating` | 4 |

Three copies of the stories at different ages. None verified as a current export.

## Edge Functions — 13 deployed

| Function | Version | verify_jwt |
|---|---:|---|
| story-bot | **51** | false |
| story-ai | **31** | true |
| story-review | 9 | false |
| story-series | 19 | false |
| story-save | 1 | true |
| story-narration | 4 | true |
| story-media | 14 | true |
| payments | 17 | false |
| storyverse-billing | 12 | true |
| storyverse-billing-webhook | 9 | false |
| **manuscript-backup** | 1 | true |
| **story-bot-decision** | 1 | true |

`manuscript-backup` and `story-bot-decision` are **new since the last audit** — nobody had reported
them. `story-bot` is v51, not the v49 or v50 recorded elsewhere. `story-ai` is v31, not v30.

The documented functions and the deployed ones have diverged. The repository is not a record of what
is running.

## Security — advisories, read and judged

**21 tables have RLS enabled with no policies.** For internal tables — `bot_batches`, `novels`,
`novel_chapters`, `ai_spend`, the backups — that means denied to everyone except the service role,
which is correct. The earlier claim that the backup tables were publicly readable was wrong.

**`sv_log_view(p_story bigint)` is flagged as anon-executable SECURITY DEFINER. It is benign.** Its
body:

```sql
if not exists (select 1 from stories where id = p_story and (published or user_id = uid)) then return; end if;
if uid is not null and exists (select 1 from story_views where story_id = p_story and viewer = uid
    and viewed_at > now() - interval '30 minutes') then return; end if;
insert into story_views (story_id, viewer) values (p_story, uid);
```

It returns early unless the story is published or yours, deduplicates within 30 minutes, and inserts a
view row. It is a page-view counter, and `anon` legitimately needs it. **Not a hole.**

**`is_admin()`** is executable by `authenticated` and returns a boolean. Lower risk still.

**Genuinely worth acting on:** Supabase Auth leaked-password protection is disabled. `pg_net` is
installed in the `public` schema.

## What this record does not establish

- Whether any batch has completed since the last one on record. The most recent started 22 December.
- Whether the deployed function source matches the repository. It does not, by version number alone.
- That the repository can rebuild this project. It cannot yet — 40 live migrations against a varying
  count in the repo.

## Fixes this record identifies

1. **A retired model name.** `gemini-2.5-flash` returns 404. Replace with `gemini-3.5-flash-lite`.
   Configuration, not code.
2. **Gemini 503s park entire runs** because plan review is pinned to Gemini. The retry backoff
   (`c971af6b`) addresses it.
3. **The 150-second wall clock.** Resumable checkpointing addresses it.
4. **The approval screen.** The database half is live; the screen is not built.
5. **Leaked-password protection** is off.

Both bot locks stay closed. The autonomous-writing release lock is `false` on the deployed functions.

---

*Read-only inspection via the connected Supabase project. No row, function, migration or schedule was
changed.*
