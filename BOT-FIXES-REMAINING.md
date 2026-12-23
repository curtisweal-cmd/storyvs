# StoryVerse — remaining bot corrections (verified against deployed source)

**Rewritten 23 December 2026 against the deployed functions, not the older notes.**

This file replaces the previous version, which was written against `story-bot` v49 and
`story-series` v19 assumptions that no longer hold. Every correction below carries a
status checked directly against the live Edge Function source and the live database.

Read `HANDOVER-TRANSFER.md` first. This file is only about the two bot functions.

---

## Live versions at the time of writing

`story-bot` v51 · `story-series` v19 · `story-review` v9 · `story-save` v1 ·
`story-ai` v31 · `story-narration` v4 · `story-media` v14. All ACTIVE.

---

## 1. `story-bot` — the `blocking` array on the continuation-plan review

**Status: UNKNOWN — not yet confirmed in v51.**

The previous version of this file stated that the `stage === "continuation_plan_review"`
block judges the review on `verdict` and `score` alone and never reads `blocking`, so a
plan review returning `verdict: "approve"`, `score: 80` with a blocking issue would pass.

**That block was not read during this pass.** The `story-bot` source exceeds the size the
connector returns in one response and the relevant section was truncated. Do not assume
the defect is present, and do not assume it is fixed.

**To settle it:** read the deployed `story-bot` source and find the
`continuation_plan_review` and initial-plan-review paths. If either judges a review on
`verdict` and `score` without requiring `blocking.length === 0`, apply the correction
below to that path.

```ts
const score = Number(review.score || 0);
const blocking = Array.isArray(review.blocking) ? review.blocking : [];
const approved =
  String(review.verdict || "") === "approve" && score >= 70 && blocking.length === 0;
```

The live evidence points at this area but does not settle it. Two blocked batches carry
the reason `Continuation plan review rejected the next batch (score 65)` and two more
carry `Plan review rejected the premise (score 58)` — so score-based rejection is
working. Whether a **non-empty `blocking` with a passing score** is honoured is the open
question, and it is the only part that matters.

---

## 2. `story-bot` — unrecognised bot identity falls back to dark fantasy

**Status: REMOVED — already fixed in v51. DO NOT APPLY.**

This correction must not be applied. Applying it would re-introduce a defect that no
longer exists.

The old notes quoted this pattern from v49:

```ts
const bot: BotId =
  botValue === "romance" || botValue === "contemporary-romance" ? "romance" : "dark-fantasy";
```

In v51 the bot registry is declared and typed instead:

```ts
type BotId = "dark-fantasy" | "romance";
const BOTS: Record<BotId, { label: string; genre: string; brief: string }> = { ... };
```

A `Record<BotId, …>` lookup is exhaustive by construction, and no silent
`: "dark-fantasy"` fallback was found in the parsing path. **Nothing to do here.**

Note for whoever settles item 1: if you re-read the source, confirm the parse path
does not admit an unknown `bot` value before it reaches the lookup.

---

## 3. `story-bot` — `ownerAccount()` returns an arbitrary admin row

**Status: REAL, but the previous fix does not fit this database.**

The defect is genuine: `ownerAccount()` reads `admins` with `.limit(1).maybeSingle()`, so
with more than one row the publishing account is whichever row storage returns first.

**However, the fix in the previous version of this file cannot be applied as written.**
It selects `.eq("is_story_owner", true)`, and that column does not exist.

Verified schema of `public.admins`:

| Column | Type |
|---|---|
| `user_id` | `uuid` |
| `added_at` | `timestamp with time zone` |

Two columns only. There is no `is_story_owner`, no `id`, no `account_id`. The proposed
primary branch would fail with a column-does-not-exist error on every run.

**The table currently holds exactly 1 row**, so the bug is latent rather than active.
It becomes a real misattribution the moment a second admin is added. Fix it before that
happens, not after.

**Correction that matches this schema** — no flag column, refuse ambiguity:

```ts
async function ownerAccount(): Promise<string> {
  const all = await admin.from("admins").select("user_id").limit(2);
  if (all.error) throw new Error("Could not read the admins table: " + all.error.message);

  const rows = (all.data || []) as { user_id?: unknown }[];
  if (rows.length !== 1) {
    throw new Error(
      `public.admins has ${rows.length} rows; the bot publishing account is ambiguous. ` +
        `Exactly one admin row must exist so publishing is deterministic.`,
    );
  }

  const owner = rows[0].user_id;
  if (typeof owner !== "string" || !/^[0-9a-f-]{36}$/i.test(owner)) {
    throw new Error("public.admins.user_id is not a recognisable user id.");
  }
  return owner;
}
```

This fails loudly at the start of a run rather than publishing under an arbitrary
account. If a deliberate multi-admin arrangement is wanted later, add an explicit
`is_story_owner boolean` column first and select on it — do not fall back to row order.

---

## 4. `story-series` — the handover's assessment is out of date

**Status: the described emergency is not present in v19.**

`HANDOVER-TRANSFER.md` section 6 and the earlier handover both describe `story-series` as
unsafe because it "writes directly into `stories.body`" and "lacks adequate
authentication and ownership checks." Reading the deployed v19 source:

| Claim | What v19 actually does |
|---|---|
| Writes directly into `stories.body` | Writes through the `append_story_with_versions` RPC, the same versioned save path `story-bot` uses. No direct `stories.body` update. |
| Lacks authentication | Requires a `BOT_SCHEDULE_TOKEN` bearer token. 401 on mismatch, 503 when unset. |
| Lacks review safeguards | Has the release lock: `AUTONOMOUS_WRITES_RELEASED = false`, and returns **423 AUTONOMOUS_WRITES_DISABLED** unless `BOT_AUTONOMOUS_WRITES_ENABLED === "true"`. |
| Lacks budget controls | Uses the same free-first provider chain as `story-bot` (Groq, OpenRouter, Mistral, Gemini last). Its own generation path is not metered through `_shared/ai.ts`. |

**What remains a genuine problem: hardcoded story IDs.** The `SERIES` map is keyed by
literal story IDs 5 and 6, each with a hardcoded cast and premise, and anything unlisted
falls through to a `DEFAULT` brief. That is the real defect in this function.

**Live evidence:** `story_series` holds three rows. Story 5 (`The Woodcutter Who Could
Lift the Stars`) is `active = true` with `chapters = 4` and `last_run` 21 December 15:07.
Stories 16 and 17 are inactive. So the one active series is a hardcoded entry, and the
20-hour interval means it is due on every run.

**Direction unchanged:** do not invoke it against production data while the release lock
is in place. The lock already prevents autonomous writing, so it is not the emergency the
handover describes — but the hardcoded IDs should be replaced with configuration before
the lock is ever released.

**Also note the model default.** `story-series` falls back to
`env("AI_MODEL") || "gemini-3.8-flash"`. If `AI_MODEL` is wrong or unset, this path uses
its own default independently of `story-bot`. Both should be checked together.

---

## Already correct — verified, no action

The previous version of this file questioned several safeguards. These are present in the
deployed `_shared/ai.ts` on v51:

- **Retry backoff** — 5s base, 4 attempts, honouring `Retry-After` on a 429. Retuned for
  rate limits rather than capacity blips.
- **`reserveBudget()`** — an in-process reservation, so a batch making a dozen parallel
  calls cannot collectively overshoot the ceiling.
- **Budget checked before each call** — the month total is enforced, not merely reported.
- **`pinProvider()`** — review calls can require Gemini specifically, so "Gemini approved
  this" stays true rather than being satisfied by a free fallback.
- **`countWords()`** — one definition of a word shared by the pipeline and the validation,
  so the number recorded is the number checked.

Queue item 3 in `HANDOVER-TRANSFER.md` is therefore substantially done already.

---

## Database facts confirmed during this pass

- **All 12 stories are unpublished** (`stories.published = false` for every row). The
  reported figure holds.
- Every story belongs to user `5ec88e86-6efd-4341-8dbc-392ab4665338`.
- Body lengths range from 152 characters (`GATE1-SAVE-SYNC-TEST-20261221`) to 54,953
  (`The Woodcutter Who Could Lift the Stars`). **No story has an empty body.**
- Batch status: **9 blocked, 5 failed, 4 published.** The four published batches carry
  `final_verdict` of APPROVE (three) and SKIPPED (one) — the SKIPPED one is the
  "published with zero chapters" case.
- The most recent batch attempt was **22 December 01:05 UTC**. Nothing has run since.
- Batch failure reasons are recorded verbatim in `blocked_reason` and `error`, including
  the 150-second worker limit, the 1800–2600 word range failure, and the Gemini 503s.
- **Story-writing RPCs present:** `append_story_bot_batch`, `append_story_with_versions`,
  `save_story_with_versions`, `claim_story_bot_batch`, `approve_story_bot_batch`,
  `reject_story_bot_batch`, `sv_story_publish_gate`, `sv_keep_three_story_versions`,
  `sv_publish_story_if_approved`, `sv_sync_story_versions`,
  `reserve_storyverse_library_budget`, `settle_storyverse_library_budget`.
- `append_story_bot_batch` takes `p_bot_id` and `p_expected_body` — the other-bot check
  and the optimistic-concurrency guard are real and present.

---

## What is still not provable

- Whether the `blocking` defect exists in v51 (item 1). **The one open code question.**
- Whether `claim_story_bot_batch`, `save_story_with_versions` and
  `append_story_with_versions` are atomic under concurrent writes. Needs their SQL.
- Whether the `story-ai` provider routes all pass through metering. Not traced.
- Whether the app works on a phone. **No phone test has been reported.**

---

*Verified read-only against the deployed functions and the live database. No code,
schema, data, secret or deployment change was made in producing this file.*
