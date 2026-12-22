/** Public library entrypoint for the canonical StoryContext module. */
export {
  DEFAULT_FORMAT,
  buildPromptContext,
  randomizeMissingContext,
} from "../supabase/functions/_shared/story-context.ts";
export type {
  StoryContext,
  StoryPOV,
  StoryTense,
  StoryAudience,
  StoryBookLength,
} from "../supabase/functions/_shared/story-context.ts";
