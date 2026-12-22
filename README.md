<img width="720" height="1280" alt="247" src="https://github.com/user-attachments/assets/795cb9e7-3dc7-437d-87f4-ece2e0563654" />
<img width="1080" height="2340" alt="454" src="https://github.com/user-attachments/assets/b7d3bda5-c49f-4baf-b04e-dd6bf031f2e9" />
<img width="960" height="1025" alt="619" src="https://github.com/user-attachments/assets/4d9a1c05-1fe1-4bf0-a007-ca84d4889675" />
<img width="960" height="1025" alt="617" src="https://github.com/user-attachments/assets/76e2f43a-f2a9-4bca-a3a6-7d99cd3bf94d" />
<img width="1080" height="1620" alt="616" src="https://github.com/user-attachments/assets/a457397b-5e2c-4878-8f0a-faa5bd70ac8f" />
# StoryVerse

StoryVerse is a mobile-first writing and reading community. The current frontend is a single-page `index.html` backed by Supabase.

## Current app features

- Email/password accounts through Supabase Auth
- Public stories and private author drafts
- Creator profiles
- Public suggestion board
- Public artwork gallery backed by Supabase Storage
- Browser read-aloud controls
- AI story continuation through the authenticated `story-ai` Edge Function
- Free AI credit wallet and StoryVerse Plus billing foundation

## Backend setup

Choose one setup path:

- **Supabase Dashboard:** paste the entire [`SUPABASE_SETUP.sql`](SUPABASE_SETUP.sql) file into the SQL Editor and run it once.
- **Supabase CLI:** apply the timestamped migrations in order with `supabase db push`.

Do not run the combined SQL file as well as the CLI migrations. The core schema creates profiles, stories, ideas, art, wallets, the five-credit starter balance, storage policies and server-only credit spending/refund RPCs.

Deploy the Edge Functions from a checkout containing this repository:

```sh
supabase login
supabase link --project-ref zneearpfdxhtongxzynd
supabase db push
supabase functions deploy story-ai
supabase functions deploy storyverse-billing
supabase functions deploy storyverse-billing-webhook
```

Set the server-side secrets in Supabase before enabling AI or billing. Never place a service-role key, Gemini key, Stripe secret key, or Stripe webhook secret in `index.html`.

For billing configuration and test-mode checks, see [BILLING_SETUP.md](BILLING_SETUP.md).

## Validation

GitHub Actions checks the inline JavaScript in `index.html` for syntax errors on pushes and pull requests. This is a parse check, not a browser or live-backend integration test.

## Launch status

The repository contains the app and backend setup code. A code commit does not automatically apply database migrations or deploy Edge Functions to the hosted Supabase project. Do not enable live subscriptions until test-mode checkout and webhook flows have been verified.

## Backend, billing and operations references

- [Supabase backend reference](SUPABASE_README.md) — live project inventory, Edge Functions, database/migration parity, Storage, security findings and safe setup.
- [Stripe billing reference](STRIPE_README.md) — documented products/pricing, payment paths, webhook configuration, test checklist and current verification limits.
- [Project operations and source-of-truth guide](OPERATIONS_README.md) — architecture, AI safeguards, release discipline and whole-app completion checklist.

These references include an audit snapshot dated 2026-12-22. They do not certify that production is reproducible from GitHub; see the explicit migration and source-parity warnings before deploying.
