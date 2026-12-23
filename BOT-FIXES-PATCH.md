# StoryVerse — hand-apply patch for `supabase/functions/story-bot/index.ts`

Three defects, written out in `BOT-FIXES-REMAINING.md`. That file says they cannot be pushed
through the connector because `index.ts` is 51 KB, so this is the paste-by-hand version.

**Where to apply:** on branch `restyle-and-word-ceiling`, in `supabase/functions/story-bot/index.ts`,
on current `main` — **not** on top of PR #14, which re-adds `published` to the continuable statuses
and would undo the fix merged in #16.

Each fix below is a before/after pair. Find the "before" text, replace it with the "after" text.
The originals are copied from your own `BOT-FIXES-REMAINING.md`, so the strings should match.

---

## Fix 1 — the continuation-plan review ignores its `blocking` array

A plan review can return `verdict: "approve"`, `score: 80` and a blocking issue, and the bot
proceeds to write three chapters from a plan the reviewer said must not proceed. The chapter gate
treats a non-empty `blocking` as a fail; this path never reads it.

**Where:** the `stage === "continuation_plan_review"` block.

### Before

```ts
const score = Number(review.score || 0);
if (String(review.verdict || "") === "approve" && score >= 70) {
  return await saveCheckpoint({ ...workingState, stage: "write", ... });
}
```

### After

```ts
const score = Number(review.score || 0);
const blocking = Array.isArray(review.blocking) ? review.blocking : [];
const approved =
  String(review.verdict || "") === "approve" && score >= 70 && blocking.length === 0;
if (approved) {
  return await saveCheckpoint({ ...workingState, stage: "write", ... });
}
```

**Also:** the initial-plan review path has the same shape. Apply the same three-way condition
there, or a first plan carries the identical hole.

---

## Fix 2 — an unrecognised bot identity silently becomes dark fantasy

Anything unrecognised — an empty body, a typo, a future third genre — becomes `dark-fantasy`. A
caller who meant romance and mistyped gets a dark-fantasy novel written into the dark-fantasy
record, with no error. Under autonomous operation that is silent misattribution.

**Where:** the request-parsing block near the top of the handler.

### Before

```ts
const botValue = String(request.bot || "").toLowerCase().replace(/_/g, "-");
const bot: BotId =
  botValue === "romance" || botValue === "contemporary-romance" ? "romance" : "dark-fantasy";
```

### After

```ts
const raw = typeof request.bot === "string" ? request.bot.toLowerCase().replace(/_/g, "-") : "";
if (raw !== "romance" && raw !== "contemporary-romance"
    && raw !== "dark-fantasy" && raw !== "dark-fantasy") {
  return json({
    error: `Unknown bot "${raw || "(empty)"}".`,
    accepted: ["dark-fantasy", "romance"],
  }, 400);
}
const bot: BotId = raw === "romance" || raw === "contemporary-romance" ? "romance" : "dark-fantasy";
```

This also fixes the empty-body case, which currently defaults silently. The cron supplies `bot`
explicitly, so a legitimate run is unaffected.

---

## Fix 3 — `ownerAccount()` takes whichever admin row the database returns first

With more than one row in `public.admins`, the publishing account for every bot novel is whichever
row `limit(1)` happens to return. Bot novels could publish under different accounts on different
runs.

**Where:** the `ownerAccount()` helper.

### Before

```ts
const { data, error } = await admin.from("admins").select("*").limit(1).maybeSingle();
```

### After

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
    .map((key) => row![key])
    .find((value) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value));
  if (typeof owner !== "string") {
    throw new Error(`public.admins has no recognisable user id. Columns found: ${Object.keys(row).join(", ")}`);
  }
  return owner;
}
```

`is_story_owner` may not exist. If it does not, the second branch requires exactly one admin row and
refuses otherwise — which is the right behaviour for an ambiguous table, and it fails loudly at the
start of a run rather than publishing under an arbitrary account.

---

## After applying

1. Save `index.ts` on the branch and commit.
2. Do **not** deploy to Supabase from here — that is a separate, explicit approval, and
   `OPERATIONS_README.md` says production function changes need it.
3. Leave both bot locks closed and both schedules inactive. Nothing in this patch changes that.
4. When you are ready to deploy: Edge Functions → `story-bot` → paste the file → Deploy.

## Not included, deliberately

- The retry backoff. Live v51 already has four attempts at a 5-second base with jitter and
  `Retry-After`; `OPERATIONS_README.md` says do not downgrade it to the older three-attempt spec.
- The approval gate. Already present in live v51.
- The genre-lock migration. Already on `main`; `OPERATIONS_README.md` says do not create a second
  competing patch.
