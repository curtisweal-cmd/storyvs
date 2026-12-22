# StoryVerse — the writing screen, rebuilt

Layout, format and appearance as one page. Plot first, format beneath it, both reading and
writing the same settings object so nothing is separated. The look is part of the spec, not a
separate file to remember.

---

## Part 1 — The layout, top to bottom

**1. Story header.** Cover, title, genre, chapter number, word count. One row, sticky.

**2. Plot and planner — first, above everything.**

| Order | Field |
|---|---|
| 1 | The big idea |
| 2 | Main character |
| 3 | The problem / conflict |
| 4 | The world and setting |
| 5 | The plot — beginning, middle and end |
| 6 | Important characters |
| 7 | Chapter ideas (optional) |
| 8 | Plot points so far |

The plot is what the writer decides first, so it sits at the top of the Write tab, above the
format controls, and stays there.

**3. Writing rules** — how the AI writes it: tone, point of view, tense, pacing, audience,
content level, dialogue level, creative freedom, ending, genre.

**4. Manuscript format** — how it looks on the page: font, screen size, print size, page size,
margins, alignment on screen, alignment in print, paragraphs on screen, paragraphs in print,
chapter heading.

**5. The page** — the prose. Warm parchment inside a gold frame, serif, 18px, line height 1.7.

**6. Assistant** — the AI actions. Below the work, not above it.

**7. Bottom bar** — four tabs, fixed, always visible.

**Why this order:** a writer decides what happens before deciding how it looks. Today the format
controls sit above the plot, so the page is set before the story is. Swapping them puts the spine
first.

## Part 2 — One object, not two

Every control on the screen writes to a single `StoryContext` for the story. The plot is a field in
it; the format is a field in it. That is what "tied together" means: change the format and the
export prints it, change the plot and the AI reads it, and neither can drift from the other.

`_shared/story-context.ts` already carries every field. The frontend is what has to read and write
it.

## Part 3 — The fields, in full

| Manuscript format | Options |
|---|---|
| Layout | Phone reading · Printed book |
| Font | Serif · Sans |
| Size on screen | 14 · 16 · 18 · 20 · 22 px |
| Size in print | 10 · 11 · 12 · 13 · 14 pt |
| Page size | A5 · A4 · Letter · Digest · Mass market |
| Margins | 12 · 15 · 20 · 25 · 30 mm |
| Alignment on screen | Left · Justified |
| Alignment in print | Left · Justified |
| Paragraphs on screen | Blank line · First-line indent |
| Paragraphs in print | Blank line · First-line indent |
| Chapter heading | Number and title, centred · Title only, centred · Number only, centred · Number and title, left · Title only, left |

Defaults: serif · 18 px · 11 pt · A5 · 20 mm · left on screen · justified in print · blank line on
screen · first-line indent in print · number and title centred.

| Writing rules | Options |
|---|---|
| Genre | 20, locked to the novel |
| Tone | 10 |
| Point of view | 4 — default third omniscient |
| Tense | 2 |
| Audience | 5 |
| Content level | 3 |
| Pacing | 5 |
| Dialogue level | 5 |
| Creative freedom | 3 |
| Ending | 4 |

## Part 4 — Appearance, and why it is not showing

`NEW-LOOK.css` is committed but **has never been applied.** A stylesheet in the repository does
nothing until its rules are inside the page. Append the whole file to the **end** of the existing
`<style>` block in `index.html` — last, after every current rule.

It must go last because `index.html` re-declares `:root` twice and restates visibility rules under
"Final override" comments. Anything landing earlier is beaten by those, which is the whole reason
the new look seemed inert.

What it changes: midnight blue replaces near-black, antique gold replaces amber, engraved gold
rules around every panel instead of flat fills, serif headings, warm cream body text. The
parchment writing page keeps its warmth and gains a gold frame. The bottom bar becomes four
gold-ruled plates with the active tab glowing.

## Part 5 — The five planner fields that do not save

They exist as textareas and store nothing: **Main character**, **The problem / conflict**,
**The world and setting**, **Important characters**, **Chapter ideas**. They join the same object
as everything above, or they stay broken.

They fail silently today:

```js
if (error) { console.warn('Library refresh failed:', error.message); return }
```

Use the `.save-status` element. A failed write must be visible.

## Part 6 — Two boxes still missing

Point of view (`novelPOV`) and Tense (`novelTense`) exist. **Tone and Pacing do not exist at all**
— see `TONE-PACING-ADDITION.md`.

## Part 7 — Removals

- The story-suggestions panel, Account screen.
- The banner beneath the logo, Account screen.
- The inert AI studio block in Write — believed to be the old teacher's assistant.
- Any remaining teacher's-assistant UI.

**Leave the forum alone.** It works, and collaborators use that screen.

## Part 8 — What must not change

- Existing stories, their text and their versions.
- The `bot_id` filter and the other-bot check in `append_story_bot_batch`.
- Both bot locks.
- The forum.

---

*Written from a read of `index.html` and the owner's phone report. `index.html` is 179,876 bytes
and cannot be pushed through this connection, so this is a specification to apply, not the applied
change. No test was run and no deployment was made.*


---

## Implementation status — 22 December 2026

The frontend now places the plot/planner before the writing rules and manuscript format. The plot fields, chooser settings and nested format object are saved together in story_plan; story-ai receives the nested format JSON with the rest of the plan. Screen font, size, alignment and indent behavior are applied in the editor. Print page size, margins, print alignment/paragraphs, chapter-heading export styling and the export renderer are still outstanding. The additional Dialogue Level, Creative Freedom and Ending controls are also not yet implemented. Do not mark the full format redesign complete until those are wired and verified on phone and export.
