# StoryVerse — writing tools status

<badge>Owner-confirmed working</badge>

**Status confirmed 22 December 2026:** The owner explicitly confirmed that the writing tools are now working and approved recording that status on `main`.

This supersedes the earlier failure-state description in the implementation notes below. The earlier diagnosis remains as historical context for the repair.

**Evidence boundary:** This is the owner's confirmation. It is not a claim that the assistant independently reran the phone tests, inspected a deployment, or verified every field's database persistence. Do not reopen the bot locks on the strength of this status entry.

---

# StoryVerse — writing tools fix specification

What to build so the writing tools work, and why they currently do not.

The owner tested on a Samsung Note (22 December) and reported that some text boxes work and
some do not save. Four were named: **2, 3, 4 and 7**. This document identifies what they are,
why they fail, and what to build.

---

## 1. What the four failing boxes are

There are two numbering systems in play, so both readings are given.

**If the owner means the specification's numbering** (see `GENRE-FORMAT-TEXTBOXES.md`):

| # | Box | Status in the app |
|---|---|---|
| 2 | Tone | Does not exist |
| 3 | Point of view | Exists as a label, saves nowhere |
| 4 | Tense | Exists as a label, saves nowhere |
| 7 | Pacing | Does not exist |

**If the owner means the numbered planner fields in the app:**

| # | Field |
|---|---|
| 2 | Main character |
| 3 | The problem / conflict |
| 4 | The world and setting |
| 7 | Chapter ideas (optional) |

The two readings need different work. **Confirm which before starting.**

## 2. Why they do not save

The real `index.html` was inspected. Its labels appear in this order:

Display name · About you · Creator name · Email · Password · Story title · Genre · Short description ·
1. The big idea · 2. Main character · 3. The problem / conflict · 4. The world and setting ·
5. The plot · 6. Important characters · 7. Chapter ideas · 8. Plot points so far ·
Point of view · Tense · Intended audience · Book length · Chapter heading · Write your chapter

Two facts follow:

- **There is no Tone field and no Pacing field anywhere in the app.** They are not broken; they do
  not exist. Nothing can save them.
- **Point of view, Tense, Intended audience and Book length exist as labels**, but nothing in the
  file writes them to a stored column. A box that accepts typing and stores nothing looks exactly
  like a broken box to a writer.

And the failure is silent by design. The save path does:

```js
if (error) { console.warn('Library refresh failed:', error.message); return }
```

`console.warn` then `return` — no message reaches the writer. A failed save and a successful one
with no visible change look identical on screen. **Surfacing the error is part of the fix**, not a
nicety: every silent failure in this project has been found late because nothing said anything.

## 3. What to build

**One settings object per story, written from the toolbar and read by the AI.**

Extend the shared `StoryContext` module (already committed at
`supabase/functions/_shared/story-context.ts`) with the standing-orders and format fields, and
back every control with a real column. A control that exists in the UI but not in the stored
object is the bug being fixed here.

The fields, with the counts agreed in `GENRE-FORMAT-TEXTBOXES.md`:

| Box | Options |
|---|---|
| Genre | 20 |
| Tone | 10 |
| Point of view | 4 |
| Tense | 2 |
| Audience | 5 |
| Content level | 3 |
| Pacing | 5 |
| Chapter length | 5 |
| Dialogue level | 5 |
| Creative freedom | 3 |
| Ending | 4 |

**Format toolbar — 11 controls:** layout · font · size on screen (14–22px) · size in print
(10–14pt) · page size (A5, A4, Letter, digest, mass market) · margins (12–30mm) · alignment on
screen · alignment in print · paragraphs on screen · paragraphs in print · chapter heading
(5 styles).

Defaults: serif · 18px · 11pt · A5 · 20mm · left on screen · justified in print · blank line on
screen · first-line indent in print · number and title centred.

**The rule that makes it work:** anything the AI honours, the toolbar exposes; anything the toolbar
exposes, the export applies. A setting in one place and not the others is the same bug in a new
shape.

## 4. Who writes what

- **A person sets, the bot never changes:** point of view (default third omniscient), tense,
  audience, content level, creative freedom.
- **Either may set:** genre, tone, pacing, chapter length, dialogue level, ending.
- **Text, not choices:** title, description, characters, setting, plot points (villains live here),
  world rules, continuity notes, character histories, chapter title, chapter goal, chapter beats,
  chapter body.
- **The bot may add to these but never rewrites what a person wrote.**

## 5. Order of work

1. Confirm which four boxes the owner means (section 1).
2. Add the columns behind the standing-orders and format fields.
3. Build the toolbar in `index.html`, reading and writing the shared `StoryContext`.
4. Replace every `console.warn` then `return` on the save path with a visible error.
5. Test on the phone: set Tone, Point of view, Tense and Pacing, save, force-close, reopen, and
   confirm the values are still there and appear on the web version.
6. Confirm no other story changed.

## 6. What must not change

- The four tabs and their order.
- Existing stories, their text and their versions.
- The `bot_id` filter and the other-bot check in `append_story_bot_batch`.
- Both bot locks. Nothing here touches them.

---

*Written from a direct read of the live `index.html` (166,814 characters) and the owner's phone
report. No test was run by the assistant and no deployment was made.*
