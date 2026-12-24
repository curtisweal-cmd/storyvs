# StoryVerse — the left drawer, locked

Four groups on a full-height collapsible drawer at the left edge of the Writing Studio. Locked
22 December 2026.

**Status: specification only. Not applied.**

**Changed by Curtis on 24 December 2026:** the Pools group is taken out of the drawer. Pools already typed
stay saved with their story, and the writing assistant never reads them. Section 4 below is no longer shown.

**Also changed by Curtis on 24 December 2026:** fewer boxes, and most choices are options to tap, like the bots' wheel.

- **Typed:** Short description, The hook (the old Opening hook step), Characters (Main character and Important
  characters joined), Character histories, The antagonist, The plot, Plot points so far, Continuity notes.
- **Tapped, each with "Write my own":** The problem, The world and setting (World and World rules joined in),
  Stakes, Lowest point or big setback (The low point, Lowest point and Betrayal or setback joined), The ending, Pacing.
- **Optional, at the end of Plot:** The big idea, Chapter ideas.
- **Drop-downs:** Genre, Second genre, Audience, Content, Format, Book length.

Writing Rules is no longer a group. Everything else in sections 1 to 3 is no longer shown. What was set there
stays saved with the story, and the writing assistant never reads it.

---

## The drawer

Left edge, full height. Closed it leaves a sliver showing the four group names; tap the sliver and it
slides out, in the state you left it.

**It overlays the page, it does not push it.** Closing it restores the full page width. A drawer that
pushed the page would squeeze the prose to a column you could not comfortably read on a phone.

Each group collapses on its own, so Plot can be shut while Format stays open.

**The four groups: Plot · Writing Rules · Format · Pools.**

## 1. Plot — 25 typed boxes

No dropdowns anywhere in this group. Four sub-groups.

**The story spine — 8**

1. The big idea
2. Main character
3. The problem / conflict
4. The world and setting
5. The plot — beginning, middle and end
6. Important characters
7. Chapter ideas
8. Plot points so far

**The story's conditions — 8**

9. World rules — what is always true here
10. Continuity notes — names, places, injuries, who knows what
11. Character histories — who each one is, what shaped them
12. The antagonist — who opposes, and why they are understandable
13. Stakes — what is lost if the protagonist fails
14. The low point — where it goes wrong
15. The turn — what changes everything
16. The ending — how it resolves

**The texture — 5**

17. Setting details — places that recur
18. Objects that matter
19. Secrets and reveals
20. Threads to pay off later
21. Voice notes — how this book should sound

**The structure — 4**

22. Timeline
23. Point of view characters
24. Themes
25. Constraints — what this book must never do

## 2. Writing Rules — 8 choosers

Two per row. **Tone lives here and nowhere else.**

| Field | Opens to |
|---|---|
| Tone | Light · Dark · Funny · Tense · Warm · Gritty · Hopeful · Eerie · Romantic · Bleak · Melancholy · Uplifting · Wry · Cold · Raw |
| Point of view | First person · Second person · Third limited · Third omniscient |
| Tense | Past · Present |
| Pacing | Slow burn · Steady · Fast · Drifting · Relentless |
| Audience | Children · Middle grade · Young adult · Adult · General |
| Content | Clean · Mild · Mature |
| Dialogue | None · Little · Balanced · Lots · All |
| Ending | Cliffhanger · Happy · Sad · Open |

Defaults: Dark · Third omniscient · Past · Steady · Adult · Mild · Balanced · Open.

## 3. Format — 2 choosers, then typed

**Format ▾** — Chapter novel · Novella · Short story · Flash fiction · Audio series · Web serial ·
Diary entries · Text messages · Letters · Screenplay

**Genre ▾** (pick one or two) — Romance · Mystery · Thriller · Horror · Dark fantasy · Epic fantasy ·
Science fiction · Crime · Comedy · Family drama · Historical · Adventure

Then typed, no dropdowns:

**Main character · Setting · World · Key points**

And the **fourteen structure steps**, each a box holding its prompt:

1. **Opening hook:** something that grabs the reader.
2. **Setup:** who the hero is, where they are and what they want.
3. **Inciting incident:** the event that upsets their normal life.
4. **First choice:** the hero commits to acting.
5. **First obstacle:** their first attempt runs into trouble.
6. **Allies and clues:** they gain help and learn more.
7. **Raised stakes:** failing now would cost much more.
8. **Midpoint twist:** a discovery changes what the story is about.
9. **Betrayal or setback:** their plan falls apart.
10. **Lowest point:** all seems lost.
11. **Discovery:** they find the truth or strength they were missing.
12. **Final decision:** they make the hardest choice.
13. **Climax:** they face the biggest threat.
14. **Ending:** we see the result and how the hero has changed.

Not every story needs all fourteen. Empty boxes stay empty.

## 4. Pools

Genre, plot and format. Drawn at the **start of a novel**, locked for that book, rotating **only at book
boundaries**. The user changes their own bot.

## 5. The decision that removes the overlap

**Tone lives in Writing Rules only.** It governs how the AI writes, which is what that group is for.
Format does not repeat it.

**Genre lives in Format only.** It is the bot's draw from the pool at the start of a book, and it lands
in Format's Genre field. The story's own genre is the same value, not a second one: Format is where it
is set, the Library shows it on the card, and the bot reads it. One field, three readers.

## 6. The rule that connects the four groups

One story record. Four views of it.

- **Pools feed Format's Genre and seed Plot.** Drawn once, locked for the book.
- **Writing Rules govern the bot inside Plot.** The bot writes within the plot as set, obeying Tone,
  Point of view, Tense, Pacing, Audience, Content, Dialogue and Ending.
- **Format governs the manuscript and the export.** One object per story, so a bot-written chapter and
  a person-written chapter render identically.

The binding rule: **anything the AI honours, the Writing Studio shows; anything the Writing Studio
shows, the export applies.** A setting present in one place and absent from the others is a bug.

---

*Locked 22 December 2026. Nothing here is applied. Both bot locks closed.*
