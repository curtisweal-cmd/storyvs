# Bot Wheel and the 20 Core Writing Rules

Branch: `feat/floating-bot-wheel`. Nothing here is live until it is merged and deployed.

## What it adds

- **Floating Bot Wheel** (`assets/bot-wheel.js`): a round "Bots" button beside the Assistant,
  bottom-left by default, movable to the middle (remembered per phone). Owner/admin only.
  - Pick the writing bot (Dark Fantasy or Romance).
  - **Your direction** box (optional). When written, it steers the batch and comes first.
    When empty, the bots follow the selected options with only a little freedom.
  - Seven bot boxes on the wheel: Plot, Characters, Dialogue, World, Narration, Continuity, Quality.
    Every list always has a choice selected (defaults pre-ticked), so the bots are always guided.
  - Centre button: **Write 3 chapters** → summary → Start. Uses the existing story-bot batch
    pipeline: one chapter at a time, checked, saved after every step, resumable, and
    **held in Approvals until the owner approves**. Nothing is published automatically.
- **One shared copy of the 20 rules** (`supabase/functions/_shared/writing-rules.ts`), loaded into the
  system prompts of story-bot (writer, planner, reviser), story-review (all three reviewers),
  story-ai and story-series. Change a rule there, bump `WRITING_RULES_VERSION`, redeploy, and every bot
  gets the same updated version. A short rules reminder is also placed at the end of every
  story-bot prompt so the rules are not lost in long contexts.
- **Wheel settings travel with the batch** in `bot_batches.wheel_settings`, so every write, rewrite,
  review and resume uses the same direction and options.

Priority order given to every bot: 1) the author's direction, 2) the selected options,
3) the 20 rules and the story so far, 4) only then the bot's own small freedom. Safety and the
intended audience always apply.

## Deploy (after approval and merge)

```sh
supabase link --project-ref zneearpfdxhtongxzynd
supabase db push            # adds bot_batches.wheel_settings
supabase functions deploy story-bot
supabase functions deploy story-review
supabase functions deploy story-ai
supabase functions deploy story-series
```

If the migration has not run yet, story-bot still works: it logs a warning and writes the batch
without the wheel settings.

## Not in this version

- Batch size is fixed at 3 chapters (the pipeline's tested size). 1- and 5-chapter batches would
  need changes across the batch, review and approval code.
- Chapter length stays on the server's existing limits (about 1,800–2,600 words per chapter).
