# Phase 0 tools (read-only)

Nothing here changes the database. Each SQL file only reads.

| Step | File | What it does |
|---|---|---|
| 1 | `01_inventory.sql` | Row counts, plus one fingerprint (length and md5) per story and saved version |
| 2 | `02_export.sql` | Full export of stories, saved versions, novels, chapters and series as JSON |
| 3 | `verify_backup.py` | Checks the export against the fingerprints, restores it into a fresh SQLite file, and re-checks. PASS or FAIL, plus a `MANIFEST.json` |
| 4 | `03_migrations.sql` and `reconcile_migrations.py` | Lists live migrations, compared with the repo's files |

**The repo is public. Export files contain manuscripts: never commit them here.** They go to Curtis
directly.

Expected counts after Curtis's intentional deletions: `--expect-stories 10 --expect-versions 15`.

Tested 24 Dec on made-up data only. A good export passed. A changed body, a missing row and a wrong
count were each caught. Not yet run on the live database, because the connector has no access.
