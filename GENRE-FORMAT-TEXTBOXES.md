# StoryVerse — genre, format and text boxes

Final specification. Commit this; apply it from here.

---

## Part 1 — Genre

### The twenty

Fantasy · Dark fantasy · Epic fantasy · Urban fantasy · Romance · Contemporary romance ·
Historical romance · Thriller · Psychological thriller · Crime · Mystery · Cozy mystery ·
Horror · Gothic horror · Sci-fi · Space opera · Dystopian · Comedy · Drama · Western

### The rule

Genre is chosen once, at the start of a novel, from the Writing Studio's list. It is stored on
the novel record — not derived from the bot's name, which is how it works today. Once the
first chapter exists it is frozen for that book.

- A series keeps its genre across books.
- A bot continuing a story a person started keeps that story's genre.
- A story that already has a genre keeps it.

Genre may change only at a book boundary. The `bot_id` filter and the other-bot check inside
`append_story_bot_batch` both stay.

---

## Part 2 — Format

Eleven controls: layout, font, screen size (14–22px), print size (10–14pt), page size (A5, A4,
Letter, digest, mass market), margins (12–30mm), screen alignment, print alignment, screen
paragraphs, print paragraphs, chapter heading (5 styles).

Defaults: serif · 18px screen · 11pt print · A5 · 20mm · left on screen · justified in print ·
blank line on screen · first-line indent in print · number and title centred.

One format object per story. Anything the AI honours, the toolbar exposes; anything the toolbar
exposes, the export applies.

---

## Part 3 — Text boxes

Twenty-two boxes plus comments.

Choosers: genre (20) · tone (10) · point of view (4) · tense (2) · audience (5) · content level (3)
· pacing (5) · chapter length (5) · dialogue level (5) · creative freedom (3) · ending (4).

You set: point of view (default third omniscient), tense, audience, content level, creative
freedom. Both set: genre, tone, pacing, chapter length, dialogue, ending.

Text boxes: title · description · characters · setting · plot points (villains live here) · world
rules · continuity notes · character histories · chapter title · chapter goal · chapter beats ·
chapter body.

The bot may add to these but never rewrites what a person wrote.

Twenty-third: comments. Two levels deep, editable 15 minutes, people only.

---

## Part 4 — The link

One story record holds genre and format. The planner writes from it, the reviewer judges against
it, the Studio displays it, the toolbar edits it, the export prints it. Nobody keeps a private
copy.

Bots write through the same functions a person's save uses — `save_story_with_versions` and
`append_story_with_versions`, the same snapshots, the same publish gate, the same `StoryContext`.

---

## Part 5 — Documents to update

- `STORYVERSE-ORDERS.md` §2 — each bot chooses the genre from the Studio's list, locked per book.
- §4 — "Their assigned genre" becomes "the genre chosen for the novel they are writing."
- §8 — stage four claims a second bot reviews the batch; `story-review` never reads the
  `reviewer_bot` value. Change the code or change §8. Do not leave both disagreeing.
- §7 and §9 stay as they are.

---

## Part 6 — Deployment order

1. Commit this document.
2. Update `STORYVERSE-ORDERS.md` §§2, 4 and 8.
3. Build the format toolbar in `index.html`, backed by the shared `StoryContext`.
4. Give the bots the Studio's genre list; store genre on the novel; lock it per book.
5. Route all bot manuscript writes through the save RPCs.
6. Verify on a phone. The Library is still unverified — twelve stories exist with text, so an
   empty shelf means the read is blocked, most likely by RLS on `stories`.

Both bot locks stay closed until phone acceptance passes.
