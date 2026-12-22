# StoryVerse beta acceptance status

Updated: 2026-12-22

This file records source/system checks and clearly labeled owner-reported evidence. Backup verification below reflects the owner's latest test report, not an independent inspection by the assistant.

## Source-verified

- The committed genre and format specification is present as `GENRE-FORMAT-TEXTBOXES.md` at commit `323266a6`.
- `STORYVERSE-ORDERS.md` on `main` still contains the old two-genre assignment table in §2 and assigned-genre wording in §4. §8 describes a generic continuity/read-through rather than a verified second-bot reviewer. §7 and §9 are to remain unchanged.
- The current Library issue cannot be diagnosed from source inspection alone.
- The requested `StoryVerse-Bot-Status-and-Plan.docx` was not found in the accessible Library search. Do not make changes that may conflict with it until it is available and reviewed.

## System-verified

Live Supabase read-only inspection on 2026-12-22 returned:

| Table | Live rows |
|---|---:|
| `stories` | 12 |
| `story_versions` | 16 |
| `novel_chapters` | 5 |

All 12 live `stories` rows have non-empty `body` values (225,462 body characters total).

The `stories` SELECT policy includes published rows or rows where `auth.uid() = user_id`. The policy set also includes overlapping SELECT policies. This inspection does not prove what the signed-in browser user can read, and does not establish that RLS is the cause of the empty Library.

Existing dated backup tables contain only 10 story rows and 14 version rows. They do not match the live counts above, and no verified owner-held export containing all story bodies and all three tables has been produced. These tables are not accepted as the required backup.

A fresh read-only count on 2026-12-22 also measured 332,001 body characters in `story_versions` and 53,642 content characters in `novel_chapters`. The current baseline across the three tables is 611,105 manuscript characters (stories 225,462; versions 332,001; chapters 53,642).

## Backup implementation status

- Added `backup.html`, a private, sign-in-required export page. It creates a complete JSON export, a readable TXT manuscript, and a ZIP containing individual email-compatible `.eml` files for each story, saved version, and chapter.
- Added `supabase/functions/manuscript-backup/index.ts`. It requires a valid JWT, independently verifies the user with Supabase Auth, and uses the server-only service role to read only rows owned by that authenticated user. It paginates results and returns counts, body-character totals, and missing-body checks. No service-role key is shipped to the browser.
- Deployed Edge Function version 1 with JWT verification enabled.
- Commit `171bde9b113e18c3201ffa17f1111bec50386cf3` passed GitHub validation (run #372) and GitHub Pages deployment (run #243).
- The backup page is live at https://curtisweal-cmd.github.io/storyvs/backup.html.
- **Owner-reported verification — 2026-12-22 (latest):** the owner reports that the storage and text/email backup test passed and that 33 separate backup files were confirmed. This supersedes the earlier unverified status above. The assistant did not independently access the owner's downloaded files or email account; retain this as owner-confirmed test evidence.
- The ZIP's email-compatible `.eml` files are prepared for the owner to open and send from their own mail app. The app does not send email automatically; do not claim an email was sent unless the owner separately confirms sending it.

## Phone-verified

- No Samsung device acceptance steps have been run or evidenced in this status update.
- Source inspection, SQL reads, and syntax checks are not phone acceptance.
- The beta phone checklist remains unpassed.

## Release gates

1. Obtain and read `StoryVerse-Bot-Status-and-Plan.docx`.
2. Produce an owner-held export of `stories`, `story_versions`, and `novel_chapters`; verify exact live row counts, open the file, and confirm a full story body is present. Keep the export outside GitHub.
3. Diagnose the empty Library in the authenticated browser session. Do not change RLS policies without proving the cause and reviewing the access impact.
4. Run the full acceptance checklist on the actual Samsung phone and record evidence.
5. Keep both autonomous bot locks closed until phone acceptance passes.
6. Only after the above gates, implement the genre freedom, shared write RPC, shared manuscript-format object, and reconcile §§2, 4, and 8 of `STORYVERSE-ORDERS.md`. Preserve §§7 and 9 exactly.
7. Do not deploy based solely on a successful commit or pull request. Verify deployed operation separately.


---

## Follow-up — writing tools recovery, owner-confirmed 2026-12-22

The owner explicitly confirmed that the writing tools are now working. This supersedes the
earlier partial text-box failure as the current owner-reported status. The repair status is
recorded in `WRITING-TOOLS-FIX.md` (commit
`d32bb0bf4d871aecceea3f2ab64bc3f87b3a8d86`).

This does **not** independently prove repeatability or close the remaining release gates.
The previously reported 33 backup files remain owner-reported evidence; the required complete
owner-held export of all three live tables, with exact row-count and full-body verification,
must not be marked complete unless that exact check has been confirmed.
