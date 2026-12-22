# Deployed Edge Function snapshots — 2026-12-22

These files are exact read-only source snapshots retrieved from the connected Supabase project on 2026-12-22. They record what was deployed at that time; they are **not** deployment targets and must not be copied over the canonical source without review.

- Live project: `zneearpfdxhtongxzynd`
- Inventory: [manifest.json](./manifest.json)
- No database records, secrets, user manuscripts or environment-variable values are included.

## Why snapshots exist

The live runtime and the current GitHub source are not fully identical. In particular, the deployed bot/reviewer/series functions use some older shared modules, and the billing source has drifted. Replacing current source wholesale with an older deployed bundle could discard newer changes. These snapshots preserve the runtime evidence while `supabase/functions/` remains the reviewed source intended for future deployments.

## Snapshot layout

- `story-bot-v51/`: deployed entrypoint and deployed `_shared/story-context.ts`; its deployed `_shared/ai.ts` matched the current repository copy.
- `story-review-v9/`: deployed entrypoint and deployed `_shared/ai.ts`.
- `story-series-v19/`: deployed entrypoint and deployed `_shared/story-context.ts`.
- `storyverse-billing-v12/`: deployed entrypoint.

The live `story-bot-decision` and `story-save` entrypoints were missing from the active GitHub source tree and have been added under `supabase/functions/` from the deployed versions.

## Safety

Do not deploy these snapshots. Keep the autonomous bot release locks closed and schedules inactive. Reconcile source, shared dependencies, function authentication settings and database RPC contracts before any approved production deployment.
