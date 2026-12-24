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
const OPENING_LIMIT = 2900;
const RECENT_LIMIT = 12000;
/** Older copies of the app put the author's request in the plan, because the server ignored `instruction`. */
const PLAN_REQUEST = /^WHAT THE AUTHOR WANTS/;

export type AssistantRequest = Record<string, unknown>;
export type AssistantPrompt =
  | { ok: true; prompt: string; editing: boolean; words: number }
  | { ok: false; error: string };

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};

/** The start of the book and its latest pages. A gap in between is named, never hidden. */
export function manuscriptExcerpt(story: string): string {
  if (story.length <= OPENING_LIMIT + RECENT_LIMIT) return story;
  const left = story.length - OPENING_LIMIT - RECENT_LIMIT;
  return `[OPENING PAGES]\n${story.slice(0, OPENING_LIMIT)}\n[${left} characters in the middle are not shown. Do not guess what happens there.]\n[LATEST PAGES]\n${story.slice(-RECENT_LIMIT)}`;
}

export function buildAssistantPrompt(b: AssistantRequest): AssistantPrompt {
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
      .map(([key, value]) => [key, typeof value === "string" ? value.slice(0, FIELD_LIMIT) : value]),
  );
  const context = buildPromptContext(normalizeStoryContext({
    ...fields,
    title: String(b.title || "Untitled").slice(0, 200),
    genre: String(b.genre || "Other").slice(0, 60),
    description: String(b.description || "").slice(0, 1500),
  }) as StoryContext, FIELD_LIMIT);

  const story = String(b.story || "");
  const started = story.trim() !== "";
  const parts = [context];
  if (started) {
    parts.push(`THE MANUSCRIPT SO FAR${assisting && !continuing ? " (for continuity only, do not return it)" : ""}:\n<manuscript>\n${manuscriptExcerpt(story)}\n</manuscript>`);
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
