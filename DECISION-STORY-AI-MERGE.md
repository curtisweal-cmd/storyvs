# Decision — reconciling `story-ai` before merging PR #25

Permanent record. Decided 22 December 2026. Supersedes the earlier version of this file.

**Status: decision only. Nothing merged, nothing deployed, `main` untouched.**

---

## The conflict, precisely

PR #25 (`sync/live-supabase-functions` → `main`) is not mergeable. Of its seven changed files, one
overlaps with `main`:

```
supabase/functions/story-ai/index.ts
```

This is a **selective merge**, not accepting #25 wholesale and not reverting it wholesale.

## What each side actually contains

**`main` rejects Writing School:**

```ts
const teaching = b.mode === "teach";
if (teaching) return json({ error: "The writing-teacher feature has been removed." }, 410);
```

**#25 has no 410.** It still declares `TEACHER_SYSTEM` and still builds the `teaching` prompt
branch — the mode is simply never rejected. So #25 does not merely fail to remove Writing School;
it leaves the code path in place.

**#25 adds, and these are worth keeping:** the `_shared/story-context.ts` import,
`normalizeStoryContext` with the `isNewBook` check, `randomizeMissingContext` only for new books,
`buildPromptContext` in place of the hand-rolled `planText`, the output word-count minimum, and
`story_context` in the response.

**Two faults in #25 that must not be carried over:**

1. It passes `b.title` as the second argument to `normalizeStoryContext`, whose signature is
   `(raw, title, genre, description)`. The values land in the wrong parameters, so the book title is
   sourced from the plan object rather than the request.
2. It drops `main`'s request fallbacks — `title`, `genre` and `desc` are read from the context
   rather than the request body, so they fall to defaults when the context is thin.

## The merge rule

**Keep from `main`:**

- The HTTP **410 rejection for `teach`**, first, before `teaching` is used anywhere.
- `title`, `genre` and `desc` extracted from the request, with their existing fallbacks.

**Bring from #25:**

- The `_shared/story-context.ts` import.
- `normalizeStoryContext(raw, title, genre, description)` — **with the argument order corrected**.
- `isNewBook` handling.
- `randomizeMissingContext` only for new books; existing books keep their saved context.
- `buildPromptContext`.
- Word-count minimum validation.
- `story_context` in the response.

**Delete:** `TEACHER_SYSTEM` and the `teaching` prompt branch. The mode is rejected outright, so both
are dead code and must not ship.

## The dependency, and why it blocks the merge

#25's `story-ai` imports five symbols from `_shared/story-context.ts`. **That file is not on `main`**
— a direct path request returns nothing. A version importing it will not compile from a clean
checkout, which is the same divergence encountered with `story-bot`.

**Commit `_shared/story-context.ts` before this file is reconciled**, and confirm the committed
version is the one `story-ai` is written against.

## Verification required before merging

- A clean checkout compiles.
- `teach` returns HTTP **410**.
- Normal writing still works.
- Existing books retain their context.
- New books receive missing-context randomisation.
- Word-count validation works.
- The response includes `story_context`.
- No unrelated bot behaviour changes.
- The production `story-ai` response contract is preserved — `SUPABASE_README.md` records v30 with
  `verify_jwt = true`, and the app calls that function today.

## Snapshot required before merging

Production is ahead of the GitHub backup. Take this before the merge, timestamped:

- The source of **every deployed Edge Function**, with its deployed version number.
- The **deployed function inventory**, including any function present in production but absent from
  GitHub.
- The **live migration history** and the current **JWT configuration** per function.

`SUPABASE_README.md` records the gap this closes: live reports 38 migration entries against 16 files
on `main`, and 10 deployed functions against 9 directories.

## Safeguards that hold while this is open

- **PR #25** stays open and prioritised — backend source parity is the highest-value discrepancy,
  because it determines whether GitHub can faithfully preserve the live backend.
- **PR #15** is not closed until `story-bot` v50 is checked against the safety requirements it
  proposed at v48. A version number is not proof either way.
- **PR #30** preserves existing authentication and session-restoration behaviour unless the newer
  implementation demonstrably fixes it without breaking sign-in.
- **`supabase/config.toml`**: `story-series.verify_jwt` is not changed without an explicit decision.
  `config.toml` says `true`; the live inventory reported `false`.
- **Never push migrations from an unverified checkout.**
- **Never bulk-deploy functions** until each has been compared with production.
- **Work on a branch, never directly on `main`.**

## Standing context

GitHub `main` is **not** a verified, complete backup or reproducible source of the live Supabase
backend. That is stated in `SUPABASE_README.md`, and it is why the snapshot precedes the merge
rather than following it.

---

*Decision recorded on a branch, not `main`. No file was edited, no merge performed, no deployment
made.*
