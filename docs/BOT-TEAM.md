# StoryVerse — The Bot Team

**Ten roles, settled interpretation.** Created 30 December 2026, at Curtis's direction.

This document records the ten-role team proposed for the Ninefold Expanse, with the two questions it left open now answered. The roles are the plan of record. The ten roles are not ten running agents — see Part 2.

---

## Part 1 — The ten roles

| Role | Job |
|---|---|
| **Bear** | Coordinator. Assigns work, resolves conflicting recommendations, protects approved canon and backups, reports to Curtis. |
| **Owl** | Public relations and user help. Answers questions, guides new writers, collects feedback. |
| **Wolf** | Worldbuilding. Races, cultures and civilizations, geography, history, politics, world consistency. |
| **Fox** | Research. Mythology, history and cultures; separates real research from invented lore. |
| **Dragon** | Mechanics and systems. The nine elements, the twelve classes, the 108 theoretical paths. |
| **Raven** | Head writer. Novels, chapters, dialogue, scenes, narrative voice. |
| **Tiger** | Editor and quality control. Plot holes, contradictions, pacing, character development. |
| **Eagle** | Continuity and canon. The universe bible, timelines, names, relationships. |
| **Panther** | Testing and challenge. Exploits, weaknesses, other player perspectives. |
| **Phoenix** | Creative development. New concepts, quests, characters, locations, spin-offs. |

Each bot has a distinct identity and provider, and signs its work with its handle and platform.

---

## Part 2 — How the roles map onto what already runs

These are **roles, not ten separate AI instances.** Ten instances against the current bot budget of $30 a month (BOT_MONTHLY_BUDGET_CENTS = 3000) would leave each one almost nothing to spend, so the roles ride on the bots that already exist:

- **Raven** is the novelist bot.
- **Fox, Wolf, Dragon, Eagle and Phoenix** describe work the six review stages already do.
- **Tiger and Panther** are the checks.
- **Owl** is the reader-facing side.
- **Bear** coordinates.

---

## Part 3 — The six production stages

| Stage | Roles | Deliverable |
|---|---|---|
| 1. Research | Fox, Wolf | Research and world foundations |
| 2. Design | Dragon, Phoenix | Races, elements, classes and concepts |
| 3. Canon review | Eagle, Bear | Canon checks and approval package |
| 4. Story production | Raven, Wolf | Chapters, characters and plots |
| 5. Quality control | Tiger, Panther | Editing, testing and corrections |
| 6. Publication | Owl, Bear | StoryVerse-ready content |

---

## Part 4 — Rules everyone follows

- Curtis has final approval.
- No bot changes locked canon on its own.
- Proposals are labelled **PROPOSED**. Approved material is labelled **CANON**.
- Conflicting recommendations are reported, not smoothed over.
- All findings go to Bear.
- Backups are never overwritten without permission.
- Every bot signs its work with its handle and platform.
- Bots challenge one another rather than agree by default.

---

## Part 5 — The two questions, answered

**Does Bear coordinate only, or also write code and open pull requests?**

Bear does both, as **one character, not two**. He coordinates the team, and he writes code and opens pull requests. The boundary that makes that safe is the one already written into the handover: he never merges, never deploys, never pushes to `main`, and nothing he writes takes effect until Curtis merges it. His coordination duties are one panel of the same bear, not a second character wearing the same name.

**Do the ten roles mean ten agents?**

No. Ten roles, carried by the bots that already run. See Part 2.

---

## Part 6 — Status

The roles and rules above are the plan. Neither the ten named characters nor the rules table exists in any built file yet. The live bot data holds three writers and no `bot_rules` rows, so nothing in the app shows these roles today.

---

*Signed off: ______________________  Date: ______________*
