# story-bot: provider retry backoff

Apply to the deployed `story-bot` source (version 49), after the owner-approval gate. Keep
`AUTONOMOUS_WRITES_RELEASED = false`. Not yet type-checked or run.

**Status: specification only. Not applied, not deployed, not merged.**

## Why

Every batch that has failed so far stopped for the same reason: the provider refused the call.
From the live evidence:

| Batch | Outcome |
|---|---|
| Romance, latest | Rejected at continuation-plan review, score 65, 0 chapters |
| Dark Fantasy, latest | Interrupted, 0 chapters |
| Dark Fantasy, another | 1 chapter approved, then the word-count check blocked it |
| Others | Gemini 503s, and the Supabase 150-second execution limit |

And the usage dashboard shows a tall block of **429 TooManyRequests**, with no meaningful 503 bar.
That distinction matters. A 503 means the provider is overloaded. **A 429 means this account has
exceeded its own quota.**

A single batch makes more than a dozen calls inside a couple of minutes — one plan review, three
chapter reviews, up to six rewrites and their reviews, a continuity pass and a creative-director
pass. On the free tier both the per-minute and the per-day ceilings are low, so that burst is very
likely crossing the per-minute ceiling.

The current backoff is tuned for a capacity blip — roughly 1.2 seconds, then 2.4. A per-minute
quota needs a longer wait to give the window time to refill. This change is small and free.

## Edit 1: raise the backoff

In `_shared/ai.ts`, find the retry delay sequence — the two attempts at roughly 1200 ms and 2400 ms.
Replace with three attempts at **5000 ms, 10000 ms, 20000 ms**, keeping the existing jitter.

```ts
// Was: ~1.2s, ~2.4s — tuned for a capacity blip.
// A 429 is a per-minute quota, not a blip. Give the window time to refill.
const RETRY_DELAYS_MS = [5000, 10000, 20000];
```

Keep the jitter. Two bots retrying in lockstep collide again, so a random offset per attempt stays.

## Edit 2: keep the correct retry classification

The existing classification is already right and must not change:

- **Retry:** 429, 500, 502, 503, 504, timeouts, network faults.
- **Do not retry:** other 4xx. A malformed request will fail the same way every time, and retrying
  it only spends budget.

## Edit 3: state the ceiling

Three attempts at 5/10/20 seconds means a rate-limited pass waits up to 35 seconds before giving up.
Two things follow, and both are deliberate:

- A batch now runs longer. The schedule's timeout is already raised to 300000 ms (five minutes)
  for exactly this reason, because a batch makes roughly a dozen calls.
- A pass that still fails after 35 seconds parks the batch with a reason. That is the correct
  outcome, and it is not the same as a batch that failed silently.

## What this does not do

- It does not unlock either bot. `AUTONOMOUS_WRITES_RELEASED` stays false.
- It does not raise `BOT_MONTHLY_BUDGET_CENTS`. Spend is about $0.22 of $30, so money is not the
  constraint.
- It does not change the quality gate. The romance batch rejected at score 65 was **the gate working
  correctly**, not a provider failure. Raising the backoff will not make that plan pass, and it
  should not.

## Before applying

1. Apply the owner-approval gate first — `story-bot-owner-approval.md` on this branch.
2. Type-check. The deploy type-checks, so a syntax error stops there rather than reaching production.
3. Probe the provider with `kind: \"probe\"` before a controlled run. A reply of `probe: ok` means a
   hand-run batch is worth doing.
4. Run **one** batch with the schedule still off. Check `bot_batches` and `story_chapters`: three
   chapters, word counts between the minimum and target, the batch reading reviewed or blocked with
   a reason — never silently published.
5. Enable the schedule only after a batch completes cleanly end to end.

Production is untouched by this document. Nothing here has been applied.
