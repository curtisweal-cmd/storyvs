# Phase 1: Writing Studio and story context

Started 23 December 2026 after Curtis said to proceed. The master handover itself has not been seen, so this scope comes from its name for the phase, `HANDOFF.md` and the decisions of 24 December. Correct it when the full document arrives.

On 24 December Curtis approved putting the new design and the rest of this phase in the live app.

## Story context: what the AI knows about a book

| Part | State |
|---|---|
| Assistant and bots read the same story boxes under the same names | Live in both |
| The author's request is followed, and comes before every default | Live on the server since 23 December (version 32) |
| A long book sends its opening and its latest pages, and says what is missing | Live on the server since 23 December (version 32) |
| A passage too long to edit is refused before a credit is spent | Live on the server since 23 December (version 32) |
| New bot books are Young Adult unless chosen (D-09) | In the code. **Not live:** the bot function on the server still falls back to Adult until the bots are next deployed (Phase 3) |
| Real answers from the real AI | Three requests by Curtis succeeded on 23 December. A typed request is not tested yet: the box was hidden below the edge of the assistant menu |

## Writing Studio: in the live app

Writing page look, plot and rules drawer, story boxes, assistant menu, editing highlighted text by typing a request, undo, chapter numbers, fonts, printed book page, read aloud with a short voice list. The rest of the new design went live with it. Buying Plus and credits stays closed until launch day (`PAYMENTS_OPEN` in `index.html`).

Tested on a phone-size screen with the real login library and a stand-in server and AI. The Admin page can't start bot writing until the bots' own server update is deployed.

To put the old look back, revert the merge of the pull request that brought this in.

## Recovery bin (D-06)

A deleted story, its saved versions, chapters and settings stay for 30 days. The database makes the copy itself whenever a story is deleted, so it also covers the admin page and older copies of the app. A story that comes back is always private, and publishing it again pays no second reward. Deleting an account keeps nothing.

- Database: `supabase/migrations/20261224060000_story_recovery_bin.sql`. **Live since 24 Dec 2026, 06:48 UTC**, started by Curtis with the "Update the live database" workflow. Test: `sql/tests/recovery_bin.sql`, run on a throwaway copy of the schema.
- App: `assets/recovery.js`, a Recovery bin button at the bottom of the Library. Stories saved only on the phone go into a bin on that phone. Stories deleted from an account before the database change went live are not in the bin.

## Left to do

1. ~~Run the Recovery bin's database change on the live database.~~ Done 24 Dec. Checked after: the table, trigger, daily clean-up job and four functions are in, and all 9 stories are unchanged. Deleting and bringing back a signed-in story has not been seen on a real phone yet.
2. Curtis tries one typed request with the real AI, such as "Make this funnier", and types and saves on the phone.

Done on 24 December: a first saved version for stories 10, 19, 29 and 30. No story text changed.
