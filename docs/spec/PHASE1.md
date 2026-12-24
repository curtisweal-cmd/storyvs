# Phase 1: Writing Studio and story context

Started 23 December 2026 after Curtis said to proceed. The master handover itself has not been seen, so this scope comes from its name for the phase, `HANDOFF.md` and the decisions of 24 December. Correct it when the full document arrives.

**Rule for this phase:** work stays in a branch and the preview or test copy. Nothing goes live until Curtis says so.

## Story context: what the AI knows about a book

| Part | State |
|---|---|
| Assistant and bots read the same story boxes under the same names | Live on the server since 23 December (version 32) |
| The author's request is followed, and comes before every default | Live on the server since 23 December (version 32) |
| A long book sends its opening and its latest pages, and says what is missing | Live on the server since 23 December (version 32) |
| A passage too long to edit is refused before a credit is spent | Live on the server since 23 December (version 32) |
| New bot books are Young Adult unless chosen (D-09) | Live on the server since 23 December (version 32) |
| Real answers from the real AI | Three requests by Curtis succeeded on 23 December. A typed request is not tested yet: the box was hidden below the edge of the assistant menu |

## Writing Studio: already in the preview, built before Phase 0 closed

Writing page look, plot and rules drawer, story boxes, assistant menu, edit in parts, undo, chapter numbers, fonts, printed book page, read aloud. Tested with a stand-in AI, not on a real phone.

## Recovery bin (D-06)

A deleted story, its saved versions, chapters and settings stay for 30 days. The database makes the copy itself whenever a story is deleted, so it also covers the admin page and older copies of the app. A story that comes back is always private, and publishing it again pays no second reward. Deleting an account keeps nothing.

- Database: `supabase/migrations/20261224060000_story_recovery_bin.sql`. **Not applied to the live database yet.** Test: `sql/tests/recovery_bin.sql`, run on a throwaway copy of the schema.
- App: `assets/recovery.js`, a Recovery bin button at the bottom of the Library. Stories saved only on the phone go into a bin on that phone. Without the database change it says that deleting is final.

## Left to do

1. Curtis decides whether to put the Recovery bin on the live database and in the live app.
2. Try one typed request with the real AI, such as "Make this funnier."
3. Save a first version for the four stories that have none (10, 19, 29, 30).
4. Test typing and saving with a real phone keyboard.

Design work is paused by Curtis and is not part of this list.
