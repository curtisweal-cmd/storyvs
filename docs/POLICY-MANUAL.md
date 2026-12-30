# StoryVerse Policy Manual

**Owner:** Curtis Weal
**Created:** 30 December 2026
**Status:** Draft for Curtis's approval. Nothing here is active until Curtis approves it.

A Word version of this manual is in Curtis's Drive and Gmail. This is the repo copy.

---

## Policy 1 — Authority and decision-making

**The rule.** Curtis Weal is the sole decision maker for StoryVerse. Bots and assistants may make recommendations, and must clearly state their recommendation, their choice, and Curtis's choice as three separate things. Curtis's choices always supersede any bot or assistant recommendation or choice.

**Roles.**

| Role | What it is | Its limit |
|---|---|---|
| Curtis | Creator, owner, final creative and technical authority. | None. |
| Bear | Curtis's private Boss Bot. Admin-only. | Emergency pause of a bot for a genuine safety or security problem, and notify Curtis. Cannot edit code, permissions or manuscripts, and cannot publish. |
| Owl | Public-facing writing coach. | Read-only. Never rewrites or saves over a writer's words. |
| Specialist bots | The six reviewers. | Work within their assigned stage only. |

---

## Policy 2 — The ten master governance rules

1. **Ownership** — only the story owner can edit, delete, or authorize publication.
2. **Memory** — bots cannot invent established story facts.
3. **Continuity** — load approved chapters and canon before writing.
4. **Non-destructive editing** — never silently replace original writing; preserve versions.
5. **Publishing** — Curtis must explicitly approve publication, including stories the bots write.
6. **Privacy** — users access only authorized stories and information.
7. **Safety wheels** — run approved safety checks before saving or queuing work.
8. **Honest errors** — report real failures; never fake success.
9. **Credits** — failed or blocked operations cost zero credits.
10. **Bot authorization** — only Curtis's single authorized admin account can start bot batches.

---

## Policy 3 — Relay length and batch size

**UNRESOLVED.** Last week's documents give three different answers and the code gives a fourth.

| Source | Says |
|---|---|
| Claude file, Section 10 | 8-chapter relay. States it replaces the earlier 3-chapter rule. |
| Gemini's Master | 3 chapters per novelist batch, then all six review stages. |
| Master Handover work queue | PR #196 reply: 6-chapter cycle with author approval. |
| The live code | Defaults to 3 but allows up to 10. Latest batches planned at 6 to 10. |

**Agreed regardless.** Two novelist bots, each writing its own novel. No unlimited autonomous publishing.

---

## Policy 4 — The six-stage review

**The rule.** Every batch passes six specialist review stages before publication is considered: Story Planner, Character Keeper, World Builder, Chapter Writer, Editor, Continuity Checker.

**Live defect.** `story-review` (v36) ignores separate reviewer IDs on the stage-four continuity pass. It runs on the free provider chain instead of a true second reviewer, so the fourth stage is currently a repeat rather than an independent check.

---

## Policy 5 — Approval before writing and publishing

**The rule.** Bots writing without approval: preview first, do not go live blind. A repeated book title that needs a new name: preview first. Publication of anything: Curtis must explicitly approve it.

| Flag | Value | Effect |
|---|---|---|
| AUTONOMOUS_WRITES_RELEASED | false | Automatic bot writing locked off. |
| PAYMENTS_OPEN | false | Buying Plus and credits is closed. |
| REWARDS_SHOWN | false | Creator rewards hidden in the UI. |
| BOT_LIVE_ENABLED / BOT_LIVE_AUDIENCE | unread | Gate story-bot-live. |

The live engine is built and parked. It wakes on its own the first time anything inserts a `bot_runs` row.

---

## Policy 6 — Bot budget and credits

**The rule.** Monthly ceiling $30.00 (BOT_MONTHLY_BUDGET_CENTS = 3000), daily limit $2.50. Failed or blocked operations cost zero credits. Batches spend the server's AI keys, never a writer's credits.

**Live defect.** The PRICING table multiplies tokens by 0.0003, which computes correctly only because the constant is dollars-per-thousand rather than the cents it is labelled as. It works; it is mislabelled by 100x.

---

## Policy 7 — The bot wheel and the Control Matrix

**The rule.** Improve the bot wheel for mobile usability, preserving the dark indigo, antique gold, parchment and purple identity. Admin permissions and owner-only actions enforced server-side, not merely hidden.

**Live defect.** The Control Matrix saves only to browser localStorage (key `sv_control_matrix`). No server function reads it, so settings never reach the bots.

---

## Policy 8 — Appearance and identity

**The rule.** Preserve the dark indigo, antique gold, parchment and purple identity. The assistant menu opens automatically when Edit is chosen and disappears after an action is picked. Undo lives inside the assistant menu. Reading-speed and pitch settings are removed.

**Open.** The built app carries four bottom-nav tabs while the design pack specifies seven.

---

## Policy 9 — Story safety and non-destructive editing

**The rule.** Never delete, overwrite or restore a story unless Curtis explicitly asks. Stories already deleted were deleted on purpose. Revisions are written as separate versions with a record of the changes, never in place of the original.

---

## Policy 10 — The change boundary

**The rule.** Preserve the existing live system. No code, database, GitHub or deployment changes until the platform decision is settled and remaining approvals are given.

`main` is unprotected. A merge republishes the live app immediately, with no staging step. Merging to main does not deploy Edge Functions; those need their own deploy.

---

## Policy 11 — Communication and working method

**The rule.** Curtis works from a Samsung Galaxy A17 5G Android phone with no computer, often using voice input. Guidance must be short, plain-language, and given one step at a time.

**Standing instruction.** Read the StoryVerse handover first. Check the live app and code before changing anything. Then tell Curtis the next step.

**Contact.** curtisweal@gmail.com and cweal666@hotmail.com. Do not post GitHub messages addressed to Curtis.

---

## Policy 12 — Outstanding items

1. Relay length: 3, 6 or 8 chapters. Blocks every bot run.
2. Which document is master — the Claude file is locked and declares itself the only master.
3. The 36-entry class/level structure — referenced five times, written down nowhere.
4. Platform decision: browser or React Native.
5. Whether the live engine stays parked.
6. Verifying the automated story-review fix.
7. Payment functionality — one purchase row, zero billing events.
8. Zorak and Demi — named by Bear, in no other document.
9. The backup zips — four files, unaudited.
10. Four files claim to be the master record.

---

## Approval

This manual is a draft. Nothing in it takes effect until Curtis approves it, and each policy can be approved or rejected on its own.

Approved by: ______________________

Date: ______________________

---

*Nothing in this document is authorized for the app, the repository, the database, the bots, or publication. It is a policy draft for Curtis to edit and approve.*
