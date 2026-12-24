# StoryVerse test copy

A separate copy of the app for trying the new design with login and AI on and payments off.
It has its own web address and its own Supabase project. Nothing here is used by the live app.

1. Make a separate Supabase project. Run `schema.sql`, then `setup-test-account.sql`, then add the invited email by hand.
2. Deploy `supabase/functions/story-ai` there and add an AI key as a secret (for example `GEMINI_API_KEY`).
   Don't deploy `payments` or the billing functions: payments stay off until launch day.
3. Build the page: `node test-copy/build.mjs <preview folder> <output folder> <supabase url> <publishable key> <supabase-js umd file>`.
4. Put the output folder on the test address. When the design changes, repeat steps 3 and 4.

`schema.sql` was read from the live database on 2026-12-24 without changing it. It holds structure only and leaves out the backup tables.
