# Decision — reconciling `index.html` and the shared context before merging PR #21

Permanent record. Decided 22 December 2026.

**Status: decision only. Nothing merged, nothing deployed, `main` untouched.**

---

## 1. The context module — keep the one on `main`

PR #21 (`work/canonical-storyverse` → `main`) is not mergeable. It changes two paths `main` also
has:

```
index.html
supabase/functions/_shared/story-context.ts
```

**#21's context module is the older, smaller version.** Its `StoryContext` carries `pov`, `tense`,
audience, `bookLength`, `chapterHeading` and the planner fields — and **no manuscript format fields
at all**. No font, screen size, print size, page size, margins, alignment or paragraph style.

The module on `main` (committed at `5e526850`) has all of them. The audit found the format fields
missing from the contract; `main` is the version that closes it.

**Resolution:** keep `main`'s `supabase/functions/_shared/story-context.ts`. Take #21's `index.html`,
because it carries the frontend work — third-person omniscient as the visible default, second person
supported — and confirm it calls the four exported names `main` provides:

```
normalizeStoryContext · randomizeMissingContext · buildPromptContext · DEFAULT_FORMAT
```

**Every field keeps a value.** A new book receives pool values for anything unset; an existing story
keeps the values it has. Nothing renders blank.

## 2. The pools — titles must be eye-catching

#21's module picks titles from a fixed six — "The Map Beneath the Rain", "A Quiet Kind of Thunder",
"The Last Lantern Keeper", "Where the Roads Remember", "The Shape of a Promise", "Beyond the Winter
Gate". **Those are quiet literary titles, not hooks.**

The rule: **the title pool is rewritten for pull.** A title drawn from it must be eye-catching — the
kind that works on a library shelf and as a serial episode. The pool stays a pool: the bot draws one
title at the start of a book.

The genre and plot pools stay as pools too. Genre values are the Writing Studio's list.

## 3. The pools rotate only at book boundaries

Genre and plot come from the pool **when a novel begins**, and lock for that book.

- Never mid-book. A horror chapter inside a romance is an unreadable book, not a surprise.
- A series keeps its genre across books.
- A bot continuing a person's story keeps that story's genre and plot.

The next novel may be a different genre entirely. That is where variety comes from.

## 4. The user changes their own bot

**The bot is not fixed.** The owner can change their own bot — its genre pool, its title pool, its
direction. This is the piece that was not previously written down.

- Bot one belongs to the owner and the owner may change how it writes.
- The owner is the one who changes story direction once a book is running: the plot page, the
  Writing Studio, the manuscript.
- The bot writes within the story as set. It does not redraw it.

## 5. Merge order

1. **#21** first — one frontend file plus this context decision.
2. **#30** next — also frontend; it changes sign-in and session restoration, so preserve existing
   auth behaviour unless the newer version demonstrably fixes it without breaking sign-in.
3. **#25** and **#15** after the backend work. #25's `story-ai` imports a context module that behaves
   differently from `main`'s, and its version leaves the removed Writing School code path in place.
   #15 predates the audit fixes.

Work on a branch, never directly on `main`.

## 6. Writing School stays removed

No Writing School anywhere. Writing Studio is the writing page; the AI assistant is the integrated
helper app. `teach` returns **410**, first, before the mode is used. `TEACHER_SYSTEM` and the
teaching prompt branch are deleted.

---

*Decision recorded on a branch, not `main`. No file was edited, no merge performed, no deployment
made.*
