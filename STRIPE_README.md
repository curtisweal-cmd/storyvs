# StoryVerse — Stripe billing and payments reference

> **Status: configuration and implementation reference only.** The repository contains billing code and setup notes. The audit did not establish that a Stripe account, products, prices, webhooks, or live payment flows are configured and verified. Do not describe billing as live until the checklist below passes.

## Product decisions recorded in the repository

The current `BILLING_SETUP.md` specifies:

- StoryVerse Plus: **CAD $6.99 per month**.
- Free accounts remain available.
- Plus entitlement: **100 AI writing generations per Stripe billing period**.
- Free accounts retain the existing wallet and one-time credit packs.
- Author-paid subscriptions and creator payouts are a separate future feature.
- The app URL fallback is `https://curtisweal-cmd.github.io/storyvs`.

These are documented product decisions, not proof that a Stripe product/price or customer subscription exists. Confirm the price and entitlements with the owner before changing them.

## Payment architecture described by repository code

There are two separate Stripe paths:

1. **Credit packs:** the `payments` Edge Function and `STRIPE_WEBHOOK_SECRET`. The webhook flow must validate Stripe's signature and record a purchase/credit grant exactly once.
2. **StoryVerse Plus membership:** `storyverse-billing` and `storyverse-billing-webhook`, using `STRIPE_SECRET_KEY`, `STORYVERSE_PLUS_PRICE_ID`, and `STRIPE_BILLING_WEBHOOK_SECRET`.

Do not interchange the two webhook secrets. Each endpoint needs its own Stripe endpoint signing secret.

### Live Supabase deployment observed

| Edge Function | Deployed version | JWT verification |
|---|---:|---|
| `payments` | 17 | false |
| `storyverse-billing` | 12 | true |
| `storyverse-billing-webhook` | 9 | false |

JWT verification being disabled on webhook endpoints is expected only if the handler verifies the Stripe signature against the raw request body and rejects invalid signatures. Verify this in the exact deployed code.

## Environment variable names

Set values only in Supabase Edge Function Secrets or a dedicated secret manager:

| Variable | Purpose |
|---|---|
| `STRIPE_SECRET_KEY` | Server-side Stripe API authentication for membership workflow |
| `STORYVERSE_PLUS_PRICE_ID` | Stripe recurring Price ID for the Plus plan |
| `STRIPE_BILLING_WEBHOOK_SECRET` | Signing secret for the membership webhook endpoint |
| `STRIPE_WEBHOOK_SECRET` | Separate signing secret for the credit-pack payments webhook |
| `APP_URL` | Return URL after checkout/portal; optional fallback is documented in code |
| `SUPABASE_URL` | Supabase project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only privileged Supabase access; never expose to browser |

Never commit real values, even in private branches or examples. Use placeholders in documentation and test credentials only in the Stripe test environment.

## Stripe Dashboard setup — not yet verified

The existing setup document describes these intended steps:

1. Create a product named **StoryVerse Plus**.
2. Create a recurring monthly price of **CAD $6.99** and record its Price ID.
3. Configure the Customer Portal for payment-method updates, subscription cancellation, and invoice history.
4. Configure the membership webhook endpoint:
   `https://zneearpfdxhtongxzynd.supabase.co/functions/v1/storyverse-billing-webhook`
5. Subscribe the endpoint to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `charge.dispute.created`
   - `charge.refunded`
   - `radar.early_fraud_warning.created`
6. Copy that endpoint's signing secret into Supabase as `STRIPE_BILLING_WEBHOOK_SECRET`.
7. Configure the credit-pack webhook separately and store its signing secret as `STRIPE_WEBHOOK_SECRET`.

The above is the repository's documented setup plan. It was not confirmed against a connected Stripe dashboard during this audit.

## Test-mode acceptance checklist

- [ ] Confirm the correct Stripe account and business identity.
- [ ] Confirm test mode is selected and test keys are used.
- [ ] Create/confirm the CAD $6.99 monthly test Price ID.
- [ ] Verify server creates a Checkout Session for the intended authenticated user.
- [ ] Verify success and cancel return URLs.
- [ ] Verify webhook signature checking uses the raw request body.
- [ ] Verify duplicate webhook delivery is idempotent.
- [ ] Verify subscription creation grants exactly the documented entitlement.
- [ ] Verify subscription update, cancellation, renewal, failed payment, refund, dispute and early-fraud events update entitlement safely.
- [ ] Verify the Customer Portal is scoped to the signed-in user's Stripe customer.
- [ ] Verify credit-pack purchase grants credits once and only once.
- [ ] Verify a user cannot grant credits or Plus access by calling a browser endpoint directly.
- [ ] Verify logs do not expose payment data, customer secrets, or webhook signing secrets.
- [ ] Record test event IDs and evidence in GitHub without including personal payment data.
- [ ] Keep live mode disabled until all tests pass and tax/legal readiness is reviewed.

## Tax and Canadian readiness

The existing `BILLING_SETUP.md` says Stripe Tax was to remain off during development and that tax obligations must be checked before real payments. This is not tax advice. Before accepting real payments, confirm applicable GST/HST/PST obligations, registration thresholds, invoice/receipt requirements, refund terms, privacy disclosures, and business details for the jurisdictions served.

## Current known limitations

- No verified evidence in this audit that a live product, recurring price, customer portal, webhook endpoint, or live subscription has been created.
- No verified evidence that a successful end-to-end Stripe test checkout and webhook cycle has passed.
- No verified evidence that the Stripe account connection was available to this audit.
- The live Supabase functions exist, but deployed code and GitHub source have not been proven byte-for-byte identical.
- Stripe secrets are not audited for presence or value. Do not share them to prove setup; verify names/status inside the Supabase dashboard.

## Safe operating rules

- Keep test and live mode separate.
- Never put secret keys or webhook signing secrets in `index.html`, GitHub Actions logs, issues, screenshots, or public documentation.
- Do not manually grant paid entitlements in production to repair a webhook without a documented, audited administrative process.
- Treat Stripe webhook delivery as at-least-once; implement idempotency using event IDs and durable records.
- Never trust a success redirect as proof of payment; verify the signed webhook and Stripe object state server-side.
- Do not activate subscriptions or collect real payments as part of a code/documentation change.
