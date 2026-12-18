# StoryVerse billing setup (not live until these steps are completed)

## Membership decision
- StoryVerse Plus: CAD $6.99 per month.
- Free accounts remain available.
- Plus entitlement: 100 AI writing generations per Stripe billing period.
- Free accounts keep the existing wallet and one-time credit packs.
- Authors' own paid subscriptions and creator payouts are a separate later feature.

## Required Supabase setup
1. Apply both migrations in timestamp order: `202612180001_storyverse_subscriptions.sql`, then `202612180002_storyverse_core_schema.sql`. The second migration creates the core app tables, five-credit starter wallets, storage bucket and access policies.
2. Deploy `storyverse-billing` and `storyverse-billing-webhook`.
3. Redeploy `story-ai` after applying the migration.
4. Set Edge Function secrets (never put these in index.html):
   - `STRIPE_SECRET_KEY` — restricted Stripe secret key with customer, checkout session, subscription, and billing portal permissions.
   - `STORYVERSE_PLUS_PRICE_ID` — recurring Price ID for the CAD $6.99/month StoryVerse Plus plan.
   - `STRIPE_BILLING_WEBHOOK_SECRET` — signing secret for the membership webhook endpoint. (`STRIPE_WEBHOOK_SECRET` is the separate credit-pack webhook used by the `payments` function.)
   - `APP_URL` (optional) — full app address Stripe returns people to. Defaults to https://curtisweal-cmd.github.io/storyvs.
   - Existing `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` must remain configured by Supabase.

## Required Stripe setup
1. StoryVerse is not currently collecting GST/HST. Leave Stripe Tax off during development; before accepting real payments, check whether the business must register and collect GST/HST or other sales tax.
2. Create one product named **StoryVerse Plus** and a recurring monthly price of **CAD $6.99**. Save its Price ID as `STORYVERSE_PLUS_PRICE_ID`.
3. Configure the Customer Portal to allow payment-method updates, subscription cancellation, and invoice history.
4. Add a webhook endpoint pointing to:
   `https://zneearpfdxhtongxzynd.supabase.co/functions/v1/storyverse-billing-webhook`
5. Subscribe to:
   - `checkout.session.completed`
   - `customer.subscription.created`
   - `customer.subscription.updated`
   - `customer.subscription.deleted`
   - `invoice.paid`
   - `invoice.payment_failed`
   - `charge.dispute.created`
   - `charge.refunded`
   - `radar.early_fraud_warning.created`
6. Copy the webhook signing secret into Supabase as `STRIPE_BILLING_WEBHOOK_SECRET`.

## Safety status
- The UI and server-side function code are committed, but functions are not deployed from this repository automatically.
- No live product or price has been created, no live subscription has been activated, and no payment has been taken.
- Test with Stripe test-mode keys and a test Price ID first. Only switch to live after checkout, cancellation, renewal, failed-payment, and webhook tests pass.
