# StoryVerse — adding Tone and Pacing to the writing tools

Two of the four failing boxes are now real fields. Two are still missing entirely.

---

## What is already there

Read from `index.html` on `main`:

| Box | Field id | Status |
|---|---|---|
| Point of view | `novelPOV` | Present — saves |
| Tense | `novelTense` | Present — saves |
| Tone | none | **Does not exist** |
| Pacing | none | **Does not exist** |

Point of view and Tense were reported as failing on the old code. They are now backed by real
ids. The other two are not broken — they were never built.

## What to add

Two selects, beside `novelPOV` and `novelTense` in the novel format box in the Write tab, which
the stylesheet keeps visible via `#novelFormatBox`.

```html
<label for="novelTone">Tone</label>
<select id="novelTone" class="field">
  <option value="Light">Light</option>
  <option value="Dark">Dark</option>
  <option value="Funny">Funny</option>
  <option value="Tense">Tense</option>
  <option value="Warm">Warm</option>
  <option value="Gritty">Gritty</option>
  <option value="Hopeful">Hopeful</option>
  <option value="Eerie">Eerie</option>
  <option value="Romantic">Romantic</option>
  <option value="Bleak">Bleak</option>
</select>

<label for="novelPacing">Pacing</label>
<select id="novelPacing" class="field">
  <option value="Slow burn">Slow burn</option>
  <option value="Steady">Steady</option>
  <option value="Fast">Fast</option>
  <option value="Drifting">Drifting</option>
  <option value="Relentless">Relentless</option>
</select>
```

## The three places each must be wired

**1. Read.** On story load, set the select from the stored plan. Follow the pattern already used
for `novelPOV` and `novelTense`.

**2. Write.** Include both in the object saved for the story, alongside the existing point of
view and tense values. Same story plan, not a separate one.

**3. Send to the AI.** They are standing orders, so they must reach the bot and the assistant
through the shared context. `_shared/story-context.ts` already carries `tone` and `pacing` — the
frontend is what needs catching up.

## The failure that made this hard to find

The old save path did:

```js
if (error) { console.warn('Library refresh failed:', error.message); return }
```

Nothing reached the writer. A failed save and a successful one looked identical. The rebuilt
file has a `.save-status` element — use it. Every silent failure in this project was found late
for this reason.

## How to verify

On the phone, not in the source: set Tone to Dark and Pacing to Slow burn, save, force-close,
reopen, check both survived and the website matches, and confirm no other story changed.

## What must not change

- The four navigation tabs and their order.
- Existing stories, their text and their versions.
- The `bot_id` filter and the other-bot check in `append_story_bot_batch`.
- Both bot locks.


---

## Implementation update — 22 December 2026

Tone and Pacing controls have now been added to the Write screen and are stored in the story's shared story_plan object. The same object also stores POV, tense, content level and manuscript format. These values are sent to the story-ai Edge Function. Source code and Edge Function deployment are confirmed; phone save/reopen and web-match verification remain outstanding.
