# StoryVerse — fix status

This file is a short pointer to the single operational record. The current status, live inventory, migration history, deployed-source parity and release checklist are maintained in [OPERATIONS_README.md](./OPERATIONS_README.md).

## Findings checked 2026-12-22

- **Gemini model:** no `gemini-2.5-flash` literal remains in the current repository source. Shared bot AI defaults to `gemini-3.8-flash` and includes `gemini-3.5-flash-lite` as a Gemini fallback. Supabase secret values were not readable in this audit; verify the configured model secrets in the dashboard before any bot unlock.
- **Retry/backoff:** already implemented in `supabase/functions/_shared/ai.ts`; the deployed `story-bot` shared AI module matches the current repository copy.
- **Genre lock:** not implemented in the live schema. The `novels` table lacks `genre_locked_at` / `genre_locked_by` and no genre-lock trigger exists. The reviewed SQL patch is `supabase/patches/genre-lock-enforcement.sql`. It is not applied.
- **Backend parity:** all 12 deployed functions were inventoried. Missing `story-bot-decision` and `story-save` source files were added from deployed source; mismatched deployed versions are preserved under `supabase/deployed-snapshots/2026-12-22/`.
- **Bot safety:** both bot release locks remain false; both bot cron schedules were observed inactive; no series schedule was observed.
- **Production:** no database migration, live SQL change, Edge Function deployment, schedule activation or bot invocation was performed.

See [OPERATIONS_README.md](./OPERATIONS_README.md) for the exact inventory, outstanding work and release gates.
