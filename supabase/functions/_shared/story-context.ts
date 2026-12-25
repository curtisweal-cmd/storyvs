/**
 * Canonical writing context shared by the Writing Studio, Format controls,
 * AI Assistant and automated StoryVerse writers.
 *
 * Keep this module free of browser globals so it can also be imported by
 * Supabase Edge Functions.
 */

export type StoryPOV =
  | "First person"
  | "Second person"
  | "Third person limited"
  | "Third person omniscient";

export type StoryTense = "Past" | "Present";
export type StoryAudience = "Middle Grade" | "Young Adult" | "Adult";
export type StoryBookLength = "Short story" | "Novella" | "Full-length novel";
export type StoryContentLevel = "Clean" | "Mild" | "Mature";
export interface ManuscriptFormat {
  layout: "Phone reading" | "Printed book";
  font: "Serif" | "Sans serif";
  screenSize: number;
  printSize: number;
  pageSize: "A5" | "A4" | "Letter" | "Digest" | "Mass market";
  margins: number;
  screenAlignment: "Left" | "Justified";
  printAlignment: "Left" | "Justified";
  screenParagraphs: "Blank line" | "First-line indent";
  printParagraphs: "Blank line" | "First-line indent";
  chapterHeadingStyle: string;
}

export interface StoryContext {
  title: string;
  genre: string;
  description: string;
  pov: StoryPOV;
  tense: StoryTense;
  audience: StoryAudience;
  bookLength: StoryBookLength;
  chapterHeading: string;
  tone?: string;
  contentLevel?: StoryContentLevel;
  pacing?: string;
  format?: ManuscriptFormat;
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
  pov: "Third person omniscient",
  tense: "Past",
  audience: "Young Adult", // D-09: a new bot book is Young Adult when nobody chose an audience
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
  pov: ["First person", "Second person", "Third person limited", "Third person omniscient"] as StoryPOV[],
  tense: ["Past", "Present"] as StoryTense[],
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

/**
 * The Writing Studio boxes that have no canonical field above. Every writer and
 * reviewer must see them, and a saved chapter must never drop them.
 * scripts/check-bot-boxes.mjs fails when the screen has a box missing from here.
 */
export const STUDIO_BOXES: Record<string, string> = {
  worldRules: "World rules",
  continuityNotes: "Continuity notes",
  characterHistories: "Character histories",
  antagonist: "The antagonist",
  stakes: "Stakes",
  lowPoint: "The low point",
  turn: "The turn",
  endingPlan: "The ending",
  settingDetails: "Setting details",
  objects: "Objects that matter",
  secrets: "Secrets and reveals",
  threads: "Threads to pay off later",
  voiceNotes: "Voice notes",
  timeline: "Timeline",
  povCharacters: "Point of view characters",
  themes: "Themes",
  constraints: "Constraints",
  dialogue: "Dialogue",
  ending: "Ending",
  bookFormat: "Format",
  genre2: "Second genre",
  world: "World",
  keyPoints: "Key points",
  structure01_opening_hook: "Structure step 1, opening hook",
  structure02_setup: "Structure step 2, setup",
  structure03_inciting_incident: "Structure step 3, inciting incident",
  structure04_first_choice: "Structure step 4, first choice",
  structure05_first_obstacle: "Structure step 5, first obstacle",
  structure06_allies_and_clues: "Structure step 6, allies and clues",
  structure07_raised_stakes: "Structure step 7, raised stakes",
  structure08_midpoint_twist: "Structure step 8, midpoint twist",
  structure09_betrayal_or_setback: "Structure step 9, betrayal or setback",
  structure10_lowest_point: "Structure step 10, lowest point",
  structure11_discovery: "Structure step 11, discovery",
  structure12_final_decision: "Structure step 12, final decision",
  structure13_climax: "Structure step 13, climax",
  structure14_ending: "Structure step 14, ending",
};
const STUDIO_BOX_LIMIT = 1500;

/** The author's own boxes, exactly as stored under their plan keys. */
export function pickStudioBoxes(plan: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.keys(STUDIO_BOXES).filter((key) => !isMissing(plan?.[key])).map((key) => [key, plan[key]]));
}

/** Save-time merge: a writer may add to a story plan but never lose what was in it. */
export function mergeStoryPlan(saved: Record<string, unknown>, next: Record<string, unknown>): Record<string, unknown> {
  const out = { ...saved };
  for (const [key, value] of Object.entries(next)) if (!isMissing(value) || isMissing(out[key])) out[key] = value;
  for (const key of Object.keys(STUDIO_BOXES)) if (!isMissing(saved[key])) out[key] = saved[key];
  return out;
}

export function isMissing(value: unknown): boolean {
  // "[object Object]" is what an older version saved in place of a book's facts. There is nothing in it to keep.
  if (Array.isArray(value)) return value.every(isMissing);
  if (value && typeof value === "object") return Object.keys(value).length === 0;
  return value === undefined || value === null || /^(?:\[object Object\][\s,]*)*$/.test(String(value).trim());
}

/** Facts, beats or a cast as plain lines, however the AI sent them: text, a list, or named parts. */
export function plainText(value: unknown): string {
  if (value === undefined || value === null) return "";
  if (Array.isArray(value)) return value.map(plainText).filter(Boolean).map((line) => `- ${line}`).join("\n");
  if (typeof value === "object") {
    return Object.entries(value as Record<string, unknown>).map(([key, part]) => {
      const words = plainText(part);
      return words ? `${key.replace(/_/g, " ")}: ${words.includes("\n") ? "\n" + words : words}` : "";
    }).filter(Boolean).join("\n");
  }
  return isMissing(value) ? "" : String(value).trim();
}

/** The first value with something in it. An empty box must not hide an older name that is filled in. */
function firstText(...values: unknown[]): unknown {
  return values.find((value) => !isMissing(value));
}

function choose<T>(values: readonly T[]): T {
  return values[Math.floor(Math.random() * values.length)];
}

/**
 * Convert older saved planner keys and display labels into the canonical shape.
 * Missing values remain missing so randomizeMissingContext can fill them only
 * for new/automatically generated books.
 */
export function normalizeStoryContext(
  partial: Record<string, unknown> = {},
): Partial<StoryContext> {
  const text = (value: unknown): string | undefined => {
    if (isMissing(value)) return undefined;
    if (Array.isArray(value)) {
      return value.map((item) => typeof item === "object" ? JSON.stringify(item) : String(item)).join("\n");
    }
    return typeof value === "object" ? JSON.stringify(value) : String(value);
  };
  const chapterText = (value: unknown): string | undefined => {
    if (!Array.isArray(value)) return text(value);
    return value.map((item, index) => {
      if (item && typeof item === "object") {
        const row = item as Record<string, unknown>;
        return `Chapter ${row.number || index + 1}: ${row.title || ""}. Goal: ${row.goal || ""}. Beats: ${Array.isArray(row.beats) ? row.beats.map(plainText).join(" / ") : plainText(row.beats)}`;
      }
      return String(item);
    }).join("\n");
  };

  const rawPov = text(partial.pov);
  const pov = rawPov
    ? /first/i.test(rawPov) ? "First person"
      : /second/i.test(rawPov) ? "Second person"
      : /omni/i.test(rawPov) ? "Third person omniscient"
      : /limited/i.test(rawPov) ? "Third person limited"
      : undefined
    : undefined;
  const rawTense = text(partial.tense);
  const tense = rawTense ? (/present/i.test(rawTense) ? "Present" : /past/i.test(rawTense) ? "Past" : undefined) : undefined;
  const rawAudience = text(partial.audience);
  const audience = rawAudience
    ? /young/i.test(rawAudience) ? "Young Adult"
      : /middle|child/i.test(rawAudience) ? "Middle Grade"
      : /adult/i.test(rawAudience) ? "Adult"
      : undefined
    : undefined;
  const rawLength = text(partial.bookLength ?? partial.length);
  const bookLength = rawLength
    ? /short/i.test(rawLength) ? "Short story"
      : /novella/i.test(rawLength) ? "Novella"
      : "Full-length novel"
    : undefined;

  const rawContentLevel = text(partial.contentLevel);
  const contentLevel = rawContentLevel ? (/mature/i.test(rawContentLevel) ? "Mature" : /mild/i.test(rawContentLevel) ? "Mild" : /clean/i.test(rawContentLevel) ? "Clean" : undefined) : undefined;
  const tone = text(partial.tone);
  const pacing = text(partial.pacing);
  const rawFormat = partial.format && typeof partial.format === "object" ? partial.format as Record<string, unknown> : undefined;
  const format = rawFormat ? {
    layout: /print/i.test(text(rawFormat.layout) || "") ? "Printed book" : "Phone reading",
    font: /sans/i.test(text(rawFormat.font) || "") ? "Sans serif" : "Serif",
    screenSize: Math.max(14, Math.min(22, Number(rawFormat.screenSize) || 18)),
    printSize: Math.max(10, Math.min(14, Number(rawFormat.printSize) || 11)),
    pageSize: ["A5","A4","Letter","Digest","Mass market"].includes(String(rawFormat.pageSize)) ? String(rawFormat.pageSize) as ManuscriptFormat["pageSize"] : "A5",
    margins: Math.max(12, Math.min(30, Number(rawFormat.margins) || 20)),
    screenAlignment: /justified/i.test(text(rawFormat.screenAlignment) || "") ? "Justified" : "Left",
    printAlignment: /left/i.test(text(rawFormat.printAlignment) || "") ? "Left" : "Justified",
    screenParagraphs: /indent/i.test(text(rawFormat.screenParagraphs) || "") ? "First-line indent" : "Blank line",
    printParagraphs: /blank/i.test(text(rawFormat.printParagraphs) || "") ? "Blank line" : "First-line indent",
    chapterHeadingStyle: text(rawFormat.chapterHeadingStyle) || "Number and title, centred",
  } as ManuscriptFormat : undefined;

  const characters = text(firstText(partial.characters, partial.cast));
  const chapterIdeas = chapterText(firstText(partial.chapterIdeas, partial.chapterOutline, partial.chapters));
  const plotPoints = text(firstText(partial.plotPoints, partial.points, partial.continuity));

  return {
    ...pickStudioBoxes(partial),
    ...(text(partial.title) ? { title: text(partial.title) } : {}),
    ...(text(partial.genre) ? { genre: text(partial.genre) } : {}),
    ...(text(partial.description) ? { description: text(partial.description) } : {}),
    ...(pov ? { pov } : {}),
    ...(tense ? { tense } : {}),
    ...(audience ? { audience } : {}),
    ...(bookLength ? { bookLength } : {}),
    ...(tone ? { tone } : {}),
    ...(contentLevel ? { contentLevel } : {}),
    ...(pacing ? { pacing } : {}),
    ...(format ? { format } : {}),
    ...(text(partial.chapterHeading ?? partial.chapterTitle)
      ? { chapterHeading: text(partial.chapterHeading ?? partial.chapterTitle) }
      : {}),
    ...(characters ? { characters } : {}),
    ...(chapterIdeas ? { chapterIdeas } : {}),
    ...(plotPoints ? { plotPoints } : {}),
    ...(text(partial.idea) ? { idea: text(partial.idea) } : {}),
    ...(text(firstText(partial.mainCharacter, partial.hero))
      ? { mainCharacter: text(firstText(partial.mainCharacter, partial.hero)) }
      : {}),
    ...(text(partial.conflict) ? { conflict: text(partial.conflict) } : {}),
    ...(text(partial.setting) ? { setting: text(partial.setting) } : {}),
    ...(text(firstText(partial.plotOutline, partial.plot))
      ? { plotOutline: text(firstText(partial.plotOutline, partial.plot)) }
      : {}),
  };
}

/**
 * Fill only missing values. Use this for newly created or automatically
 * generated books; never call it when loading an existing saved story.
 */
export function randomizeMissingContext(
  partial: Partial<StoryContext> = {},
  isExistingStory = true,
): StoryContext {
  // Existing manuscripts must never receive randomly generated replacement context.
  // The story-bot new-story planning path opts in with isExistingStory=false.
  if (isExistingStory) {
    return { ...partial, ...normalizeStoryContext(partial as Record<string, unknown>) } as StoryContext;
  }

  // Canonicalize free-form planner labels before filling gaps. This prevents
  // values such as "Third-person limited following Liora" from leaking into
  // the prompt as a non-enum POV and confusing the writer about pronouns.
  const canonical = normalizeStoryContext(partial as Record<string, unknown>);
  const source: Partial<StoryContext> = { ...partial, ...canonical };
  return {
    ...pickStudioBoxes(source as Record<string, unknown>),
    title: isMissing(source.title) ? choose(RANDOM_POOLS.title) : String(source.title),
    genre: isMissing(source.genre) ? choose(RANDOM_POOLS.genre) : String(source.genre),
    description: isMissing(source.description)
      ? choose(RANDOM_POOLS.description)
      : String(source.description),
    pov: isMissing(source.pov) ? choose(RANDOM_POOLS.pov) : source.pov!,
    tense: isMissing(source.tense) ? choose(RANDOM_POOLS.tense) : source.tense!,
    audience: isMissing(source.audience)
      ? DEFAULT_FORMAT.audience
      : source.audience!,
    bookLength: isMissing(source.bookLength)
      ? choose(RANDOM_POOLS.bookLength)
      : source.bookLength!,
    chapterHeading: isMissing(source.chapterHeading)
      ? choose(RANDOM_POOLS.chapterHeading)
      : String(source.chapterHeading),
    characters: isMissing(source.characters)
      ? choose(RANDOM_POOLS.characters)
      : String(source.characters),
    chapterIdeas: isMissing(source.chapterIdeas)
      ? choose(RANDOM_POOLS.chapterIdeas)
      : String(source.chapterIdeas),
    plotPoints: isMissing(source.plotPoints)
      ? choose(RANDOM_POOLS.plotPoints)
      : String(source.plotPoints),
    idea: isMissing(source.idea) ? "" : String(source.idea),
    mainCharacter: isMissing(source.mainCharacter) ? "" : String(source.mainCharacter),
    conflict: isMissing(source.conflict) ? "" : String(source.conflict),
    setting: isMissing(source.setting) ? "" : String(source.setting),
    plotOutline: isMissing(source.plotOutline) ? "" : String(source.plotOutline),
  };
}

/** Render every shared field into a consistent, explicit AI prompt section. */
export function buildPromptContext(ctx: StoryContext, boxLimit = STUDIO_BOX_LIMIT): string {
  const value = (v: unknown) => (isMissing(v) ? "Not specified" : String(v).trim());
  const plan = ctx as unknown as Record<string, unknown>;
  const boxes = Object.entries(STUDIO_BOXES).filter(([key]) => !isMissing(plan[key])).map(([key, label]) => {
    const raw = plan[key];
    const words = (typeof raw === "object" ? JSON.stringify(raw) : String(raw)).trim();
    return `${label.toUpperCase()}: ${words.length > boxLimit ? words.slice(0, boxLimit) + "…" : words}`;
  });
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
    `TONE: ${value(ctx.tone)}`,
    `CONTENT LEVEL: ${value(ctx.contentLevel)}`,
    `PACING: ${value(ctx.pacing)}`,
    ...(boxes.length ? ["", "THE AUTHOR'S STORY BOXES — draw on all of these. They are the author's decisions.", ...boxes] : []),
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
