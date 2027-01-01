# Money — prices and opening payments

**Owner:** Curtis Weal
**Created:** 30 December 2026
**Status:** Prices corrected on 31 December 2026: Curtis kept the store prices. Payments are still closed.

This file records the prices and what still has to happen before payments open.

---

## 1. Credit packs

| Credits | Price (CAD) |
|---|---|
| 30 | $2.99 |
| 100 | $7.99 |
| 300 | $19.99 |

## 2. Plus

$6.99 CAD a month for 100 AI uses. There is no yearly plan.

These are the prices the app already uses (`supabase/functions/_shared/store.ts`). A finished book sells for $4.99 CAD once selling is built.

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

- No refund flow. The 14-day rule is written here and nowhere else.
- No seller details for the Stripe receipt.

## 7. Open decisions

- Tax registration: whether Storyvs is registered for GST/HST yet.

---

*Nothing here changes a live setting. `PAYMENTS_OPEN` is flipped by whoever holds Supabase write access, with Curtis's explicit approval for that exact job.*
