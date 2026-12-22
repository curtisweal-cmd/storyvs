/**
 * Canonical writing context shared by the Writing Studio, Format controls,
 * AI Assistant and automated StoryVerse writers.
 *
 * Keep this module free of browser globals so it can also be imported by
 * Supabase Edge Functions.
 */

export type StoryPOV =
  | "First person"
  | "Third person limited"
  | "Third person omniscient";

export type StoryTense = "Past" | "Present";
export type StoryAudience = "Middle Grade" | "Young Adult" | "Adult";
export type StoryBookLength = "Short story" | "Novella" | "Full-length novel";

export interface StoryContext {
  title: string;
  genre: string;
  description: string;
  pov: StoryPOV;
  tense: StoryTense;
  audience: StoryAudience;
  bookLength: StoryBookLength;
  chapterHeading: string;
  characters: string;
  chapterIdeas?: string;
  plotPoints: string;
  /** Existing Story Planner fields retained for backward compatibility. */
  idea?: string;
  mainCharacter?: string;
  conflict?: string;
  setting?: string;
  plotOutline?: string;
}

export const DEFAULT_FORMAT: Pick<
  StoryContext,
  "pov" | "tense" | "audience" | "bookLength" | "chapterHeading"
> = {
  pov: "Third person limited",
  tense: "Past",
  audience: "Adult",
  bookLength: "Full-length novel",
  chapterHeading: "Chapter 1",
};

const RANDOM_POOLS = {
  title: [
    "The Map Beneath the Rain",
    "A Quiet Kind of Thunder",
    "The Last Lantern Keeper",
    "Where the Roads Remember",
    "The Shape of a Promise",
    "Beyond the Winter Gate",
  ],
  genre: [
    "Fantasy",
    "Mystery",
    "Romance",
    "Science fiction",
    "Adventure",
    "Literary fiction",
    "Thriller",
  ],
  description: [
    "A long-hidden discovery forces an ordinary person to choose between a safe life and an uncertain truth.",
    "Two people with opposing goals uncover a secret that changes what they believe about their home.",
    "A difficult journey tests a small group whose members each have something important to lose.",
    "An unexplained event disrupts a familiar world and reveals a much larger conflict.",
  ],
  pov: ["First person", "Third person limited", "Third person omniscient"] as StoryPOV[],
  tense: ["Past", "Present"] as StoryTense[],
  audience: ["Middle Grade", "Young Adult", "Adult"] as StoryAudience[],
  bookLength: ["Short story", "Novella", "Full-length novel"] as StoryBookLength[],
  chapterHeading: ["Chapter 1", "Chapter 1 — The Beginning", "1 — The Beginning"],
  characters: [
    "A determined protagonist with a personal stake; a trusted ally with a different perspective; an opposing force with understandable motives.",
    "A cautious lead character, an unpredictable companion, and a rival whose goals complicate the journey.",
    "A resourceful central character, someone they struggle to trust, and an antagonist whose choices have consequences.",
  ],
  chapterIdeas: [
    "Opening: establish the character and disruption. Middle: deepen the conflict and force a difficult choice. Ending: reveal a consequence that changes the direction of the story.",
    "Chapter 1: discovery and first decision. Chapter 2: setback and new information. Chapter 3: confrontation and an irreversible choice.",
    "Begin with a meaningful problem; escalate through character-driven complications; end the chapter with a specific change or revelation.",
  ],
  plotPoints: [
    "Establish the ordinary situation; introduce the inciting incident; escalate the central conflict; force a consequential choice; show the result.",
    "A discovery changes the protagonist's goal; an early attempt fails; new evidence reframes the problem; the protagonist commits to a risk.",
    "Introduce the central tension; reveal what is at stake; complicate the plan; make the protagonist choose; carry the consequences forward.",
  ],
} as const;

function isMissing(value: unknown): boolean {
  return value === undefined || value === null || String(value).trim() === "";
}

function choose<T>(values: readonly T[]): T {
  return values[Math.floor(Math.random() * values.length)];
}

/**
 * Fill only missing values. Use this for newly created or automatically
 * generated books; never call it when loading an existing saved story.
 */
export function randomizeMissingContext(
  partial: Partial<StoryContext> = {},
): StoryContext {
  return {
    title: isMissing(partial.title) ? choose(RANDOM_POOLS.title) : String(partial.title),
    genre: isMissing(partial.genre) ? choose(RANDOM_POOLS.genre) : String(partial.genre),
    description: isMissing(partial.description)
      ? choose(RANDOM_POOLS.description)
      : String(partial.description),
    pov: isMissing(partial.pov) ? choose(RANDOM_POOLS.pov) : partial.pov!,
    tense: isMissing(partial.tense) ? choose(RANDOM_POOLS.tense) : partial.tense!,
    audience: isMissing(partial.audience)
      ? choose(RANDOM_POOLS.audience)
      : partial.audience!,
    bookLength: isMissing(partial.bookLength)
      ? choose(RANDOM_POOLS.bookLength)
      : partial.bookLength!,
    chapterHeading: isMissing(partial.chapterHeading)
      ? choose(RANDOM_POOLS.chapterHeading)
      : String(partial.chapterHeading),
    characters: isMissing(partial.characters)
      ? choose(RANDOM_POOLS.characters)
      : String(partial.characters),
    chapterIdeas: isMissing(partial.chapterIdeas)
      ? choose(RANDOM_POOLS.chapterIdeas)
      : String(partial.chapterIdeas),
    plotPoints: isMissing(partial.plotPoints)
      ? choose(RANDOM_POOLS.plotPoints)
      : String(partial.plotPoints),
    idea: isMissing(partial.idea) ? "" : String(partial.idea),
    mainCharacter: isMissing(partial.mainCharacter) ? "" : String(partial.mainCharacter),
    conflict: isMissing(partial.conflict) ? "" : String(partial.conflict),
    setting: isMissing(partial.setting) ? "" : String(partial.setting),
    plotOutline: isMissing(partial.plotOutline) ? "" : String(partial.plotOutline),
  };
}

/** Render every shared field into a consistent, explicit AI prompt section. */
export function buildPromptContext(ctx: StoryContext): string {
  const value = (v: unknown) => (isMissing(v) ? "Not specified" : String(v).trim());
  return [
    "STORYVERSE CANONICAL STORY CONTEXT — follow these choices consistently.",
    `TITLE: ${value(ctx.title)}`,
    `GENRE: ${value(ctx.genre)}`,
    `DESCRIPTION / PREMISE: ${value(ctx.description)}`,
    `POINT OF VIEW: ${value(ctx.pov)}`,
    `TENSE: ${value(ctx.tense)}`,
    `INTENDED AUDIENCE: ${value(ctx.audience)}`,
    `BOOK LENGTH: ${value(ctx.bookLength)}`,
    `CHAPTER HEADING STYLE: ${value(ctx.chapterHeading)}`,
    `IMPORTANT CHARACTERS: ${value(ctx.characters)}`,
    `CHAPTER IDEAS: ${value(ctx.chapterIdeas)}`,
    `PLOT POINTS ALREADY ESTABLISHED: ${value(ctx.plotPoints)}`,
    `CORE IDEA: ${value(ctx.idea)}`,
    `MAIN CHARACTER: ${value(ctx.mainCharacter)}`,
    `CENTRAL CONFLICT: ${value(ctx.conflict)}`,
    `SETTING: ${value(ctx.setting)}`,
    `PLOT OUTLINE: ${value(ctx.plotOutline)}`,
    "",
    "STRICT CONTINUITY AND STYLE RULES:",
    "- Preserve the supplied characters, names, relationships, motivations and established facts.",
    "- Follow the specified point of view and tense; do not drift between them.",
    "- Write for the specified audience and keep the content appropriate for that audience.",
    "- Respect the book-length target and the supplied chapter ideas.",
    "- Continue from established plot points; do not repeat, contradict or silently discard them.",
    "- Avoid filler, verbal padding, repeated explanations, recycled scenes and generic transitions.",
    "- Every scene and paragraph must advance the plot, reveal character or deepen meaningful atmosphere.",
    "- Do not invent major twists that conflict with the author's plan.",
  ].join("\n");
}
