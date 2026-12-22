// StoryVerse shared story context.
//
// One contract, used by the Writing Studio form, the Format tab, the Assistant,
// the writing bots and the review prompts. This file was previously deployed-only;
// it is committed here so the functions compile from a clean checkout.
//
// Defaults follow STORYVERSE-ORDERS.md:
//   POV        third person omniscient
//   Audience   adult
//   Length     full-length novel
//   Content    mild — no explicit content at any level

export type StoryContext = {
  title: string;
  genre: string;
  description: string;
  pov: "First person" | "Second person" | "Third person limited" | "Third person omniscient";
  tense: "Past" | "Present";
  audience: "Children" | "Middle Grade" | "Young Adult" | "Adult";
  bookLength: "Short story" | "Novella" | "Full-length novel" | "Series";
  contentLevel: "Clean" | "Mild" | "Mature";
  pacing: "Slow burn" | "Steady" | "Fast";
  dialogue: "Little" | "Balanced" | "Lots";
  tone: string;
  ending: string;
  characters: string;
  setting: string;
  chapterIdeas: string;
  plotPoints: string;
  worldRules: string;
  continuity: string;
  histories: string;
  creativeFreedom: "Guided" | "Balanced" | "Exploratory";
  chapterHeading: string;
  fontFamily: "Serif" | "Sans";
  fontPxScreen: number;
  fontPtPrint: number;
  pageSize: string;
  marginMm: number;
  alignScreen: "Left" | "Justified";
  alignPrint: "Left" | "Justified";
  paraScreen: "Blank line" | "First-line indent";
  paraPrint: "Blank line" | "First-line indent";
};

export const DEFAULT_FORMAT: Pick<
  StoryContext,
  | "pov" | "tense" | "audience" | "bookLength" | "contentLevel" | "pacing" | "dialogue"
  | "creativeFreedom" | "chapterHeading"
  | "fontFamily" | "fontPxScreen" | "fontPtPrint" | "pageSize" | "marginMm"
  | "alignScreen" | "alignPrint" | "paraScreen" | "paraPrint"
> = {
  pov: "Third person omniscient",
  tense: "Past",
  audience: "Adult",
  bookLength: "Full-length novel",
  contentLevel: "Mild",
  pacing: "Steady",
  dialogue: "Balanced",
  creativeFreedom: "Balanced",
  chapterHeading: "Chapter 1",
  fontFamily: "Serif",
  fontPxScreen: 18,
  fontPtPrint: 11,
  pageSize: "A5",
  marginMm: 20,
  alignScreen: "Left",
  alignPrint: "Justified",
  paraScreen: "Blank line",
  paraPrint: "First-line indent",
};

const POV_VALUES: StoryContext["pov"][] = [
  "First person", "Second person", "Third person limited", "Third person omniscient",
];
const AUDIENCE_VALUES: StoryContext["audience"][] = [
  "Children", "Middle Grade", "Young Adult", "Adult",
];
const LENGTH_VALUES: StoryContext["bookLength"][] = [
  "Short story", "Novella", "Full-length novel", "Series",
];
const CONTENT_VALUES: StoryContext["contentLevel"][] = ["Clean", "Mild", "Mature"];
const PACING_VALUES: StoryContext["pacing"][] = ["Slow burn", "Steady", "Fast"];
const DIALOGUE_VALUES: StoryContext["dialogue"][] = ["Little", "Balanced", "Lots"];
const FREEDOM_VALUES: StoryContext["creativeFreedom"][] = ["Guided", "Balanced", "Exploratory"];

/** Pick a permitted value, or the default. Never coerces silently to a narrower set. */
function oneOf<T extends string>(value: unknown, allowed: T[], fallback: T): T {
  const text = typeof value === "string" ? value.trim() : "";
  const exact = allowed.find((option) => option.toLowerCase() === text.toLowerCase());
  return exact ?? fallback;
}

function text(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : value == null ? fallback : String(value);
}

function number(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

/**
 * Normalise a stored plan into a complete StoryContext.
 *
 * Every field the orders require is supported — including second person,
 * children as an audience, and series as a length. An unrecognised value falls
 * back to the default rather than being rewritten into a different setting.
 */
export function normalizeStoryContext(
  raw: Record<string, unknown> | null | undefined,
  title = "",
  genre = "",
  description = "",
): StoryContext {
  const source = (raw || {}) as Record<string, unknown>;
  return {
    ...DEFAULT_FORMAT,
    title: text(source.title, title),
    genre: text(source.genre, genre),
    description: text(source.description, description),
    pov: oneOf(source.pov, POV_VALUES, DEFAULT_FORMAT.pov),
    tense: oneOf(source.tense, ["Past", "Present"] as StoryContext["tense"][], DEFAULT_FORMAT.tense),
    audience: oneOf(source.audience, AUDIENCE_VALUES, DEFAULT_FORMAT.audience),
    bookLength: oneOf(source.bookLength ?? source.length, LENGTH_VALUES, DEFAULT_FORMAT.bookLength),
    contentLevel: oneOf(source.contentLevel, CONTENT_VALUES, DEFAULT_FORMAT.contentLevel),
    pacing: oneOf(source.pacing, PACING_VALUES, DEFAULT_FORMAT.pacing),
    dialogue: oneOf(source.dialogue, DIALOGUE_VALUES, DEFAULT_FORMAT.dialogue),
    tone: text(source.tone),
    ending: text(source.ending),
    characters: text(source.characters ?? source.cast),
    setting: text(source.setting),
    chapterIdeas: text(source.chapterIdeas ?? source.chapters),
    plotPoints: text(source.plotPoints ?? source.plot),
    worldRules: text(source.worldRules ?? source.world),
    continuity: text(source.continuity ?? source.points),
    histories: text(source.histories),
    creativeFreedom: oneOf(source.creativeFreedom ?? source.freedom, FREEDOM_VALUES, DEFAULT_FORMAT.creativeFreedom),
    chapterHeading: text(source.chapterHeading ?? source.chapterTitle, DEFAULT_FORMAT.chapterHeading),
    fontFamily: oneOf(source.fontFamily, ["Serif", "Sans"] as StoryContext["fontFamily"][], DEFAULT_FORMAT.fontFamily),
    fontPxScreen: number(source.fontPxScreen, DEFAULT_FORMAT.fontPxScreen),
    fontPtPrint: number(source.fontPtPrint, DEFAULT_FORMAT.fontPtPrint),
    pageSize: text(source.pageSize, DEFAULT_FORMAT.pageSize),
    marginMm: number(source.marginMm, DEFAULT_FORMAT.marginMm),
    alignScreen: oneOf(source.alignScreen, ["Left", "Justified"] as StoryContext["alignScreen"][], DEFAULT_FORMAT.alignScreen),
    alignPrint: oneOf(source.alignPrint, ["Left", "Justified"] as StoryContext["alignPrint"][], DEFAULT_FORMAT.alignPrint),
    paraScreen: oneOf(source.paraScreen, ["Blank line", "First-line indent"] as StoryContext["paraScreen"][], DEFAULT_FORMAT.paraScreen),
    paraPrint: oneOf(source.paraPrint, ["Blank line", "First-line indent"] as StoryContext["paraPrint"][], DEFAULT_FORMAT.paraPrint),
  };
}

/**
 * Render the context as the instruction block handed to a writer or reviewer.
 * Standing orders govern how the story is written; the plot anchors it.
 */
export function buildPromptContext(context: StoryContext): string {
  const lines = [
    `TITLE: ${context.title || "(untitled)"}`,
    `GENRE: ${context.genre || "(unspecified)"}`,
    context.description ? `DESCRIPTION: ${context.description}` : "",
    "",
    "STANDING ORDERS — obey these in every chapter:",
    `- Point of view: ${context.pov}`,
    `- Tense: ${context.tense}`,
    `- Audience: ${context.audience}`,
    `- Content level: ${context.contentLevel} (no explicit content, at any level)`,
    `- Tone: ${context.tone || "(follow the genre)"}`,
    `- Pacing: ${context.pacing}`,
    `- Dialogue: ${context.dialogue}`,
    context.setting ? `- Setting: ${context.setting}` : "",
    context.worldRules ? `- World rules: ${context.worldRules}` : "",
    context.histories ? `- Character histories: ${context.histories}` : "",
    context.continuity ? `- Continuity that must hold: ${context.continuity}` : "",
    "",
    "CREATIVE FREEDOM: " + context.creativeFreedom,
    context.creativeFreedom === "Guided"
      ? "- Stay close to the plan. Invent only what the plan leaves open."
      : context.creativeFreedom === "Exploratory"
        ? "- Surprise the reader. Choose freely, but keep every standing order and preserve continuity."
        : "- Follow the standing orders, choose the path yourself.",
    "",
    context.characters ? `CAST:\n${context.characters}` : "",
    context.plotPoints ? `PLOT POINTS (anchors — villains live here too):\n${context.plotPoints}` : "",
    context.chapterIdeas ? `CHAPTER IDEAS:\n${context.chapterIdeas}` : "",
    context.ending ? `INTENDED ENDING: ${context.ending}` : "",
    "",
    `FORMAT: ${context.fontFamily}, ${context.fontPxScreen}px on screen and ${context.fontPtPrint}pt in print; ` +
      `${context.alignScreen.toLowerCase()} on screen, ${context.alignPrint.toLowerCase()} in print; ` +
      `${context.paraScreen.toLowerCase()} on screen, ${context.paraPrint.toLowerCase()} in print.`,
    `CHAPTER HEADINGS: ${context.chapterHeading}`,
  ];
  return lines.filter((line) => line !== "").join("\n");
}

/**
 * Fill a missing field with a sensible choice for the genre.
 *
 * Deliberately narrow: it only ever returns a value the orders permit, and it
 * never invents plot, characters or continuity — those come from the plan.
 *
 * Callers must pass a flag when the story already exists, so an existing
 * manuscript keeps the settings its author chose instead of taking defaults.
 */
export function randomizeMissingContext(
  context: StoryContext,
  pick: <T>(options: T[]) => T,
  isExistingStory = true,
): StoryContext {
  if (isExistingStory) return { ...context };
  const next = { ...context };
  if (!next.tone) {
    next.tone = next.genre.toLowerCase().includes("romance")
      ? pick(["Warm", "Tense", "Hopeful"])
      : pick(["Dark", "Eerie", "Gritty"]);
  }
  if (!next.ending) {
    next.ending = pick(["Open", "Cliffhanger", "Happy"]);
  }
  return next;
}
