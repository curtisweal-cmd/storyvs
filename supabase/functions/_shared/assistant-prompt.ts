/**
 * The one place that turns a Writing Studio request into an AI prompt.
 * The story part comes from the shared story context, so the assistant reads the
 * same boxes, under the same names, as the story bots do.
 *
 * Keep this module free of Deno and browser globals: scripts/check-assistant-prompt.mjs runs it in Node.
 */
import { buildPromptContext, normalizeStoryContext, type StoryContext } from "./story-context.ts";

export const CONTENT_LIMIT = 6000;
const INSTRUCTION_LIMIT = 3000;
const FIELD_LIMIT = 3000;
/** Tried in order when a small AI limit is tight. Boxes are only shortened after the manuscript has been. */
const FIELD_STEPS = [FIELD_LIMIT, 1500, 900, 500];
const MANUSCRIPT_LIMIT = 14900;
/** The least story text an answer can be written from, in characters. */
const LEAST_MANUSCRIPT = { writing: 6000, editing: 2400 };
/** Older copies of the app put the author's request in the plan, because the server ignored `instruction`. */
const PLAN_REQUEST = /^WHAT THE AUTHOR WANTS/;

export type AssistantRequest = Record<string, unknown>;
export type AssistantPrompt =
  | { ok: true; prompt: string; editing: boolean; words: number }
  | { ok: false; error: string };

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/**
 * What the author's boxes are for. Without this the AI treats them as background,
 * or writes the low point and the ending as soon as it reads them.
 */
const WRITING_GUIDE = `HOW THE AUTHOR'S CHOICES GUIDE THIS STORY:
- They decide the story. Where a choice above says something, write that, not your own idea.
- Point of view, tense, tone, pacing, audience and content level hold in every sentence. DIALOGUE is how much of the scene is spoken aloud. ENDING is the kind of ending the whole book is heading for. FORMAT is the kind of text this is: letters, text messages, diary entries and screenplays must look like that.
- They all describe one book, so read them together: the rules and format shape how each plot point and structure step is told, and the histories, setting, objects and secrets are what it is told with.
- Plot, chapter ideas and structure steps are the road. Work out which one the manuscript has reached and move toward the next. Do not skip ahead.
- The turn, the low point, the ending and the secrets belong to later unless the manuscript has got there. Prepare for them quietly. Do not give them away.
- World rules, continuity notes, character histories, the timeline and the constraints are never broken.
- If a choice clashes with something that has already happened in the manuscript, what happened stands.
- Never mention these notes in the story.`;
const EDITING_GUIDE = `HOW THE AUTHOR'S CHOICES GUIDE THIS PART: keep to the point of view, tense, tone, audience and content level above, and never contradict the author's boxes. They are there to guide you, not to be added to the text.`;

/** A rough count that errs high. Other alphabets take more tokens for each letter than English does. */
export function estimateTokens(text: string): number {
  const wide = text.replace(/[\x00-\x7f]/g, "").length;
  return Math.ceil((text.length - wide) / 3.8 + wide / 1.7);
}

/** The start of the book and its latest pages. A gap in between is named, never hidden. */
export function manuscriptExcerpt(story: string, limit = MANUSCRIPT_LIMIT): string {
  if (story.length <= limit) return story;
  const opening = Math.floor(limit / 5), recent = limit - opening;
  return `[OPENING PAGES]\n${story.slice(0, opening)}\n[${story.length - limit} characters in the middle are not shown. Do not guess what happens there.]\n[LATEST PAGES]\n${story.slice(-recent)}`;
}

/**
 * tokenBudget is the most this prompt may take. Some free AI services refuse a longer one outright,
 * so filling in every box must not stop the AI from answering: story text gives way first, then long boxes.
 */
export function buildAssistantPrompt(b: AssistantRequest, tokenBudget = Infinity): AssistantPrompt {
  const least = b.mode === "assist" && b.action !== "continue" ? LEAST_MANUSCRIPT.editing : LEAST_MANUSCRIPT.writing;
  let built = composePrompt(b, FIELD_LIMIT, MANUSCRIPT_LIMIT);
  for (const fieldLimit of FIELD_STEPS) {
    for (let shown = MANUSCRIPT_LIMIT; ; shown = Math.max(least, shown - 1500)) {
      built = composePrompt(b, fieldLimit, shown);
      if (!built.ok || estimateTokens(built.prompt) <= tokenBudget) return built;
      if (shown === least) break;
    }
  }
  return built;
}

function composePrompt(b: AssistantRequest, fieldLimit: number, manuscriptLimit: number): AssistantPrompt {
  const words = [150, 350, 700].includes(Number(b.words)) ? Number(b.words) : 350;
  const assisting = b.mode === "assist";
  const section = String(b.section || "writing section").slice(0, 80);
  const action = String(b.action || "help").slice(0, 40);
  const continuing = assisting && action === "continue";
  const content = String(b.content || "");
  // The answer replaces what was sent. Cutting a long passage short would delete the end of it.
  if (assisting && !continuing && content.length > CONTENT_LIMIT) {
    return { ok: false, error: "That is too much text for one edit. Highlight up to about 900 words and try again." };
  }

  const plan = record(b.plan);
  const requestKey = Object.keys(plan).find((key) => PLAN_REQUEST.test(key));
  const instruction = String(b.instruction || (requestKey ? plan[requestKey] : "") || "").trim().slice(0, INSTRUCTION_LIMIT);
  const fields = Object.fromEntries(
    Object.entries(plan)
      .filter(([key]) => key !== requestKey && key !== "format")
      .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, fieldLimit) : value]),
  );
  const choices = normalizeStoryContext({
    ...fields,
    title: String(b.title || "Untitled").slice(0, 200),
    genre: String(b.genre || "Other").slice(0, 60),
    description: String(b.description || "").slice(0, 1500),
  }) as Record<string, unknown>;
  // The shared context only knows some of the choices on the screen. "Children" and "Series" must arrive as chosen.
  for (const [key, chosen] of [["audience", plan.audience], ["bookLength", plan.length]]) {
    if (typeof chosen === "string" && chosen.trim()) choices[key as string] = chosen.trim().slice(0, 60);
  }
  const context = buildPromptContext(choices as unknown as StoryContext, fieldLimit);

  const story = String(b.story || "");
  const started = story.trim() !== "";
  const parts = [context, assisting && !continuing ? EDITING_GUIDE : WRITING_GUIDE];
  if (started) {
    parts.push(`THE MANUSCRIPT SO FAR${assisting && !continuing ? " (for continuity only, do not return it)" : ""}:\n<manuscript>\n${manuscriptExcerpt(story, manuscriptLimit)}\n</manuscript>`);
  }

  if (assisting && !continuing) {
    parts.push(
      `YOUR TASK: ${action}. Work only on this part: ${section}.`,
      `CURRENT TEXT OF THAT PART:\n<section>\n${content}\n</section>`,
      "Return only the replacement for that part, never the whole manuscript. Keep the author's intent, voice, point of view, tense and every established fact. Do not add new plot unless the author asks for it. If the part is empty, write it from the story above. No commentary, labels or markdown fences.",
    );
  } else if (started) {
    parts.push(
      `YOUR TASK: continue the story from exactly where it stops. If it stops in the middle of a sentence, finish that sentence first. Never repeat, recap or rewrite what is already there. Write about ${words} words.`,
    );
  } else {
    parts.push(`YOUR TASK: the author has not started yet. Write the opening of this story, about ${words} words.`);
  }
  if (!assisting || continuing) {
    parts.push("Write a complete scene, not padding: a clear goal, something in the way, natural dialogue where it fits, and a change by the last line. Match the author's voice, vocabulary and pacing. Quality matters more than an exact length. Output only the new story text, with no title, headings, notes or quotation marks around it.");
  }
  // Last, so it survives a long prompt: the author's direction outranks every default above.
  if (instruction) parts.push(`WHAT THE AUTHOR WANTS FROM YOU NOW. Follow this first, over anything above:\n${instruction}`);
  return { ok: true, prompt: parts.join("\n\n"), editing: assisting && !continuing, words };
}
