# StoryVerse — project continuity and locked decisions

**Purpose:** durable handoff. This records project rules and latest known state; it does not prove deployed functionality.

## Source-of-truth rules
- Treat this document, GitHub issues/PRs, committed migrations, CI evidence, and verified live tests as the project record.
- Separate verified, reported, blocked, and unknown. Never turn a plan or report into proof of deployment.
- No invented dates, timelines, test results, schema fields, or feature status.
- Preserve existing stories, chapters, drafts, and contributor work. Never overwrite or delete creative content as a shortcut.
- Do not merge, deploy, run migrations, enable billing, or unlock autonomous writing without the applicable gate and explicit authorization.
- Phone testing is incomplete until evidence from a real phone is recorded.

## Product direction
- Product name remains StoryVerse; mobile-first and usable on a real phone.
- Keep the app focused on writing, reading, and the library. Hide unfinished monetization until deliberately re-enabled. No ads or malware.
- Current simplified direction excludes Community, artwork, writing-school/Learn, and other learning features unless explicitly re-approved.
- Library contains current, in-progress, and selected stories. Drafts represent the active story.
- Writing page opens the active story selected in Library.
- Story details, Story planner, Plot, and Narrator must share state and save consistently.
- Manuscript formatting and POV settings must be visible and shared with AI. POV includes second person and third-person omniscient; third-person omniscient is default unless changed.
- Keep version history in Library (three versions); deletion via touch-and-hold menu. Writing page bottom actions: Share with everyone and Save.
- AI Edit My Work and AI Continue Writing belong in floating AI tools. Save before edits and provide undo. Clearly distinguish selected-text and whole-story scope; preserve unselected text.
- Read Aloud is separate from manuscript editing. Free browser/device speech synthesis is default; ElevenLabs optional only, never auto-triggered and never spends writing coins. Narration stays in a minimizable floating Writing Tools menu with Play/Pause/Stop and continues when minimized. No forced page or highlight jumping.
- Navigation must work on phone; single back navigates and double back exits.

## AI writing collaboration — locked safeguards
- Two genre-specific autonomous novelist agents are planned: Dark Fantasy and Contemporary Romance. Gemini is creative director/reviewer.
- For each three-chapter batch: (1) lead bot plans; (2) Gemini reviews plan; (3) lead writes; (4) second bot reviews continuity, dialogue, pacing, quality; (5) Gemini checks plot holes and repetition; (6) lead applies approved improvements.
- No bot may overwrite another bot's work or existing chapters.
- Autonomous writing remains LOCKED/CLOSED until permissions, preservation safeguards, review workflow, and deployment are verified. Planning this workflow does not authorize running it.

## Rights, contributors, and monetization
- As reported by the owner, Section 13 says collaborators own their contributions and license them to the project while members.
- Deferred paid stories require contributors to agree a revenue split before the first sale.
- Do not claim blanket platform ownership or grant rights beyond those actually licensed by all relevant rights holders.
- Monetization/Stripe remains frozen/hidden until its dedicated gate. Canadian-dollar presentation is required if coins are re-enabled. Do not enable payments merely because code exists.
- Pocket FM pitch is blocked pending corrected rights language, written confirmation of AI-content policy, originality/provenance requirements, and completion of all placeholders. See issue #22 and draft PR #23. Do not send pitch or sign licence based on draft wording.

## Completion and acceptance discipline
- Work is proving existing beta functionality, not inventing scope or timelines.
- The beta checklist must reach 10/10 with evidence, and the critical-path loop must pass repeatably on a real phone.
- Community, Publishing, and Coins/payments are to be unfrozen one at a time, in that order, only after their gates pass.
- Preserve evidence and record failures as failures. No gate passes by assumption.

## Latest known blockers and status
- Phone acceptance testing: not performed; zero real-device evidence reported.
- Both autonomous bot locks: CLOSED.
- PR #21: OPEN/DRAFT; canonical frontend/context reconciliation in progress. Keep separate from documentation PRs.
- PR #23: OPEN/DRAFT; Pocket FM readiness documentation only.
- Migration 002 / preservation migration: blocked. It references schema elements not established by committed migrations, including novels.deleted_at, novels.bot_id, stories.author_id, and public.novel_chapters fields title/content/chapter_index. Do not apply it or invent schema. Reconcile against committed schema and prove preservation first.
- A previously reported GitHub Actions run passed JavaScript syntax/parse validation after narration source restoration. A parse check is not phone, browser, database, or end-to-end acceptance.
- Read Aloud: free browser/device speech synthesis default; ElevenLabs optional only.

## Handoff format
For every material change, record exact commit/PR/issue, what was verified and how, what remains unverified or blocked, whether approval is needed, and whether story data, rights, permissions, migrations, or live services are affected.

Never place passwords, API keys, service-role keys, database credentials, or other secrets in GitHub.