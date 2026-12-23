# StoryVerse — handover

Everything a person needs to move this forward. Written 22 December 2026. Read top to bottom once, then
work the queue at the end.

---

## 1. What is in the repository, and what it is for

Repository: `curtisweal-cmd/storyvs`. Live app: GitHub Pages from `main`.

### The record — read these first

| File | What it settles |
|---|---|
| `STORYVERSE-ORDERS.md` | The rules. Genre freedom, the six-stage cycle, manuscript protection, publication. |
| `DECISIONS-LOCKED.md` | Every decision taken, with the reasoning. |
| `DRAWER-LOCKED.md` | The left drawer: Plot, Writing Rules, Format, Pools — and what lives in each. |
| `GENRE-FORMAT-TEXTBOXES.md` | Twenty genres, eleven format controls, the option counts. |
| `LIVE-DATABASE-2026-12-22.md` | What the live database actually contains, read directly. |
| `FIXES-TO-APPLY.md` | The three fixes, with SQL and secret values. |
| `RIGHTS-AND-AUTHORSHIP.md` | Who owns what, and what may be licensed. |
| `BOT-SYNC-PLAN-REVIEW.md` | The two bot faults, kept separate. |
| `PHONE-ACCEPTANCE-2026-12-22.md` | The owner's device run. The only phone evidence that exists. |
| `AUDIT-2026-12-22.md` | The read-only audit of the bot pipeline. |

### The rest of the locks

`CONTENT-ONE-DIAL.md` · `READER-BOT-PRICING.md` · `THREE-MORE-LOCKS.md` · `DECISION-21-CONTEXT-AND-POOLS.md` ·
`DECISION-STORY-AI-MERGE.md` · `BOT-APPROVAL-AND-GRANT.md` · `APPROVAL-PAGE.md` · `DRAWER-LOCKED.md`.

### Specs for work not yet built

| File | Branch | What it specifies |
|---|---|---|
| `story-bot-owner-approval.md` | `owner-approval-gate` | A batch waits for the owner instead of self-approving. |
| `story-bot-retry-backoff.md` | `owner-approval-gate` | Three attempts at 5/10/20s for the 429s. |
| `APPROVAL-PAGE.md` | `approval-page` | The owner-only approval section on the Account page. |
| `BOT-APPROVAL-AND-GRANT.md` | `bot-approval-and-grant` | Two bots, the grant, separate wallets. |
| `sql/approved_only_sync.sql` | `approved-only-sync-script` | The tested sync script. Header warns it rebuilds `stories.body`. |
| `supabase/migrations/202612220002_genre_lock_and_batch_publish_guard.sql` | `main` | Genre lock column and the published-with-zero-chapters guard. |

---

## 2. The facts, read from the live project

Project `zneearpfdxhtongxzynd`, us-east-1, Postgres 17, healthy.

**Batches: 18, none completed.** Nine blocked, five failed, four marked published with zero chapters.

**The last attempt was 22 December at 01:05 UTC.** Nothing has run since — both cron jobs are inactive.

**Why runs stop**, in the batches' own words:

| Cause | Count |
|---|---:|
| Gemini 503 — model under high demand | 5 |
| `Gemini 404: models/gemini-2.5-flash is no longer available` | 2 |
| `groq 429`, or `openrouter returned too little text` | 1 |
| No rewrite provider produced a chapter of 1,800 words | 1 |
| Edge Function exceeded the 150-second wall-clock limit | 1 |
| Plan review rejected the premise (58, 65) | 2 |

**Two of those are configuration, not load.** The retired model name returns 404 every single time.

**Novels:** Echoes of the Skyline (romance, 2 chapters, 5,773 words), The Gloamspire Covenant (dark fantasy,
2 chapters, 3,233 words), one Gate 1 test novel.

**Functions: 13 deployed.** `story-bot` v51, `story-ai` v31, `story-review` v9, `story-series` v19,
`story-save` v1, `story-narration` v4, `story-media` v14, `payments` v17, `storyverse-billing` v12,
`storyverse-billing-webhook` v9, `manuscript-backup` v1, `story-bot-decision` v1.

**Migrations: 40 applied.** The last two landed today — `story_bot_owner_approval` at 11:59 and
`grant_bot_batch_decisions_to_service_role` at 17:49.

**Both bot functions check a schedule token, not an account.**

---

## 3. The queue

### 1. Change the retired model name — unblocks everything

Supabase → Edge Functions → Secrets:

```
AI_MODEL               = gemini-3.5-flash-lite
GEMINI_MODEL           = gemini-3.5-flash-lite
GEMINI_FALLBACK_MODELS = gemini-3.5-flash-lite,gemini-3.5-flash
```

Confirm first whether it is a secret or hard-coded in `story-review` / `story-bot`.

### 2. Apply the retry backoff and the approval gate

Both on `owner-approval-gate`: `5d353086` and `c971af6b`. Keep `AUTONOMOUS_WRITES_RELEASED = false`. Run the
three checks in `APPROVAL-GATE-CHECKS.md` first.

### 3. Run one batch by hand, schedule off

Expect a held batch at `status = 'reviewed'` or a parked batch with a written reason — never a silent
publish.

### 4. Apply the genre lock and the publish guard

`202612220002_genre_lock_and_batch_publish_guard.sql` on `main`. Run Step 1 first and keep the output; Step
4 is commented.

### 5. Paste the look into the app

`NEW-LOOK.css` at `29ea92ce` — append to the **very end** of the `<style>` block in `index.html`, or the two
`:root` blocks already there beat it. `WRITING-SCREEN-STRIPS.html` at `d867418a` — into the Writing Studio
above the manuscript page.

### 6. Build the left drawer

Per `DRAWER-LOCKED.md`. Full height, overlays the page, sliver when minimised. Plot (25 typed boxes),
Writing Rules (8 choosers), Format (2 choosers plus the fourteen structure steps), Pools.

### 7. Build the approval section

Per `APPROVAL-PAGE.md`. Account page, owner only, enforced in the client and by RLS on `bot_batches`.

### 8. Wire the fields that do not save

Main character, The problem/conflict, The world and setting, Important characters, Chapter ideas. Point of
view (`novelPOV`) and Tense (`novelTense`) are real; Tone and Pacing do not exist. The silent failure is
the cause — use the existing `.save-status` element.

### 9. Resolve the four conflicts

| PR | Rule |
|---|---|
| #21 | Take its `index.html`; keep `main`'s context module — #21's has no format fields. |
| #30 | Preserve existing auth unless the newer version demonstrably fixes it without breaking sign-in. |
| #25 | One file, `story-ai`. Keep `main`'s 410 for `teach`; take its context work; correct the argument order; delete `TEACHER_SYSTEM`. |
| #15 | Claims v48; live is v51. Check before closing or merging. |

Work on a branch, never directly on `main`.

### 10. Put the pictures in

`account.png`, `collaboration.png`, `home-library.png`, `writing-studio.png` into `reference/`. The folder
holds only an 11-byte `PLACEHOLDER` file, which should go.

### 11. Split the two bots

Per `BOT-APPROVAL-AND-GRANT.md` — after a batch completes.

### 12. Back up the manuscripts

Twelve stories, eighteen versions, five chapters, no verified current export.

---

## 4. Decided, not to be reopened

**Writing Studio** is the writing page. Four tabs. The drawer has four groups; Tone lives in Writing Rules
only, Genre in Format only. **Content** is one dial: Clean · Mild · Mature. **Genre** is drawn at the start
of a book and locked for it, rotating only at book boundaries. **The title** is generated, not pooled.
**The grant** is five batches at 6,000 words, carrying across a book boundary. **The reader bot** charges
per 6,000-word batch, on delivery, and draws from its own pools. **The owner is the only reviewer.**
**Read aloud** lives in the assistant panel only. **Writing School** is removed — `teach` returns 410.

## 5. Never touched

Existing stories, chapters and versions. The `bot_id` filter and the other-bot check in
`append_story_bot_batch`. Both bot locks until one batch completes cleanly. The forum.

---

## 6. The honest gaps

- **No bot batch has ever completed.**
- **No phone test since the restyle was specified.**
- **The repository cannot rebuild production** — 40 live migrations and 13 functions against fewer in the repo.
- **The four PRs do not merge.**
- **The pictures are only in the chat.**

---

*Written from the live project, the repository, and the owner's own reports. Nothing here has been applied or
deployed.*
