# StoryVerse beta acceptance status

Updated: 2026-12-22

This file records verified state only. It does not certify beta completion.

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
