# StoryVerse — the reader bot's price

Decision, 22 December 2026. **Locked.**

Owner's reasoning, in their own words: the charge is per 6,000-word batch, "so you might as well get
the full six thousand."

---

## The price

**$2.50 per 6,000-word batch.** One batch, one charge. Not a subscription, not a per-generation fee, not
a per-thousand-words meter.

At $2.50 a batch, a twelve-chapter novel bought in four batches costs $10 — roughly ten to fifteen
minutes of reading per purchase.

## What follows from it

**A paid batch must reach 6,000 words.** The reader pays for a full batch, so a full batch is what they
get. The bot keeps writing until it hits the target; the rewrite loop that already exists
(`BOT_MAX_REWRITES`) is what carries it there.

**A batch that parks is not charged.** If it stops at 4,000 words because every provider failed, the
reader got nothing usable. The charge lands on delivery.

**The grant decrements on delivery, not on attempt.** Five granted batches means five batches delivered.

**The price is stated before the batch starts.**

## The price box has three options

**$2.50 is the launch price.** Two alternatives sit with it, so the number can move without a new
structure:

| Option | Reading |
|---|---|
| **$1.99** | Cheapest, most habit-forming. Slightly under the impulse-buy line. |
| **$2.50** | **The launch price.** Reads as a fair short serial episode. |
| **$4.99** | Premium. Roughly 90 per cent margin but a slower first purchase. |

## What this does not settle

**Whether the owner's own bot is charged.** It is not. The owner's bot runs on the owner's account and
spends no coins; the reader's bot is the paid one.

**Whether a partial batch can be sold.** No — see `TWO-MORE-LOCKS.md`. The unit is the batch.

## Separate wallets

The owner's spending and a reader's spending are two ledgers. A busy day for readers cannot eat the
owner's writing budget.

---

*Locked 22 December 2026. Nothing here is applied. Both bot locks closed.*
