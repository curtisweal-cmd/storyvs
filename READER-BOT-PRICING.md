# StoryVerse — the reader bot's price

Decision, 22 December 2026. **Locked.**

Owner's reasoning, in their own words: the charge is per 6,000-word batch, "so you might as well get the
full six thousand."

---

## The price

**The reader bot charges per 6,000-word batch.** One batch, one charge. Not a subscription, not a
per-generation fee, not a per-thousand-words meter.

## What follows from it

**A paid batch must reach 6,000 words.** The reader pays for a full batch, so a full batch is what they
get. The bot keeps writing until it hits the target; the rewrite loop that already exists
(`BOT_MAX_REWRITES`) is what carries it there.

**A batch that parks is not charged.** If it stops at 4,000 words because every provider failed, the
reader got nothing usable. Charging for it would be charging for a failure. The charge lands on
delivery.

**The grant decrements on delivery, not on attempt.** A run that fails does not spend one of the five.
Five granted batches means five batches delivered.

**The price is stated before the batch starts**, the way every other consuming action in the app states
its cost first.

## What this does not settle

**The amount.** Nothing here sets a number. A price needs the cost per call, the provider's per-render
charge and the expected revenue per reader — and the only cost figure on record is about $0.22 spent
against a $30 ceiling, which is far too little to price on.

**Whether the owner's own bot is charged.** It is not. The owner's bot runs on the owner's account and
spends no coins; the reader's bot is the paid one.

**Whether a partial batch can be delivered at a lower charge.** Currently no — the unit is the batch. A
3,000-word half-batch would be a new decision.

## Separate wallets

The owner's spending and a reader's spending are two ledgers. A busy day for readers cannot eat the
owner's writing budget. This extends the existing rule that Library AI budget stays separate from
customer coins.

---

*Locked 22 December 2026. Nothing here is applied. Both bot locks closed.*
