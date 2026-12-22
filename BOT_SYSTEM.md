# StoryVerse automated writing and storage

This branch changes the active writing pipeline to use one shared StoryContext and
atomic manuscript snapshots. It is not live until the branch is reviewed, deployed
and tested.

## Active architecture

| Area | Source |
|---|---|
| Canonical StoryContext types, legacy normalization, defaults, randomization and prompt builder | `supabase/functions/_shared/story-context.ts` |
| Public typed entry point | `lib/story-context.ts` |
| Browser runtime companion | `lib/story-context.js` |
| Writing form, Format controls, Library and Read Aloud | `index.html` |
| Authenticated manual save and autosave endpoint | `supabase/functions/story-save/index.ts` |
| Paid/user-facing AI Assistant | `supabase/functions/story-ai/index.ts` |
| Dark Fantasy and Romance writers | `supabase/functions/story-bot/index.ts` |
| Progression-series writer | `supabase/functions/story-series/index.ts` |
| Plan, chapter, continuity and creative-director review | `supabase/functions/story-review/index.ts` |

## Manuscript storage rules

- The canonical manuscript lives in `public.stories.body`.
- The current writing context lives in `public.stories.story_plan`.
- Version history lives in `public.story_versions`.
- `story_versions` stores complete manuscript snapshots and retains the newest
  three versions per story.
- `save_story_with_versions` creates a story and its first one-to-three snapshots
  in one database transaction.
- `append_story_with_versions` updates an existing story and inserts its
  snapshots in one database transaction.
- Browser saves call the authenticated `story-save` Edge Function; that function
  uses the service role to call the RPCs and derives the owner from the verified
  session, never from a client-supplied user ID.
- Automated writers generate and review the complete batch in memory. They do
  not create a story row until every required writer/editor check passes.
- Each bot batch saves cumulative full-manuscript snapshots. The last snapshot
  becomes `stories.body`; earlier snapshots remain recoverable in
  `story_versions`.
- Drafts remain private. Bot approval does not automatically publish a story.

The active story save/read code must not use legacy chapter tables. Do not add
new writes or reads against those tables. Do not drop old tables or historical
migrations as part of this change.

## StoryContext rules

Every writing assistant and automated writer receives the same context:

- Title, genre and description.
- Point of view and tense.
- Intended audience and book length.
- Chapter heading style.
- Important characters.
- Chapter ideas.
- Plot points already established.
- Existing Story Planner fields (idea, main character, conflict, setting and plot
  outline), retained for backward compatibility.

Randomized defaults are only used for new or automatically generated books.
Loading an existing saved story must never randomize or overwrite its context.

## Review and length gates

- Writer/editor responses must be non-empty.
- Automated chapters must meet the configured minimum word count.
- Each chapter receives a Gemini review.
- The other genre bot checks continuity, dialogue and pacing.
- The creative-director pass checks plot holes, repetition, character development
  and consistency.
- Any failed writer/editor/review gate stops the batch before manuscript save.
- A failed save is an error; it must not leave an empty story row.

## Deployment and acceptance

Deploy only after the branch passes repository checks. Deploy the changed Edge
Functions together so imports and RPC names agree:

- `story-ai`
- `story-bot`
- `story-series`
- `story-review`
- `story-save`

Keep JWT verification enabled for user-facing functions. The scheduled bot
endpoints must retain their existing schedule-token authentication.

Before enabling scheduled generation, verify the live secrets and budget
configuration. Then verify:

1. A new bot story has a non-empty body and a non-empty story_plan.
2. It has two or three complete snapshots in story_versions.
3. Existing story continuation updates the same story ID.
4. A failed writer or editor call creates no story row.
5. Writing, Format and Library load the same saved context and manuscript.
6. Read Aloud remains non-blocking and Stop cancels narration.
7. Repository save/read code has no references to legacy chapter tables.
