# Decision — reconciling `story-ai` before merging PR #25

Permanent record. Decided 22 December 2026.

**Status: decision only. Nothing merged, nothing deployed, `main` untouched.**

---

## The conflict

PR #25 (`sync/live-supabase-functions` → `main`) is not mergeable. Of its seven changed files, exactly
one overlaps with paths changed on `main` since the PR's base:

```
supabase/functions/story-ai/index.ts
```

That is the candidate for GitHub's conflict listing. The connector used here does not return
authoritative conflict metadata, so the web page remains the source for the final list.

## The merge rule

1. **Keep `main`'s HTTP 410 rejection for the Writing School / `teach` mode.** That feature was
   deliberately removed. A branch predating the removal would bring it back, and it must not.
2. **Bring in PR #25's context work** — the shared story-context integration, genre and format
   normalisation, and minimum-response-length validation.
3. **Preserve the production `story-ai` response contract.** `SUPABASE_README.md` records `story-ai`
   at v30 with `verify_jwt = true`, and the app calls that function today. The combined file must
   keep the contract production is serving unless a context change requires a deliberate
   adjustment.
4. **Do not deploy or merge until the combined file is reviewed.**

The combined result: returns 410 for `teach`; behaves per #25 everywhere else; keeps the live
response contract.

## Snapshot required before merging

Production is ahead of the GitHub backup. Take this before the merge, timestamped, so it is possible
to tell afterwards whether the merge closed the gap or widened it.

- The source of **every deployed Edge Function**, with its deployed version number.
- The **deployed function inventory**, including any function present in production but absent from
  GitHub.
- The **live migration history** and the current **JWT configuration** per function.

`SUPABASE_README.md` at this date records the gap this closes:

| Item | Live | GitHub `main` |
|---|---:|---:|
| Applied migration-history entries | 38 | 16 files |
| Deployed Edge Functions | 10 | 9 directories |

## Safeguards that hold while this is open

- **PR #25** stays open and prioritised: backend source parity is the highest-value discrepancy,
  because it determines whether GitHub can faithfully preserve the live backend.
- **PR #15** is not closed until `story-bot` v50 is checked against the safety requirements it
  proposed at v48. A version number is not proof either way.
- **PR #30** preserves existing authentication and session-restoration behaviour unless the newer
  implementation demonstrably fixes it without breaking sign-in.
- **`supabase/config.toml`**: `story-series.verify_jwt` is not changed without an explicit decision.
  `config.toml` on `main` says `true`; the live inventory reported `false`.
- **Never push migrations from an unverified checkout.**
- **Never bulk-deploy functions** until each has been compared with production.

## Standing context

GitHub `main` is **not** a verified, complete backup or reproducible source of the live Supabase
backend. That is stated in `SUPABASE_README.md` and it is why this snapshot precedes the merge
rather than following it.

---

*Decision recorded on a branch, not `main`. No file was edited, no merge performed, no deployment
made.*
