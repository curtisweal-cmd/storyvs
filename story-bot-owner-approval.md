# story-bot: wait for the owner's approval

Apply to the deployed `story-bot` source (version 49). Keep
`AUTONOMOUS_WRITES_RELEASED = false`. Not yet type-checked or run.
The database functions `approve_story_bot_batch` and
`reject_story_bot_batch` are already live.

**Status: specification only. Not applied, not deployed, not merged.** This change is what creates
the pending-approval event that a phone notification could later listen for. Today the bot writes,
reviews internally, and records the result as approved — so there is nothing for an alert to fire
on.

## Edit 1: a waiting batch is not rerun

Find:

```ts
if (["approved", "published", "written"].includes(existingBatch.status)) {
```

Replace with:

```ts
if (["approved", "published", "written", "reviewed"].includes(existingBatch.status)) {
```

## Edit 2: no new batch while one is waiting

Find the `} else {` branch that inserts into `bot_batches`. Add this at the
top of that branch, before the insert:

```ts
      const { data: waiting, error: waitingError } = await admin.from("bot_batches")
        .select("batch_id").eq("bot_id", botDbId).eq("status", "reviewed").limit(1);
      if (waitingError) throw new Error("Could not check for waiting batches: " + waitingError.message);
      if (waiting?.length) return json({ bot, skipped: "awaiting-approval", batch_id: waiting[0].batch_id });
```

## Edit 3: hold the batch instead of saving it

Delete everything from `let savedStoryId: number;` down to the end of the
final `return json({ ... });` just before `} catch (error) {`.
The old `storyPlan` goes too; the block below declares it again.
Put this in its place:

```ts
    const storyPlan = {
      ...context,
      premise: String(plan.premise || context.description),
      world: String(plan.world || ""),
      continuity,
      chapterOutline: planChapters,
      characterList: cast,
    };
    const spentAfter = await monthSpendCents();
    const { error: holdError } = await admin.from("bot_batches").update({
      status: "reviewed",
      review_state: "awaiting_approval",
      chapters_written: written.length,
      chapters_approved: 0,
      provider: written[0]?.provider || null,
      cost_cents_actual: spentAfter - spendBeforeForBatch,
      working_state: {
        stage: "awaiting_approval",
        story_id: storyId,
        user_id: owner,
        title,
        genre: spec.genre,
        description: description || context.description,
        story_plan: storyPlan,
        versions,
        expected_body: existingBody,
        planned_chapters: NOVEL_LENGTH_CHAPTERS,
        finished: startNumber - 1 + written.length >= NOVEL_LENGTH_CHAPTERS,
      },
      locked_until: null,
      blocked_reason: null,
      error: null,
    }).eq("batch_id", batch.batch_id);
    if (holdError) throw new Error("Could not hold the batch for approval: " + holdError.message);

    return json({
      bot,
      batch_id: batch.batch_id,
      status: "awaiting_approval",
      chapters_written: written.length,
      published: false,
    });
```

---

## Why this matters

Three faults in the current live behaviour, all seen tonight:

1. **The bot self-approves.** Its save path records internally reviewed chapters as approved, so
   no human decision is ever required.
2. **The live database still syncs unapproved chapters.** The approval gate and the delete guard
   exist only in the unapplied script on `approved-only-sync-script` at `747834c8`.
3. **There is no pending-approval event**, so a phone notification wired today would be a switch
   that never fires at the right moment.

This change creates that event. Notifications come after it, not before.

## Before applying

- Confirm `approve_story_bot_batch` and `reject_story_bot_batch` are live. The held batch has no way
  out of `awaiting_approval` without them — it would simply park forever.
- Type-check before deploy. The deploy type-checks, so a syntax error stops there rather than
  reaching production.
- Keep `AUTONOMOUS_WRITES_RELEASED = false`. Applying this does not unlock either bot; that stays
  closed until the safeguards are verified.
- Production is untouched by this document. Nothing here has been applied.
