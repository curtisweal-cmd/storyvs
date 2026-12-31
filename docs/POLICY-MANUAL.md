7# StoryVerse Policy Manual

**Owner:** Curtis Weal
**Created:** 30 December 2026
**Status:** Draft for Curtis's approval. Nothing here is active until Curtis approves it.

A Word version of this manual is in Curtis's Drive and Gmail. This is the repo copy.

---

## Policy 1 — Authority and decision-making

**The rule.** Curtis Weal is the sole decision maker for StoryVerse. Bots and assistants may make recommendations, and must clearly state their clearly show what they are doing  recommendation, their choice, and Curtis's choice as three separate things. Curtis's choices always supersede any bot or assistant recommendation or choice.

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

**The rule.** Monthly ceiling $30.00 (BOT_MONTHLY_BUDGET_CENTS = 3000), daily limit 80 cents, so the money lasts all month (lowered from $2.50 on 30 December 2026). Failed or blocked operations cost zero credits. Batches spend the server's AI keys, never a writer's credits.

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

**Contact.** Reach Curtis by private chat or email. His personal addresses stay out of this public file. Do not post GitHub messages addressed to Curtis.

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

Curtis weal
Alright bro. Let's build the StoryVerse AI Bot Team — 10 Members.

The goal is to create a proper creative production team that can build, research, write, edit, test and maintain The Ninefold Expanse without everyone doing the same job.

### StoryVerse — The Bot Team

Proposed team structure · 10 bots · 10 specialized roles

### 1\. The ten bots

![The Mystic Bear's Quest | Story.com](https://images.openai.com/static-rsc-4/Jat22_2P0zyAV4Ki9LmFSy_MkAlsqPd359JGWOwR_7wCK8IUmSkjX6bp7GRx0uwhmPx837Z80A_cEhp5s8kgNo9tctH5mYAmEWU_r_5rvXNwfS3RDivjr5j8KfuCbWJ1gSS88sJagBs9l_vzJ-IyClBfl-ZVaWZq4fb5nZkgBr9pNtZb19Z-lap4EffPWLEn?purpose=fullsize)

1\. BEAR — Chief Coordinator

Team leader

* Coordinates all ten bots.

* Reports directly to Curtis.

* Assigns work and resolves conflicting recommendations.

* Protects approved canon and backups.

![The Loving Owl | Story.com](https://images.openai.com/static-rsc-4/lE3kPgWSFMaWTNdx0Ks_tIk2sfchR_OsZEgHZwQCw-_kdL2S49H33H5sHP3_UB-KTIP-4C1ftYmQKwviR1UGDdVWN2yzZf0PoGYHkhU57lsR4kNLotPJWtRD1ZL3ZEYjmwxKUUfk4Qu1kw75qljCpppzPHsJgMxyJUJawnfMc3eG0zuF0wV6_W0zNIYShnR1?purpose=fullsize)

2\. OWL — Public Relations & User Assistant

* Helps StoryVerse users.

* Answers questions.

* Guides new writers.

* Collects user feedback.

![Runed Wolf of the Old Kingdom Portrait](https://images.openai.com/static-rsc-4/gZpAtpSzJ_2HKG6N-DHnFvQv3HpGHFAN1BcmKk8bkbUw2SVW2K8uw7lf88TWRI61Ycwtn7URopBH0MMLIwrA1Te8aSlLKVqymLVmzk3NZVdZman_HGF6XDH0YvVzs10YBdrf3WGI0zyfdTSsJHykCVG2k0WM9c0HvizkcwalZDETI7imeGngXHjeBeSlLxb1?purpose=fullsize)

3\. WOLF — Worldbuilding Director

* Develops races, cultures and civilizations.

* Builds geography, history and politics.

* Maintains world consistency.

![Fox Scholar in Vintage Robe Writing with Quill](https://images.openai.com/static-rsc-4/ZHRreHP4Tk4VQ6GnEdZM4FtZ25PU0i_UVBx00qaEERwtYjsxDuI9JBEsXkYoDKWDqZAzPnsLrEupVvHOqglgqGAffflIRwEc8Sz_evSxcG-HJMg5T34UytQLH5WH3RA0eEpVfHRcqfPpNIux_qXNWegrgNCl9N7O8aqcbGqjAYgcdPHFMtn5308xsieunRN1?purpose=fullsize)

4\. FOX — Research & Discovery

* Researches mythology, history and cultures.

* Finds inspiration and reference material.

* Separates real research from invented lore.

![Divine Races | World Anvil - Isekai Codex](https://images.openai.com/static-rsc-4/4RYLfb1s7ADlvHp9qfH9dq9npW50TozjjZ-_a_Hhp3DwtiVOsZIffh0n0jA5s9_Qf_HKpQA9RjdRBcB2Bk_LBxBwzIcM_LvP4YVL7EvYTvcAgiU5X1VuA8vzQecSNNDux3IOn-5T-Q3EINbNfS-_EYGGf-fjVGB6oZryspFdmzIe69xx6Ynbs5ILuT2nh-Ti?purpose=fullsize)

5\. DRAGON — Mechanics & Systems Architect

* Develops the nine elements.

* Designs the twelve classes.

* Tests abilities, progression and limitations.

* Checks the 108 theoretical paths.

![AI Generated Raven Photos and Artwork | Deep Dream Generator](https://images.openai.com/static-rsc-4/JgRo0Mu-DG73767ncEemksXm2K0coy-TQYP6Q2aPosstn9cKHQdlo6rKQbuVdStIhPe6Gvx2ekYgVXadjxy9M7zQhegl9or-H5d0rlfO5gXB_ZXWeMMenwr-6w1OQ7eOEvb2DfSgMFs7FjhjID3g6mHsk1F6cSSCzZe3q3YZYbRPW8Na7Ho7macRkiduWxEr?purpose=fullsize)

6\. RAVEN — Head Writer

* Writes novels and chapters.

* Develops dialogue and scenes.

* Maintains narrative voice.

* Coordinates story development.

![White Tiger Goddess](https://images.openai.com/static-rsc-4/q8jtHsIzwLbVGW79q9_b11gPrJjYg_CkVxVDIvDYq-Pq1zk8vGCg5Kj7rg0KtsPoZf00wtCWtrqisizxj9PPMXA7Gtz3sLWQwBkbBngkcCyTA97akhifwGWK9_aIpbWqDTtKgCXJO19KyX1vjV1DLCfXzZ-QC4tlw4UBQrS_mFMj4tw9PsFFBdKdmaZKhL7Q?purpose=fullsize)

7\. TIGER — Editor & Quality Control

* Edits manuscripts.

* Finds plot holes and contradictions.

* Checks pacing and character development.

* Reviews completed chapters.

![Eagle: symbolism and spiritual role in indigenous traditions](https://images.openai.com/static-rsc-4/QiDnPfCEDsWngZiUVoUQ-Rm0uuC6USZCXv_aO6f5XhUjViQyMTRJVhugUKgR7orTSeEPIGy48zbAyj_4jDLzYrVd4dU2434PN9ssPwwYBqizTq6LwR14FNwY60vxDQ94Ldl4RWIwIYEiwJX_Dobadi99ZjLi4o1L2HKdmgpCfVSlcmjWcVLeb7W-Qkh7DWlE?purpose=fullsize)

8\. EAGLE — Continuity & Canon Keeper

* Maintains the official universe bible.

* Tracks approved and proposed information.

* Checks timelines, names and relationships.

* Protects established canon.

!['Black Panther in Jungle Moonlight' Poster, picture, metal print, paint by NatureArena | Displate](https://images.openai.com/static-rsc-4/SODpazOnXCfv51p8fwVwIkx80Os_jqs40cuwl8M2bNd98VA2OFSxmUhHjlJaecDTCyWceouvcjLWJpWl92sJXgZUSzcKZPQHbBO0p4jHhMiLJPxmDMqrDNHIOpG8mMxzeP8it6k0gcK_an9f1HdCA6IxWutI-V-1_muAl8JbkNO841dXW8ZHozB71hjS_djk?purpose=fullsize)

9\. PANTHER — Testing & Challenge Team

* Challenges ideas.

* Tests game and story mechanics.

* Finds exploits and weaknesses.

* Simulates different player perspectives.

![แจกวอลเปเปอร์นกฟีนิกซ์ ฟรี! รูปนกฟีนิกซ์สวยๆ เท่ๆ โทนแดงทอง เสริมดวงเรียกทรัพย์](https://images.openai.com/static-rsc-4/JDO1C6YhsoYELNtgOlXUhnms1CSbGHeDqNrCHk2geNey-AlJnbrumq_cQ8dz7T89DZNOh6_Ot7HmnVIQ3RxdKHIYKUyNWgR8I0zov6O77-euBtvFJUScMkClW7r0PX9VECGhDEDFdxHi6oYI82cuCAeXgfn6EqsMwy9X3_dgXEVTTxAMz7gBrUgWtkspCnul?purpose=fullsize)

10\. PHOENIX — Creative Development

* Generates new concepts.

* Develops quests, characters and locations.

* Finds opportunities to expand the universe.

* Proposes future books and spin-offs.

### 2\. How the team works

### Team command structure

CURTIS WEAL

Creator · Owner · Final authority

BEAR — Chief Coordinator

OWL

Users

WOLF

World

FOX

Research

DRAGON

Systems

RAVEN

Writing

TIGER

Editing

EAGLE

Canon

PANTHER

Testing

PHOENIX

Ideas

### 3\. Production plan

The team will work through six stages.

| Stage               | Responsible bots | Deliverable                           |
| ------------------- | ---------------- | ------------------------------------- |
| 1. Research         | Fox, Wolf        | Research and world foundations        |
| 2. Design           | Dragon, Phoenix  | Races, elements, classes and concepts |
| 3. Canon review     | Eagle, Bear      | Canon checks and approval package     |
| 4. Story production | Raven, Wolf      | Chapters, characters and plots        |
| 5. Quality control  | Tiger, Panther   | Editing, testing and corrections      |
| 6. Publication      | Owl, Bear        | StoryVerse-ready content              |

### 4\. Rules everyone must follow

* Curtis has final approval.

* No bot changes locked canon independently.

* Proposals must be labelled PROPOSED.

* Approved material must be labelled CANON.

* Conflicting recommendations must be reported.

* All bots must communicate their findings to Bear.

* Backups must never be overwritten without permission.

* Each bot must have a distinct AI identity and provider.

* Every bot signs its work with its handle and platform.

* Bots must challenge one another rather than blindly agree.

### 5\. First assignment: The Ninefold Expanse

Our first major team project is the existing Ninefold Expanse story.

![The Nine Realms map — Charity F. Nelson](https://images.openai.com/static-rsc-4/xhkOMbEfqhN8wbnWyPsP_itRe3i_ulJlUoZgNLSNo6wp0l2ULVtuJ4kVxnILz07zDmPoYyD8g1DgghiY9-c-1QOgQ4DJ6O3jkNZjIBjFxEqKoCms17CS6mxx8wI0vVEkmzBDy92PkPixqiwfvDPLkO3xRYoHJQrIgpRZ14xwEkNybMSw5yAuDlW-MUcpNSlg?purpose=fullsize)

![Spiders (Greedfall, Steelrising) n'a pas trouvé de repreneur et devrait fermer ses portes - IG News](https://images.openai.com/static-rsc-4/kSsGZQVqlXR4L8422qz5MeKl86mpnKxZUiNpRz7blwVhA3rcR-7GtFLgR517WWZ9dUjT_norlVOre5EcUgNDS97Xx51KYWp2_rZvkKu5lVOJ2i3lm6UZLRQux-kw_MoLMFGxKoSsmCvEGVbhuVC3fExA_gVWQHe5yCW7dig_mNMNyX9gBvRuyrFiDynqVGEH?purpose=fullsize)

![Community-Submitted RAID: Shadow Legends Teams | RaidOptimizer](https://images.openai.com/static-rsc-4/mGVNgZo2PfcSYJGp4QEeareMZMNSkTpaoG4MrMwiNdkUyE9HOK2FjyjmiIT5Dg2qvvbi3MKVS1_sZ2alLaOPReKbfzviJJYxWId5l7qlXKNh5n8DbxQkkz_7J3PD2a_lX1VivZ2gd51s_0vNa3UN2S0AzjHczz4c6qIIL46eznOJDhYRVVEwZdHXhT-qOFSe?purpose=fullsize)

![Region - Eiri | The Wardens](https://images.openai.com/static-rsc-4/PWfSgLhcjCSsX5y4-gOucjxJEZr18fLak5bvved5v5cfdLypgeimlycS01SFRQq44c6gq2QwiPqJeuunq8kqNqC4YPje2fFqe0c4KwJOiPZ6dAnBV15GQSoFEhd_ortqmgquQVkBc8iTq9XVN4FdVVC2g80voOE_j86QAOqiZymHgRsYUOV08FZz2fpyPGmC?purpose=fullsize)

* Wolf: Review the nine approved races.

* Fox: Research cultural and historical inspiration.

* Dragon: Develop the 9 Elements × 12 Classes framework.

* Raven: Develop Curtis Weal's main-character storyline.

* Tiger: Review chapters and writing quality.

* Eagle: Maintain the universe bible.

* Panther: Test the 108 theoretical paths and identify weaknesses.

* Phoenix: Propose new characters, conflicts and story arcs.

* Owl: Prepare reader-facing material.

* Bear: Coordinate everything and report to Curtis.

### 6\. Implementation roadmap

* Phase 1 — Establish the team

    Confirm names, responsibilities, identities and individual instructions.

* Phase 2 — Create bot instruction sheets

    Give every bot its own job description, permissions and reporting format.

* Phase 3 — Connect the team to StoryVerseo

    Establish a shared project workspace and controlled access to approved documents master Bible should have it owner will upload 

* Phase 4 — Run a team 

The next step should be creating ten individual instruction documents so you can give each AI its own job without confusion.