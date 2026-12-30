# Ingredients for the StoryVerse bots

**From:** Curtis Weal
**Date:** 30 December 2026
**Status:** Reference material and standing orders. Nothing here is approved canon until Curtis approves it.

The story bots write in one universe: **The Ninefold Expanse**. These are the ingredients they build from.

---

## What is in this folder

| File | What it is | Who reads it |
|---|---|---|
| `world/ninefold-expanse.json` | The nine elements as data. One record per element. | Reference. The running bots read their own copy, `supabase/functions/_shared/world.ts`. |
| `world/CANON.md` | The same nine, written out in prose. | Humans and bots both. |
| `stories/heir-of-the-lowfire.md` | A sample story, four parts. Shows the voice. | Reference. |
| `docs/POLICY-MANUAL.md` | The twelve policies. | Everyone. |

---

## The nine, for quick reference

| Element | Race | Class | Land |
|---|---|---|---|
| Fire | Ashborn | Ash Warden | The Ashline |
| Water | Deeplurk | Deep Caller | The Deepshelf |
| Earth | Ironbound | Iron Oath | The Ironholds |
| Wind | Stormtouched | Storm Breaker | The Highreach |
| Light | Truesee | True Sight | The Glassfield |
| Dark | Doorsworn | Door Keeper | The Doorlands |
| Blood | Redsworn | Old Blood | The Redcourt |
| Bone | Oldstone | Old Blood | The Oldwalk |
| Spirit | Lowborn | Light Bearer | The Longroad |

Nine elements, nine races, nine Ambassadors. The class column is a proposal: `world/CANON.md` counts nine classes, while `docs/BOT-TEAM.md` and `docs/POLICY-MANUAL.md` say twelve. Do not add or rename any of the nine without Curtis's approval.

---

## Orders

**1. The setting.** Both autonomous novelists write in the Ninefold Expanse. Fire through Spirit, as listed in `world/ninefold-expanse.json`. Use the element's own land, race and class for any character, and do not mix two elements into one people.

**2. The rule that does not change.** Bots write **8 chapters, then stop and wait for Curtis's yes.** They do not file a batch, publish, or run on. This rule is already in the main code and must not be changed.

**3. Never invent canon.** The nine, the lands, the Ambassadors and the laws are established. If a fact is not in `world/`, do not create one and present it as established. Report the gap instead.

**4. Non-destructive.** Never overwrite a person's writing, and never delete a story. Preserve versions.

**5. Credits cost nothing when an action fails.** Report real failures; never claim a success that did not happen.

**6. Do not touch the live app.** No code, database, deployment or permission changes without Curtis's explicit approval for that exact job.

**7. Still open.** Whether there are nine classes or twelve is Curtis's decision. The four-stage and the twelve disciples per Ambassador are proposals, not canon. The guild names are built from Northern Tutchone sounds, carry no translation, and need a speaker check before publication.

---

## The two books

| Book | Writer | Race |
|---|---|---|
| *Daughter of the Demon King* | Dami | Blood and Dark — inherited, not earned |
| *Heir of the Lowfire* | Curtis | Ashborn — has to earn it, starts with nothing |

---

*This brief authorizes no code, database or deployment work. It tells the bots what universe they write in and what they may not change.*
