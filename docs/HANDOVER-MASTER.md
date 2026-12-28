# Storyvs — Master Handover

**Owner:** Curtis Weal
**Consolidated:** 28 December 2026
**Purpose:** one document holding the design system, every screen, the build specification, the access rules, the D&D mode spec and the lore. This replaces the scattered set of handover files, READMEs and Drive documents previously spread across the project.

**Sources consolidated here:** `Storyvs-Developer-Handover.md` (27 Dec 2026), `README-DND-MODE.md`, `Storyvs-Lore-Two-Worlds.md`, and the project's locked specification records.

---

## Read this first

**Screens are concept art, not screenshots.** Each was drawn from a written description, so the chrome varies slightly between them. Build the chrome once, from Part 4, and let every screen inherit it. Do not trace it from any single image.

**What is built and what is not.** The browser build at `curtisweal-cmd.github.io/storyvs/` exists and runs. Source at `curtisweal-cmd/storyvs`. The D&D mode has no code written. The screens in this pack are specification, not shipped UI.

**Sections marked LOCKED are decisions, not suggestions.**

---

# Part 1 — What Storyvs is

A platform for reading, writing and sharing stories and art, with AI-assisted writing tools and a role-playing mode running on the same engine.

Two modes:

- **Write mode** (existing): you write, the AI continues.
- **D&D mode** (Part 8): the AI narrates a world, you play one character and make choices.

Same engine underneath — a history, a choice, a response. Different shell on top.

---

# Part 2 — The screens

Fifteen screens.

| # | Screen | Notes |
|---|---|---|
| 1 | Title / splash | Enter Storyvs, Continue writing. Ornate open tome. |
| 2 | Home | Constellation panel plus Create a character and Create a party. |
| 3 | Library | Search, four filters, My Stories, Classic Tales. |
| 4 | Writing Studio | Parchment page, Writing Coach owl. |
| 5 | Bot Writing | Admin only. Bot Keeper bear. |
| 6 | Writing School | Lesson list, progress, coach. |
| 7 | Artist's Corner | Gallery grid, upload panel. |
| 8 | Collaboration | Route-line board, four actions, bio panel. |
| 9 | The Tavern | Discord-style D&D grouping page. |
| 10 | Character Forge | Create a character. |
| 11 | The Party | Campaign roster. |
| 12 | Campaign board | Chapter strip, task columns, progress. |
| 13 | Lore Codex | Worldbuilding reference. |
| 14 | Listen | Read-aloud, voice picker, Pro tag. |
| 15 | Account | Login, Plus card, streak, trophies. |

## The bottom navigation — LOCKED

Seven tabs, this order, every screen:

**Home · Library · Create · Artist · Collaborate · Account · Bots**

Active tab is antique gold inside a purple circle. The bar is dark indigo with gold edging, pinned to the bottom edge.

`Bots` is admin-only and hidden from non-admin accounts. That is existing behaviour.

---

# Part 3 — The two assistants

## The Writing Coach — an owl

Everyone sees it. It lives in the Writing Studio and the Writing School. It explains craft, offers a tip about the passage in front of the writer, and points at the relevant lesson.

Sits on a circular gold-framed disc with a slim gold toggle, switched on. Tips appear in a parchment speech bubble. Default example heading: **"Show, don't tell"**.

## The Bot Keeper — a bear

**Admins only. Never exposed to ordinary accounts.** It lives in Bot Writing and reports on the bots: which wrote, which checked, what is held for approval, what budget remains.

Same gold-framed disc, same toggle. Example bubble heading: **"Two chapters in"**.

Both toggles are user-controlled. Switched off, the character is absent and offers nothing.

---

# Part 4 — The design system

## Palette

| Token | Hex | Use |
|---|---|---|
| `--ink` | `#0d0c14` | deepest background, page edges |
| `--night` | `#171326` | app background, tab bar |
| `--panel` | `#211e2a` | raised panel |
| `--panel-2` | `#2a2636` | second-level panel |
| `--rule` | `#514366` | inactive rule and divider |
| `--gold` | `#f1c66d` | primary accent, headings, active tab |
| `--gold-dim` | `#a8873f` | inactive gold, secondary rules |
| `--gold-glow` | `#ffdd9a` | glow, rim light, active state |
| `--cream` | `#f3ead8` | body text, headings on parchment |
| `--parchment` | `#efe0bd` | page surface |
| `--parchment-2` | `#e3d0a5` | parchment shading, page curl |
| `--teal` | `#1d4a47` | D&D wash, collaboration screens |
| `--purple` | `#6b4fa8` | active tab disc, primary button |

Warm, high-contrast, gold on midnight blue. Teal is a wash **inside parchment shadows only**.

## Type

| Role | Face | Weight | Size |
|---|---|---|---|
| Wordmark | serif | 700 | 28–30px |
| Screen heading | serif | 700 | 22–24px |
| Section label | serif | 600, uppercase, spaced | 11–12px |
| Body | serif | 400 | 15–16px |
| Control label | sans | 500 | 12–13px |

## Surface rules

- Every panel gets a **1px antique gold rule**, with a brighter glint along its top edge.
- Panels have a soft inner glow.
- Parchment panels carry a gold bevel and slightly curled edges.
- Radius: 10px cards, 999px chips and the active tab disc.
- Side pillars are `position: fixed`, full height, behind content — never a column that squeezes it.

## Background

One painted moonlit castle scene, reused everywhere with different crops and overlays — not a different painting per screen.

---

# Part 5 — Layout, screen by screen

**Title.** Full-bleed castle. Ornate tome centred. One primary button, one outlined secondary.

**Home.** Wordmark, headline, gold italic subline, two buttons. Parchment constellation panel: seven gold-framed emblems joined by dotted gold lines — `D&D Mode` at the top, six in a ring beneath. **Centre of the panel, two larger buttons: `Create a character` and `Create a party`.** No Account emblem — Account is a tab.

**Library.** Search, four chips (`All · Mine · Others · Classics`), `MY STORIES` with empty-shelf state, `CLASSIC TALES` with a horizontal cover row.

**Writing Studio.** Parchment page, chapter and word count, `Focus mode`, toolbar, `Save` and `Publish`. Coach owl floats right.

**Writing School.** Progress chip and bar, four lesson cards, coach owl with `Try it now`.

**Character Forge.** Portrait medallion with `Roll a portrait`, fields for Name / Race / Class / Background, d20 emblem with five stat pips, four chips, primary button.

**The Party.** Portrait medallion row, stat rows, `Add a member`, `Invite to the table`.

**Campaign board.** Five-medallion chapter strip, two columns of tick-box tasks, segmented progress bar, two buttons.

**Lore Codex.** Category index left, open entry right with sigil, title, body, two fact rows.

**The Tavern.** Channel column left, three party cards right, glowing d20 over a scroll, two buttons.

**Artist's Corner.** Upload panel, then a three-by-two gallery grid.

**Collaboration.** Route-line board, five medallions, four action buttons, bio panel, three cards.

**Listen.** Cover medallion, title, chapter line, progress with time, four transport controls, speed and voice chips, three voice rows with `Pro` on the first.

**Account.** Login panel, Plus card, streak card, trophies grid.

**Bot Writing.** Admin only. Bot story header, bots panel, `Have a bot write`, action list.

---

# Part 6 — Code and build notes

## Target

The live app is React Native (Expo). The repo also carries a separate browser build for GitHub Pages. **Confirm which target these screens are for before writing UI code.** The two are not interchangeable.

## What already exists — respect it

- The bottom navigation already has these seven destinations.
- Admin gating already exists through `is_admin()`. The `Bots` tab and the Bot Keeper sit behind it.
- The left drawer, reading preferences and the assistant panel are already specified in the repo. Do not build new versions.
- Publishing is owner-only. Do not add a publish control outside that gate.

## The story template gate — new

Both story templates in Part 9 are **admin-only**. They must not be reachable by ordinary users or beta testers.

The gate is the existing one. No new permission system.

```
-- existing pattern, reused
is_admin()  ->  returns whether auth.uid() is in public.admins
```

Implementation requirements:

1. The template picker renders only when `is_admin()` returns true. Hide it entirely otherwise — do not grey it out, which tells a user something exists they cannot have.
2. The template list is read from the database, not hardcoded in the client. A hardcoded list is visible to anyone who opens devtools.
3. Enforce on the server, not only in the UI. The same way `story-bot` refuses a caller who is not the single admin row, any function that seeds a template story must refuse a non-admin caller. A client-only check is not a gate.
4. The quick-cycle control is a single tap that advances to the next template in the list, wrapping at the end.

## Data shape for a story template

```
story_template
  id              uuid
  title           text          -- "To Hell With Being a Hero"
  subtitle        text          -- "100-Hour Framework"
  genre           text
  arcs            jsonb         -- array of arc objects, in order
  world_rules     jsonb         -- the "must stay consistent" list
  admin_only      boolean       -- default true
  created_at      timestamptz
```

A seeded story copies the template's genre and arcs into the story's plan, then behaves as an ordinary story. It is a starting point, not a live link.

## Suggested build order

1. Design tokens and the shared background — one stylesheet, so the chrome stops drifting.
2. The seven tab destinations, existing screens reskinned.
3. The two assistant characters, each independently toggleable.
4. Writing School, then Character Forge.
5. The Party, Campaign board, Lore Codex.
6. The story template picker and the admin gate.
7. The Tavern last — it needs a decision first.

## Two implementation notes

**Do not implement the side pillars as column layout.** Fixed and decorative, behind content.

**The Pro tag is a badge, not a price.** The locked specification says paid voices show the plan they need and never a per-render figure. Do not add a price.

---

# Part 7 — Who sees what

Three tiers. The middle one is the one that gets blurred, so it is written out separately.

## Ordinary user — free account

- Signs up with email and password.
- Starts with **5 AI credits**, one per AI action.
- Can write, save, read, collaborate and export.
- **Cannot publish.** Publishing is owner-only, and that is a locked decision, not a current limitation.
- **Cannot start a bot batch.** Batches spend the server's AI keys within the bot budget, never a writer's credits.
- **Does not see the Bots tab**, the Bot Keeper, the approvals queue, or the story template picker.
- Sees the Writing Coach. It is a learning aid, not an admin tool.
- Can buy credit packs and, on launch day, Plus.

## Beta tester

Everything an ordinary user has, plus:

- **Free Plus**, granted by an admin from Admin → People. No end date.
- **100 AI generations per calendar month**, counted by month and not drawn from credits.
- **No Stripe record** — the grant is free, not a trial, and it does not create a subscription.
- **Still cannot publish. Still cannot run bots. Still cannot see the story templates.**

That last line matters. Beta testers are testers, not admins. The template picker and the bot tools stay behind `is_admin()`, and beta Plus does not move anyone across that line.

## Admin — the owner

- Everything above, plus the **Bots** tab and the Bot Keeper.
- The approvals queue, where a held batch waits for Approve or Reject.
- **The story template picker**, with the quick-cycle control.
- The admin page: Overview, People, Activity, Stories, Sales, Recovery.
- Who may run a bot batch: **only the single owner account.** `story-bot` refuses unless the signed-in user is the one row in `admins`, and refuses outright if there is more than one row. A second admin row would break bot running — that is existing behaviour, not a new constraint.

---

# Part 8 — D&D mode

**Status: design and voice settled. No code written. Not yet wired into the app.**

A second mode inside Storyvs: the same story engine, played instead of written.

## The voice — LOCKED

The product is the *voice*, not the rules. Short lines. Choices at the bottom. No numbers on screen.

### Example opening — as it should appear in the app

The Salted Hart. Smoke, and a fire that's losing. Somewhere near it, a man is arguing with a dog and not winning.

A woman in a grey cloak sits alone with her back to the wall. She's watching the door. She's been watching it since before you came in.

You catch her eye. She doesn't look away. She tips her head — like she's been waiting for you.

Nobody else in here has noticed her.

**Who are you?**

1. Quickshadow — elf ranger. Quiet. Counts the exits before she counts the people.
2. Anvil — dwarf fighter. Loud. Everyone here already knows his name.
3. Sable — human rogue. Charming. Says she's here for the wine. She isn't.
4. Brother Edric — cleric of a small and unpopular god. Tired. Carries more than he lets on.

**What do you do?**

1. Go over. Sit down uninvited. Ask why she's been staring.
2. Stay put. Watch who else comes in.
3. Ask the tavern keeper about her.
4. Leave.

## Decisions locked

| Thing | Decision |
|---|---|
| Entrance | Three doors: quick play / build your own / rules dial |
| Quick play | Pick from ready-made characters, ~30 seconds to a scene |
| Build your own | Name, who they are, what they're good at |
| Rules dial | Same game, two settings — full rules, or pure narrative |
| Default party size | 1–4, allow up to 6 |
| Solo first | Single-player ships first, because it's testable tonight |
| AI DM scope | Runs everything: narration, monsters, NPCs, combat, consequences |
| Leveling | Written as story choices, never a rules screen |

## Known constraint in the existing schema

Supabase inspection found: `stories`, `story_chapters`, `story_sections`, `story_versions`, `novels`, `profiles`, `collaboration_forums`, `collaboration_posts`, `wallets`, `storyverse_subscriptions`.

**`story_sections` is a linear sequence.** A scene with four branches is not a linear sequence. Branching play needs its own tables — do not try to reshape `story_sections` into a tree. Keep D&D tables separate from the novel tables, as the protections list requires.

## Protections

- Separate D&D tables from novel tables.
- Do not touch the existing writing system.
- Develop on a new branch.
- No deleting existing files or data.
- Test on mobile.
- Preview before implementing.
- No merging or deploying without approval.

## Still open — D&D

- Which rules edition does v1 target?
- Is solo play identical to a one-player campaign?
- What happens to a character when a player leaves a campaign?
- Phone-at-the-table, or tablet/laptop?
- Licensing: core mechanics are open, specific monsters and spells are not.

---

# Part 9 — The story templates (admin-only)

Both are written here in full, from the two framework documents.

## Template A — To Hell With Being a Hero

**Framework:** 100 hours, ten arcs of ten. Supernatural hierarchy, hero rankings, identity swap.

**Premise.** The protagonist's identical twin, a powerful hero in another world, has vanished. He enters that world to uncover the truth and inherits his brother's enemies and powers.

**The ten arcs.**

| Arc | Hours | Title | What happens | Arc-ending hook |
|---|---|---|---|---|
| 1 | 1–10 | The Missing Brother | Introduces the hierarchy, hero rankings, rival factions, governing authority, and the consequences of impersonating a champion. | The System reveals his brother's last mission was deliberately erased from official records. |
| 2 | 11–20 | The False Hero's Trial | Unfamiliar behaviour and weaker abilities attract suspicion. A rival demands proof of his brother's powers. He trains and wins through intelligence. | After defeating a powerful rival, he learns someone close to his brother helped arrange the disappearance. |
| 3 | 21–30 | The Forbidden Mission | A clue leads into restricted territory. His brother was investigating something the rulers wanted concealed. He must break a law and ally with his brother's enemies. | Evidence connects the disappearance to a larger conspiracy inside the governing order. |
| 4 | 31–40 | The War of the Broken Territory | A city faces invasion. His brother's reputation makes him responsible for its defence. He must command warriors who distrust him. | After saving the territory, he learns the invasion was engineered to eliminate his brother. |
| 5 | 41–50 | The Betrayal Among Heroes | Victory draws him into the politics of the most powerful heroes. Respected leaders may be responsible for his brother's fate. | A powerful antagonist publicly exposes evidence that he is not the hero everyone believes. |
| 6 | 51–60 | The Hero Without a Name | Exposed or framed, he is stripped of rank and becomes an outlaw. Beyond the hierarchy, a faction shows him how unfair the power structures are. | A hidden message suggests his brother may still be alive. |
| 7 | 61–70 | The Rise of a New Champion | He gathers loyal warriors and builds a base of power, reclaiming his place through real accomplishment rather than inherited reputation. | A confrontation with the System forces a choice between the identity he borrowed and the one he has earned. |
| 8 | 71–80 | The Truth of the Twin | The full account of what happened to his brother emerges, including who benefited and why it was hidden. | He learns the disappearance was not a murder but a bargain — and his brother may have chosen it. |
| 9 | 81–90 | The War for the Hierarchy | The conspiracy moves openly. He must decide whether to destroy the hierarchy or take a place inside it. | The final confrontation is set: the person responsible for his brother's fate holds the highest rank. |
| 10 | 91–100 | To Hell With Being a Hero | The resolution. The identity swap ends — either he becomes his own hero, or he returns the name and walks away. | The world is left changed, and the protagonist is no longer anyone's replacement. |

> **Note:** Arcs 7–10 were carried forward from the framework document's arc list. Verify against the original framework document before seeding if exact wording matters.

**World rules — must stay consistent.**

- Power is ranked and public. Rankings are known, tracked and disputed.
- The System is an authority, not a tool. It erases records and withholds information.
- Impersonating a champion is a capital-level offence.
- The hierarchy is corrupt but functional. It is not a villain faction; it is the government.
- Magic and strength are inherited and measurable. The protagonist is measurably weaker than his brother was.

## Template B — 100-Hour Framework

**Framework:** 100 hours, ten arcs of ten. This is the second framework document supplied by the owner.

**Structure requirements.**

- Ten arcs, ten hours each, 100 hours total.
- Each arc ends on a hook that changes the protagonist's situation, not just their information.
- Each arc introduces at most one new major faction.
- The final arc resolves the identity the protagonist has carried since arc one.

**World rules — must stay consistent.**

- The rules set in arc one hold for all 100 hours.
- No faction is wholly good or wholly evil.
- Every power has a visible cost.

> **Note:** Template B's arc-by-arc content is held in the second framework document, which is not among the files consolidated here. Supply it and it drops straight into this table shape.

---

# Part 10 — Lore: two worlds

Two complete worlds, written for the Lore Codex screen and the Campaign boards. Either can be dropped into the app as sample content, or kept as source material for the bots.

## World One — The Salt and the Lantern Roads

**Genre fit:** dark fantasy, elegiac. Slow decline, a clock that never stops.

### The Premise

The world is called **the Reach**, and it is a drowned kingdom. Two hundred years ago the sea took the coast — not a flood, a decision. The old crown struck a bargain with something under the water and traded the lowlands for safety from a war it was losing. The water has risen an inch a year ever since, patient as a debt.

### Places

**The Gilded Keep.** The last dry cliff, and now the capital, though it was a border fort once. Gold on the outside, salt rot underneath. The Nine Houses rule from it, and none of them will say out loud which one brokered the bargain.

**The Salt Marshes.** What the lowlands became. Farmland, towns, and roads, all under a foot of brine. At low tide the rooftops show.

**The Lantern Roads.** What is left of the old highways — causeways running between the drowned towns, lit by lanterns nobody remembers lighting. They are safe if you keep moving and never step off the stones. What waits in the water beside them is never named directly; the codex calls them **the Patient**.

### People

**The Nine Houses.** The ruling families of the Keep. Each holds a different version of what was traded and to whom.

**Wandering Wolves.** Not literal wolves. Houses that lost their cliff — families who took to the roads and never stopped. To call someone a wolf is an insult and a compliment at once, and it is the fastest way to start a feud in a tavern.

**The Reader's Guild.** Keepers of the Compact. Every generation they send a reader down to the thing under the water, and the reader comes back with one more clause.

### Magic

**Ember Magic.** The only magic that works near the sea, because it is the only kind the water tolerates. A practitioner burns something they will miss — a memory, a name, a year of their life — and for as long as the ember holds, they can do the impossible. This is why every magic-user in the Reach is visibly poorer than they should be.

### History

**The Old Compact.** The bargain itself, written on something that is not paper. Nobody has read it whole. What is known is that each reading costs the reader something, and that the clauses are still accumulating.

### The Hook

**The water is starting to go down.** For the first time in two hundred years. Which means something is coming back up, and nobody agrees on what.

## World Two — The Cartographer's Debt

**Genre fit:** fantasy mystery, exploratory. Exploration is the mechanic, which suits a tabletop party.

### The Premise

The world is called **the Unsurveyed**, and most of it is not there yet. Not metaphorically — literally not there. Beyond the surveyed edge there is no ground and no sky, just a grey nothing that people can walk into and not come back from. The surveyors call it **the Blank**.

### Places

**The Signing Floor.** The Guild's hall, where new land becomes real. A surveyor signs a map, and the land behind the signature settles into being.

**The Blank.** The unmapped edge. Not dark, not empty — simply not yet. Distance does not behave there.

**Sable Reach.** A trading town that was unmade. Its page was struck from the master map during a dispute, and within a generation it stopped being solid. Nobody outside the Guild remembers it existed.

### People

**The Cartographers' Guild.** Holds the map, and therefore holds reality. Land a Guild surveyor has charted and signed is solid: it has weather, roads, farms and laws.

**Blank-touched.** People who walked into the Blank and came back. They return with something missing beyond memory — a hand, a reflection, sometimes a name. They can see things that are not surveyed yet, so they are both feared and desperately needed.

**The Ledger.** The state that wants everything mapped so it can be taxed. Not villainous — just total.

**The Blank Cult.** Wants the map destroyed so the world can go free. Also not villainous — just catastrophic.

### Magic

**Surveyor's Ink.** Not ink. It is made from places — pressed, ground and bottled. A vial drawn from a great city draws grander, more convincing terrain than one made from a hedgerow. The black market in stolen geography is the whole criminal economy of the world.

**The Debt.** To draw something new, a cartographer must give up something already mapped. You buy a mile of new coast by surrendering a mile you knew. Every discovery is paid for with a place someone loved. This is why the great surveyors are half-strangers to their own childhoods — they traded it away for the world.

### History

**The Predrawn Page.** A page of the master map that should not exist: a place drawn before it was discovered. It means either the map can predict, or someone is drawing the future and selling the land before it arrives.

### The Hook

A surveyor's apprentice finds the Predrawn Page. Now a party holds a map that is sometimes right about things nobody has seen — and two factions who both want it.

## How the two differ

The Reach is about water and decline — time running out, and a debt coming due. The Unsurveyed is about knowledge and cost — a map that is a live object, and discovery that has a price.

One is elegiac; the other is a mystery box. A reader who likes one will not find the other redundant, and the D&D side sits more naturally in the Unsurveyed, where exploration is the mechanic a tabletop party already plays.

## Codex entries, ready to paste

### The Reach (World One)

| Entry | Category | Fact row 1 | Fact row 2 |
|---|---|---|---|
| The Gilded Keep | Places | Founded: year 112 of the Salt | Ruled by: the Nine Houses |
| The Salt Marshes | Places | Founded: the drowning | Ruled by: nobody |
| The Lantern Roads | Places | Founded: before the bargain | Ruled by: the lantern-keepers |
| The Nine Houses | People | Founded: year 1 of the Salt | Ruled by: the Compact |
| Wandering Wolves | People | Founded: scattered | Ruled by: the road |
| The Reader's Guild | People | Founded: after the first reading | Ruled by: the clauses |
| The Patient | Creatures | Named: never | Counted: unknown |
| Ember Magic | Magic | Cost: memory, name, years | Taught by: the Reader's Guild |
| The Old Compact | History | Written: on no paper | Read by: one a generation |

### The Unsurveyed (World Two)

| Entry | Category | Fact row 1 | Fact row 2 |
|---|---|---|---|
| The Blank | Places | Named: by the Guild | Counted: unmappable |
| The Signing Floor | Places | Founded: year 1 of the Survey | Ruled by: the Guild |
| Sable Reach | Places | Founded: a trade, now unmade | Ruled by: nobody |
| The Cartographers' Guild | People | Founded: the first survey | Ruled by: the Master Map |
| Blank-touched | People | Named: the half-seen | Counted: unknown |
| The Ledger | People | Founded: after the third survey | Ruled by: the Exchequer |
| The Blank Cult | People | Founded: underground | Ruled by: no one |
| Surveyor's Ink | Magic | Cost: a place you knew | Sold by: the ink-houses |
| The Debt | Magic | Cost: one mile for one mile | Recorded in: the ledger-stone |
| The Predrawn Page | History | Written: before the survey | Read by: one apprentice |

---

# Part 11 — Open questions

1. **Which target** — the browser build or React Native? Confirm before writing UI code.
2. **Typefaces** — is there a licensed display serif for the wordmark, or is the system serif final?
3. **The background art** — one commissioned or painted background is needed; the concepts vary per screen.
4. **The pillars** — fixed decoration, or drop them on narrow phones?
5. **The Tavern** — does it link out to an existing Discord server, or host its own rooms? A page listing tables is straightforward; rooms where people talk need Discord or a realtime/voice service such as LiveKit. Nothing in this pack provides that.
6. **The story templates** — confirm both go behind `is_admin()` only, with no beta-tester access.
7. **Template B content** — supply the second framework document so its full arc table can be completed here.

---

*Consolidated from the design images, the two framework documents supplied by the owner, the lore written for the Lore Codex, the live app at `curtisweal-cmd.github.io/storyvs/`, and the project's own locked specification records. Nothing in this pack has been built, tested or deployed unless stated.*
