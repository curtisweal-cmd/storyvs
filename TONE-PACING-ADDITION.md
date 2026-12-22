# StoryVerse — adding Tone and Pacing to the writing tools

Two of the four failing boxes are now real fields. Two are still missing entirely. This is what
to add for the missing two, and where.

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
ids, which is the fix landing. The other two are not broken — they were never built.

## What to add

Two selects, inside the same panel as `novelPOV` and `novelTense` — the novel format box in the
Write tab, which the stylesheet already keeps visible via `#novelFormatBox`.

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

Ten tones and five pacings, which are the counts agreed in `GENRE-FORMAT-TEXTBOXES.md`.

## The three places each one must be wired

A control that exists in the UI but not in the stored object is the bug being fixed here. Each
field needs all three, or it will look like it saves and will not.

**1. Read.** When a story loads, set the select from the stored plan. Follow the pattern already
used for `novelPOV` and `novelTense` — do not invent a second convention.

**2. Write.** Include both in the object saved for the story, alongside the existing point of
view and tense values. They belong in the same story plan, not a separate one.

**3. Send to the AI.** They are standing orders, so they must reach the bot and the assistant
through the shared context. The module at `supabase/functions/_shared/story-context.ts` already
carries `tone` and `pacing` as fields — so the frontend is what needs catching up, not the
context.

## The failure that made this hard to find

The old save path did this:

```js
if (error) { console.warn('Library refresh failed:', error.message); return }
```

`console.warn` then `return` — nothing reached the writer. A failed save and a successful one
looked identical on screen. The rebuilt file has a `.save-status` element; **use it.** If a write
fails, say so where the writer can see it. Every silent failure in this project has been found
late for exactly this reason.

## How to verify

On the phone, not in the source:

1. Set Tone to Dark and Pacing to Slow burn.
2. Save, force-close, reopen.
3. Both values are still there.
4. The website shows the same values.
5. No other story changed.

A syntax check is not a browser test. A committed field is not proof of a saved value.

## What must not change

- The four navigation tabs and their order.
- Existing stories, their text and their versions.
- The `bot_id` filter and the other-bot check in `append_story_bot_batch`.
- Both bot locks. Nothing here touches them.

---

*Read from `index.html` on `main` and the owner's phone report of four failing boxes. No test was
run and no deployment was made.*
