# Money — prices and opening payments

**Owner:** Curtis Weal
**Created:** 30 December 2026
**Status:** Prices approved by Curtis. The switch itself has not been flipped.

Curtis approved these prices and asked for payments to be open. This file records them and what still has to happen.

---

## 1. Credit packs

| Pack | Credits | Price (CAD) |
|---|---|---|
| Starter | 100 | $7.99 |
| Novelist | 300 | $19.99 |
| Saga | 750 | $39.99 |
| Full Series | 2,000 | $89.99 |

Price per credit falls as the pack grows — 8.0c, 6.7c, 5.3c, 4.5c — so the larger packs read as the better buy.

## 2. Plus

| Plan | Price | What it gives |
|---|---|---|
| Plus Monthly | $9.99 / month | 500 credits a month, the Pro voices, no per-action cost |
| Plus Yearly | $89.99 / year | The same, two months free |

## 3. Payments

- Currency: **CAD**.
- Processor: **Stripe**. PayPal is not verified and is out of scope, per the master record. Adding it later is a separate job.
- The price is shown before anyone pays. Storyvs never sees or stores a card number.
- GST/HST added where required.
- Refunds: **14 days**, unused credits only. Used credits are not refundable.

## 4. What is true right now

`PAYMENTS_OPEN` is **false**. Buying Plus and credits is closed.

The payment path has never been proven end to end:

- `purchases` holds **one** row — pack `novelist`, 300 credits, 1999, cad, 18 December 2026.
- `storyverse_billing_events` holds **zero** rows. No Stripe webhook has ever fired.
- `storyverse_subscriptions` holds **three** rows, all `status = beta` with a null `stripe_price_id`. Those are free beta grants, not paying customers.

So there is one record of an attempted purchase and no confirmation that any payment ever completed.

## 5. How to open it safely

1. Set `PAYMENTS_OPEN` to **true**.
2. Buy one credit pack yourself, with a real card.
3. Confirm three things:
   - a new row in `purchases`
   - a new row in `storyverse_billing_events`
   - the credits arriving in your wallet
4. Set `PAYMENTS_OPEN` back to **false**.
5. Check the Stripe dashboard shows the same amount.

Only after all three confirmations should it be left open.

## 6. What is not written yet

- No price list in the app's code. The four packs and both Plus plans need putting where the checkout reads them.
- No refund flow. The 14-day rule is written here and nowhere else.
- No seller details for the Stripe receipt.

## 7. Open decisions

- Tax registration: whether Storyvs is registered for GST/HST yet.
- Whether Plus Yearly is offered at launch or added later.

---

*Nothing here changes a live setting. `PAYMENTS_OPEN` is flipped by whoever holds Supabase write access, with Curtis's explicit approval for that exact job.*
