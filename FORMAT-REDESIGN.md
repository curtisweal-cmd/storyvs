# StoryVerse — the writing screen, rebuilt

The format you asked for, as one page. Plot first, format beneath it, both reading and writing
the same settings object so nothing is separated.

Two faults this fixes at once: the plot and format are not on the same object, and the plot is
not above the format.

---

## The order down the screen

1. **Story header** — cover, title, genre, chapter, word count.
2. **Plot and planner** — the story's spine, first, where it belongs.
3. **Writing rules** — how the AI writes it. Tone, point of view, tense, pacing, audience,
   content, dialogue, ending, creative freedom.
4. **Manuscript format** — how it looks on the page. Font, screen size, print size, page, margins,
   alignment, paragraphs, chapter heading.
5. **The page** — the prose itself, parchment, gold-framed.
6. **Assistant** — the AI actions, below the work rather than above it.

## One object, not two

Every control above writes to a single `StoryContext` for the story. The plot is a field in it; the
format is a field in it. That is what "tied together" means in practice: change the format and the
export prints it, change the plot and the AI reads it, and neither can drift away from the other.

The module at `supabase/functions/_shared/story-context.ts` already carries every field. The
frontend is what has to read and write it.

## The fields, in full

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

## The five planner fields that do not save

They exist as textareas and store nothing: **Main character**, **The problem / conflict**,
**The world and setting**, **Important characters**, **Chapter ideas**. They join the same object
as everything above, or they stay broken.

And they fail silently today:

```js
if (error) { console.warn('Library refresh failed:', error.message); return }
```

Use the `.save-status` element. A failed write must be visible.

## Two boxes still missing

Point of view (`novelPOV`) and Tense (`novelTense`) exist. **Tone and Pacing do not exist at all**
— see `TONE-PACING-ADDITION.md` for the two selects and the three wiring points each needs.

## The look

`NEW-LOOK.css` is committed but **has not been applied**. Append it to the end of the page's
`<style>` block — last, after the existing rules, or the two `:root` blocks already in the file
will beat it. Until then nothing will look different, which is why the new look seemed inert.

## Removals, from the same report

- The story-suggestions panel, Account screen.
- The banner beneath the logo, Account screen.
- The inert AI studio block in Write — believed to be the old teacher's assistant.
- Any remaining teacher's-assistant UI.

**Leave the forum alone.** It works, and collaborators use that screen.

---

*Written from a read of `index.html` and the owner's phone report. `index.html` is 179,876 bytes
and cannot be pushed through this connection, so this is a specification to apply, not the
applied change. No test was run and no deployment was made.*
