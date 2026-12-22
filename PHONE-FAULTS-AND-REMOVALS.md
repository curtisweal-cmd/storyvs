# StoryVerse — phone report: faults, removals and links

Recorded from the owner's report after testing on the Samsung Note. Three classes of fault, four
removals, and one link that is missing.

---

## 1. The five boxes that do not save — identified

The app numbers its planner fields inside its own list, beginning at "1. The big idea". So the
app's 2, 3, 4, 6 and 7 are:

| # | Field |
|---|---|
| 2 | Main character |
| 3 | The problem / conflict |
| 4 | The world and setting |
| 6 | Important characters |
| 7 | Chapter ideas (optional) |

**Every one exists as a textarea in the planner.** They accept typing and store nothing. That is a
different fault from Tone and Pacing, which do not exist at all.

**The cause** is the save path:

```js
if (error) { console.warn('Library refresh failed:', error.message); return }
```

`console.warn` then `return`. Nothing reaches the writer, so a failed save and a successful one
look identical. The rebuilt file has a `.save-status` element — use it.

## 2. Two boxes still missing

| Box | Field id | Status |
|---|---|---|
| Point of view | `novelPOV` | Present |
| Tense | `novelTense` | Present |
| Tone | none | **Does not exist** |
| Pacing | none | **Does not exist** |

See `TONE-PACING-ADDITION.md` for the two selects and the three places each must be wired.

## 3. The format is not tied to the plot

Reported: the format is not changed, not linked to the plot, and the plot is not on top.

Three separate claims, and all three are real work in `index.html`:

- **Not linked.** The manuscript format settings and the story plan are stored and rendered
  separately. They must share one settings object per story — the same one the AI reads — or a
  setting the toolbar exposes is one the export and the bot never see.
- **Not on top.** The plot and planner panels must render above the format controls in the Write
  tab, so the writer sets the story before setting the page.
- **Not changed.** The format controls have no effect on the manuscript. That is the same fault as
  a field with no column behind it.

## 4. Read aloud is not working

Reported as broken on the phone. Not diagnosable from the source alone — the console on the
Note will name the fault. Worth checking first: whether `speechSynthesis` is available in the
browser, and whether the voice list is empty (an empty list silently produces no audio).

**Known limit, and not a bug:** a phone browser suspends playback when the tab is backgrounded,
so read aloud stopping on screen-lock is expected. Stopping while the page is open is not.

## 5. Removals

Four things to take out. Each is specific, and each is a deletion rather than a redesign.

| Remove | Where | Why |
|---|---|---|
| Story suggestions panel | Account screen | It cannot comment on a story, so it does nothing |
| The banner beneath the logo | Account screen | Useless text |
| The AI studio writing block | Write tab | Inert — believed to be the old teacher's assistant. Remove rather than restyle |
| Any remaining teacher's-assistant UI | Write tab | Same origin, same reason |

**Leave the forum alone.** It works well. Collaborators work on that screen and it should not be
touched in this pass.

## 6. The new look is not appearing — and why

`NEW-LOOK.css` is committed at `29ea92ce` but **has not been applied to `index.html`.** A
stylesheet in the repository does nothing until its rules are inside the page's `<style>` block.

To apply it: append the whole file to the **end** of the existing `<style>` block. It must go
last — `index.html` re-declares `:root` twice and restates visibility rules under "Final
override" comments, and anything landing earlier is beaten by those.

Until it is pasted in, nothing will look different. That is the whole reason it seems inert.

## 7. Login and most functions

Reported as working well. Login, the Library, close and reopen, and the web match all passed on
the phone and are recorded in `PHONE-ACCEPTANCE-2026-12-22.md`.

## 8. Pricing

Owner: "the price should be adjusted to fit the profit."

**This cannot be set from here.** A price needs the cost per AI call, the monthly provider spend
and the expected revenue per user. The bot plan records about $0.22 spent against a $30 ceiling,
which is the only cost figure available and is not enough to price on.

## 9. Not to be touched in this pass

- The forum. It works.
- Existing stories, their text and their versions.
- The `bot_id` filter and the other-bot check in `append_story_bot_batch`.
- Both bot locks.

---

*Recorded from the owner's phone report and a direct read of `index.html`. No test was run and
no deployment was made.*


---

## Implementation update — 22 December 2026

The latest frontend repair is committed to main (see the current GitHub history). The five planner text areas remain in the single story_plan object and are sent to the AI. The save path now continues to save the story even if version-history insertion fails, signed-in users can explicitly sync a phone-only draft to their account, autosave shows the actual cloud error, and publication state is preserved during autosave. These changes are source-verified but still require the owner's Samsung force-close/reopen and web-match test.

Tone, POV, tense, content level and pacing are now real controls saved with the story plan. Eleven manuscript-format controls are stored in story_plan.format, restored with the story, and shared with story-ai. The plot/planner is first; format follows it in the same setup group. Print page layout/export is not yet wired to the saved print settings.

The global theme overrides are now in index.html, and the service-worker shell version is v27. The suggestions board and inline AI Studio block are hidden/removed; the Forum is unchanged. Read Aloud has a Web Speech API fallback/queue repair, but phone playback has not yet been verified.

Pricing remains unchanged: $6.99 CAD/month for Plus; configured credit packs are $2.99/30, $7.99/100 and $19.99/300. Those links are still Stripe test-mode links, and story-ai usage is not logged to ai_spend; do not call these margins proven or live pricing.
