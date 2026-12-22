# StoryVerse — project operations and source-of-truth guide

## Source of truth

The GitHub repository is the authoritative, version-controlled record for StoryVerse source code, decisions, requirements, architecture, test evidence, blockers and handoffs:

- Repository: https://github.com/curtisweal-cmd/storyvs
- App URL recorded in repository: https://curtisweal-cmd.github.io/storyvs/
- Supabase project ref: `zneearpfdxhtongxzynd`

Keep project records in GitHub. Chat can be used to coordinate, but do not leave locked decisions or technical handoffs only in chat.

## System overview

- Frontend: single-page `index.html`, mobile-first, hosted on GitHub Pages according to the repository README.
- Backend: Supabase Postgres, Auth, RLS, Edge Functions, Storage, triggers and scheduled jobs.
- AI: provider routing and model settings are read from server-side environment variables; never expose provider keys to the browser.
- Narration: `story-narration` backend exists; product decision is browser/device speech synthesis as the free default, with external TTS optional and never required for ordinary writing.
- Billing: separate credit-pack and StoryVerse Plus code paths. Payments remain unverified until test-mode end-to-end evidence exists.
- CI: repository README says GitHub Actions checks inline JavaScript syntax in `index.html`. A syntax parse is not a full UI, browser, backend or payment test.

## Product and AI-writing safeguards

The recorded collaboration design uses two genre-focused novel-writing bots (Dark Fantasy and Contemporary Romance) with Gemini as creative director/reviewer. For each three-chapter batch: lead bot plans; Gemini reviews the plan; lead writes; the second bot reviews continuity, dialogue, pacing and quality; Gemini checks plot holes/repetition; lead applies approved improvements.

Safeguards:
- Existing human-authored story content and continuity must be preserved.
- One bot must not overwrite another bot's work or existing chapters.
- No autonomous writing until permissions, preservation safeguards, budget controls, rollback and review gates are verified.
- The two live cron jobs were both inactive at the audit. Keep them inactive until the owner explicitly approves activation after safeguards pass.
- The deployed bot pipeline must be checked against the GitHub source before changes.

## Release discipline

1. Work on a feature or documentation branch.
2. Inspect the current source and relevant production metadata before editing.
3. Make a small, reviewable commit with tests/evidence.
4. Open a pull request; do not silently merge.
5. Verify CI and review security/data implications.
6. Test against a separate development Supabase project.
7. Reconcile migrations and function source before any production deploy.
8. Obtain explicit approval before production schema changes, function deployments, enabling scheduled bots, or accepting live payments.
9. Record exact commit, test results, deploy target and rollback plan in GitHub.

## Current audit status — 2026-12-22

| Area | Observed | Verification state |
|---|---|---|
| Supabase project | ACTIVE_HEALTHY, PostgreSQL 17 | Project status confirmed |
| Edge Functions | 10 deployed | Versions listed in `SUPABASE_README.md`; exact source parity not proven |
| Database migrations | 38 applied in live history | GitHub main has 16 SQL migration files; reconciliation incomplete |
| Storage | `art` public, `narrations` private | Bucket metadata confirmed; full object-policy review remains |
| Bot schedules | Two jobs present, both inactive | Confirmed |
| Stripe | Billing code and setup notes exist | Account/products/webhooks/test checkout not verified |
| Frontend | `index.html` app exists | Full mobile/browser acceptance not proven by this audit |
| Reproducible deployment | Not demonstrated | Blocked on migration and backend parity work |

## Open backend synchronization work

- PR #25: https://github.com/curtisweal-cmd/storyvs/pull/25 — draft synchronization of deployed Edge Function source.
- Issue #26: https://github.com/curtisweal-cmd/storyvs/issues/26 — whole-app GitHub migration and deployment parity.
- PR #23: https://github.com/curtisweal-cmd/storyvs/pull/23 — Pocket FM readiness documentation.
- PR #24: https://github.com/curtisweal-cmd/storyvs/pull/24 — project continuity documentation.
- PR #21: frontend/context reconciliation work.

These are prior known references; confirm current PR/issue state before relying on them. Documentation added in this branch does not close those technical gaps.

## What belongs in GitHub vs hosted services

**Commit to GitHub:** application source, reviewed SQL migrations, Edge Function source and shared modules, Supabase config, dependency lockfiles, tests, CI, schema documentation, deployment runbooks, architecture and decision records.

**Keep in protected services:** database passwords, service-role keys, JWT secrets, Stripe and AI provider keys, webhook signing secrets, user accounts, private story manuscripts, personal data, payment records and private uploaded media. Back up production data through approved encrypted backups with access controls; do not put raw production dumps in a public repository.

## Definition of done for whole-app source migration

- [ ] Frontend and all assets needed to build/run are committed.
- [ ] All 10 deployed Edge Functions and their exact shared dependencies are committed.
- [ ] All 38 live migration-history entries are reconciled with reviewed migration files; no guessed or duplicate migrations.
- [ ] Current schema snapshot includes tables, views, functions/RPCs, triggers, policies, grants, extensions and indexes.
- [ ] Auth configuration and redirect/email settings are documented without user data.
- [ ] Storage buckets, policies and lifecycle/backup expectations are documented.
- [ ] Cron jobs and their auth/token design are version-controlled; current activation state is recorded.
- [ ] Stripe test configuration and webhook behavior are documented; no secrets are committed.
- [ ] Clean checkout can build a separate development environment from scratch.
- [ ] Automated tests and phone/browser acceptance tests pass with evidence.
- [ ] A reviewed rollback plan exists.
- [ ] Production parity has been checked after any approved deployment.

**Until all items are checked with evidence, do not call the repository a complete, verified backup of the live app.**
