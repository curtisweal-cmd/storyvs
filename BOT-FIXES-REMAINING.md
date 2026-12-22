# StoryVerse — remaining bot corrections

Three defects found by the file audit and confirmed in PR #14's source. All three live in
`supabase/functions/story-bot/index.ts`, which is 51 KB and cannot be pushed through the
connector used here. They are written out precisely so they can be applied by hand.

Apply these **after** porting `story-bot` from current `main` — not on top of PR #14, which
re-adds `published` to the continuable statuses and would undo the fix merged in #16.

---

## 1. The continuation-plan review ignores its `blocking` array

**Where:** the `stage === "continuation_plan_review"` block. The review is judged here:

```ts
const score = Number(review.score || 0);
if (String(review.verdict || "") === "approve" && score >= 70) {
  return await saveCheckpoint({ ...workingState, stage: "write", ... });
}
```

**Why it is wrong:** `ReviewResult` carries a `blocking?: unknown[]` field, and the chapter gate
treats a non-empty array as a fail. This path does not read it at all. So a plan review that
returns `verdict: "approve"`, `score: 80` and a blocking issue passes — and the bot proceeds to
write three chapters from a plan the reviewer said must not proceed.

**The fix:** treat a non-empty `blocking` as a fail, the same way the chapter review does.

```ts
const score = Number(review.score || 0);
const blocking = Array.isArray(review.blocking) ? review.blocking : [];
const approved =
  String(review.verdict || "") === "approve" && score >= 70 && blocking.length === 0;
if (approved) {
  return await saveCheckpoint({ ...workingState, stage: "write", ... });
}
```

Also check that the same three-way condition is applied on the initial-plan review path, which
has the same shape.

---

## 2. An unrecognised bot identity silently becomes dark fantasy

**Where:** the request-parsing block near the top of the handler.

```ts
const botValue = String(request.bot || "").toLowerCase().replace(/_/g, "-");
const bot: BotId =
  botValue === "romance" || botValue === "contemporary-romance" ? "romance" : "dark-fantasy";
```

**Why it is wrong:** anything unrecognised becomes `dark-fantasy` — an empty body, a typo, a
future third genre. A caller who meant romance and mistyped gets a dark-fantasy novel written
into the dark-fantasy novel record, with no error and no sign anything went wrong. Under
autonomous operation that is silent misattribution.

**The fix:** reject rather than guess.

```ts
const raw = typeof request.bot === "string" ? request.bot.toLowerCase().replace(/_/g, "-") : "";
if (raw !== "romance" && raw !== "contemporary-romance"
    && raw !== "dark-fantasy" && raw !== "dark_fantasy") {
  return json({
    error: `Unknown bot "${raw || "(empty)"}".`,
    accepted: ["dark-fantasy", "romance"],
  }, 400);
}
const bot: BotId = raw === "romance" || raw === "contemporary-romance" ? "romance" : "dark-fantasy";
```

Note this also fixes the empty-body case, which currently defaults silently. The cron supplies
`bot` explicitly, so a legitimate run is unaffected.

---

## 3. `ownerAccount()` takes whichever admin row the database returns first

**Where:** the `ownerAccount()` helper.

```ts
const { data, error } = await admin.from("admins").select("*").limit(1).maybeSingle();
```

**Why it is wrong:** with more than one row in `public.admins`, the publishing account for every
bot novel is whichever row `limit(1)` happens to return. That is not a decision the code makes —
it is one the storage order makes, and it can change. Bot novels could publish under different
accounts on different runs.

**The fix:** select deterministically and refuse when the answer is ambiguous.

```ts
async function ownerAccount(): Promise<string> {
  // Prefer an explicit flag if the table has one.
  const flagged = await admin.from("admins").select("*").eq("is_story_owner", true).limit(2);
  if (flagged.error) throw new Error("Could not read the admins table: " + flagged.error.message);

  const rows = (flagged.data || []) as Record<string, unknown>[];
  if (rows.length > 1) {
    throw new Error(
      `public.admins has ${rows.length} rows flagged is_story_owner — the publishing account is ambiguous.`,
    );
  }

  let row: Record<string, unknown> | null = rows[0] ?? null;
  if (!row) {
    const all = await admin.from("admins").select("*").limit(2);
    if (all.error) throw new Error("Could not read the admins table: " + all.error.message);
    const list = (all.data || []) as Record<string, unknown>[];
    if (list.length !== 1) {
      throw new Error(
        `public.admins has ${list.length} rows and none is flagged is_story_owner — ` +
        `set exactly one so the bot publishing account is deterministic.`,
      );
    }
    row = list[0];
  }

  const owner = ["user_id", "id", "uuid", "admin_id", "account_id"]
    .map((key) => row[key])
    .find((value) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value));
  if (typeof owner !== "string") {
    throw new Error(`public.admins has no recognisable user id. Columns found: ${Object.keys(row).join(", ")}`);
  }
  return owner;
}
```

The `is_story_owner` column may not exist. If it does not, the second branch requires exactly one
admin row and refuses otherwise — which is the right behaviour for an ambiguous table, and it
fails loudly at the start of a run rather than publishing under an arbitrary account.

---

## Already fixed, and committed

`supabase/functions/_shared/story-context.ts` is on `main` at `5e526850`. It includes the fourth
audit correction: `randomizeMissingContext(context, pick, isExistingStory = true)` returns an
existing story's context untouched. An existing manuscript keeps the settings its author chose;
defaults apply only when a new story is created.

It also does not reproduce the deployed `toContext()` bug, which silently rewrites an unrecognised
point of view into third-person limited — discarding second person.

---

## What is still not provable from the source

- Whether the live database has `novels.bot_id`, `novels.abandoned`, `stories.author_id`,
  `story_versions`, `bot_batches.working_state` and `bot_batches.review_state`. TypeScript
  expecting a column is not proof the column exists.
- Whether `claim_story_bot_batch`, `save_story_with_versions` and `append_story_with_versions`
  are atomic under concurrent writes. That needs their SQL, not their callers.
- Whether either bot can overwrite the other's chapters. The `bot_id` filter is in the query; the
  RPC still needs reading.
- Whether the real-phone experience works. No phone test has been reported.

Deployed at the time of writing, per the live check: `story-bot` v49, `story-series` v19,
`story-review` v9, `story-save` v1, `story-ai` v30, `story-narration` v4. Both bot functions are
locked for autonomous writing, and that lock should stay closed until the above are cleared.
