# StoryVerse writing engine: handoff (24 December 2026)

Summary of the specification. Read before changing code. Nothing here is verified as implemented or tested.

## Locked decisions

- Batches of 1, 3, 5 or 10 chapters. Timers write up to 10, or 3 for a new book.
- Chapter length is chosen by the writer: 2,200-5,000 words per chapter. Batch total is the sum of the chapter targets.
- First review after chapter 1, then every 5 completed chapters (configurable).
- One repair pass per chapter. If it still fails: save, flag, notify, continue, and mark dependent chapters.
- Save after every completed chapter. Keep three versions.
- Bot failure: retry once, assign another bot, resume from saved progress.
- Nothing is published without the author's authorization.
- The author's direction takes priority over bot preferences.

## Writing rules: 19 plus 1 pipeline control

All 19 writing rules go to every bot as instructions. Severity only decides how findings are routed.

| Severity | Rules | Effect |
|---|---|---|
| Hard (9) | R-01 Story continuity, R-03 Character development, R-07 Point of view, R-09 World-building consistency, R-11 Realistic interactions, R-15 Conflict, R-17 No unnecessary repetition, R-18 Foreshadowing, R-19 Author authority | Triggers the one repair pass |
| Standard (5) | R-02 Character consistency, R-04 Plot progression, R-06 Narration consistency, R-08 Tense consistency, R-13 Chapter structure | Recorded, no repair |
| Advisory (4) | R-05 Dialogue quality, R-10 Emotional depth, R-12 Pacing, R-14 Descriptive writing | Never blocks |
| Frozen (1) | R-16 Originality | Check does not run until the reference-vs-copy boundary is decided |
| Pipeline control (1) | R-20 Quality control | Not a writing rule |

## Hard rule tests

- R-01: a name, date, appearance or physical fact contradicts the fact store.
- R-03: no named character changes goal, belief, relationship or circumstance because of chapter events.
- R-07: interior access to a character who is not the POV holder.
- R-09: a world fact contradicts the fact store. New invention is not tested.
- R-11: a reply ignores the previous line, or a character agrees against a stated goal.
- R-15: no obstacle against a stated goal.
- R-17: repeated phrases above threshold, sentence openings or imagery. Threshold not yet set.
- R-18: no future hook established against the outline.
- R-19: a writer instruction is contradicted or silently dropped.

## Proposed build order

1. Rules service (versioned)
2. Context builder
3. Generation request
4. Bot wheel rotation
5. Batch production
6. Quality checker
7. Repair agent
8. Story memory
9. Recovery and notifications
10. Version recovery

Keep the existing bot wheel design and interface.

Live writing (PHASE3.md) has no set review after chapter 1 and every 5: the author reads along and stops it when they like.

## Before building (Phase 0, closed 23 December 2026, see `PHASE0-CLOSED.md`)

Inspect the live app and Bot Wheel branch, AI providers, database, test stories, classic stories, saved versions, existing writing code and deployment. Back up saved versions before any migration.
