# StoryVerse — apply these three edits

The connector cannot edit `index.html` or `story-bot/index.ts`: both are too large and the read
truncates, which would corrupt the file on write. These are the three edits, in order.

---

## Edit 1 — the look (do this first, you will see it)

File: `index.html`

1. Open it on branch `restyle-and-word-ceiling`, click the pencil to edit.
2. Find the **last** `</style>` in the file. Use Ctrl+F / Cmd+F.
3. Put your cursor immediately **before** that `</style>` and press Enter twice.
4. Paste the whole of `NEW-LOOK.css` there.
5. Commit changes.

Last position is required. `index.html` declares `:root` three times and restates visibility rules
under "Final override" comments; anything placed earlier is beaten by those.

---

## Edit 2 — delete the file that should not ship

File: `supabase/functions/story-bot/_shared/word-limit.ts`

Open it, click the bin / Delete file, commit. Live story-bot v51 already handles chapter length, so
this file is dead weight.

---

## Edit 3 — the three bot fixes

File: `supabase/functions/story-bot/index.ts`

Open `BOT-FIXES-PATCH.md` beside it. Three before/after pairs:

1. **Continuation-plan review ignores `blocking`** — find the `stage === "continuation_plan_review"`
   score check and replace it with the version that also tests `blocking.length === 0`.
2. **Unknown bot name becomes dark fantasy** — replace the `botValue` parse block with the version
   that returns a 400 on anything unrecognised.
3. **`ownerAccount()` takes the first admin row** — replace the `limit(1).maybeSingle()` line with
   the deterministic function.

Commit changes.

---

## Then

Merge `restyle-and-word-ceiling` into `main`.

Leave both bot locks closed and both schedules inactive. Deploying `story-bot` is a separate,
explicit step — `OPERATIONS_README.md` requires approval for production function changes.
