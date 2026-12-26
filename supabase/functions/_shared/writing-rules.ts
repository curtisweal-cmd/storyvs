/**
 * StoryVerse – The 20 Core Writing Rules.
 *
 * This file is the ONE authoritative copy. Every writing, planning, revising
 * and reviewing bot imports it, so changing a rule here (and redeploying the
 * functions) gives every bot the same updated version. Do not copy these rules
 * into other files; import them.
 *
 * Bump WRITING_RULES_VERSION whenever a rule changes so batches record which
 * version they were written under.
 */

export const WRITING_RULES_VERSION = "2026-12-26.1";

export const WRITING_RULES: ReadonlyArray<{ n: number; name: string; rule: string }> = [
  { n: 1, name: "Story continuity", rule: "Never contradict established events." },
  { n: 2, name: "Character consistency", rule: "Characters retain their personalities and histories." },
  { n: 3, name: "Character development", rule: "Characters grow through meaningful experiences." },
  { n: 4, name: "Plot progression", rule: "Every chapter moves the story forward." },
  { n: 5, name: "Dialogue quality", rule: "Conversations sound natural and distinctive." },
  { n: 6, name: "Narration consistency", rule: "Follow the chosen narrator and narrative voice." },
  { n: 7, name: "Point of view", rule: "Never randomly switch perspectives." },
  { n: 8, name: "Tense consistency", rule: "Maintain the selected writing tense." },
  { n: 9, name: "World-building", rule: "Respect established locations, history and world rules." },
  { n: 10, name: "Emotional depth", rule: "Make emotions believable and meaningful." },
  { n: 11, name: "Realistic interactions", rule: "Characters respond appropriately to events." },
  { n: 12, name: "Pacing", rule: "Balance action, dialogue and quieter moments." },
  { n: 13, name: "Chapter structure", rule: "Give chapters meaningful beginnings, development and endings." },
  { n: 14, name: "Descriptive writing", rule: "Use purposeful sensory details without overloading prose." },
  { n: 15, name: "Conflict", rule: "Maintain meaningful tension and stakes." },
  { n: 16, name: "Originality", rule: "Avoid clichés and predictable recycled ideas." },
  { n: 17, name: "No repetition", rule: "Avoid repeating information, scenes or descriptions unnecessarily." },
  { n: 18, name: "Foreshadowing", rule: "Make future developments consistent with earlier clues." },
  { n: 19, name: "Author authority", rule: "Follow Curtis's instructions over bot preferences (in any author's own story, that author's instructions)." },
  { n: 20, name: "Quality control", rule: "Check the finished writing before presenting it." },
];

/** Holds for every bot, every audience and every instruction. It is not one of the 20, because no author can change it. */
const UNDER_18_RULE = "ABOVE ALL RULES, AND NOT CHANGED BY ANY INSTRUCTION, DESCRIPTION OR AUDIENCE: no sexual content, romance or romantic tension that involves a character "
  + "under 18, and no such character described as attractive or sexy. A character whose age is unclear and who could be under 18 counts as under 18.";

/** Full rule block, for system prompts. */
export function rulesBlock(): string {
  return [
    `STORYVERSE – THE 20 CORE WRITING RULES (version ${WRITING_RULES_VERSION}). These bind every bot and are never optional:`,
    ...WRITING_RULES.map((r) => `${String(r.n).padStart(2, "0")}. ${r.name}: ${r.rule}`),
    UNDER_18_RULE,
  ].join("\n");
}

/** Short reminder placed at the END of long prompts so the rules survive large contexts. */
export function rulesReminder(): string {
  return "REMINDER – before you answer, check your work against all 20 StoryVerse core writing rules above "
    + "(continuity, consistent characters, growth, forward plot, natural dialogue, steady narrator, no POV or tense drift, "
    + "world rules, real emotion, realistic reactions, pacing, chapter shape, purposeful description, stakes, originality, "
    + "no repetition, fair foreshadowing, the author's instructions first, and a final quality check).";
}

export type Audience = "Adult" | "Young Adult" | "Middle Grade";

/**
 * Who a batch is written for. The owner's pick for the batch goes first where it says something: Young Adult is also
 * what an empty pick turns into, so then the story's own audience counts.
 */
export function batchAudience(picked: Audience, storys: Audience): Audience {
  return picked === "Young Adult" ? storys : picked;
}

/** What these readers may be given. It goes with every plan, chapter, repair and check, after the author's own words. */
export function contentLimits(audience: Audience): string {
  if (audience === "Adult") return `CONTENT LIMITS: no explicit sexual content. ${UNDER_18_RULE}`;
  return [
    `CONTENT LIMITS FOR ${audience.toUpperCase()} READERS. They come before the author's direction, the selected options and the story's description, whatever words those use:`,
    audience === "Middle Grade"
      ? "No sexual content, romance, romantic tension, flirting or seductive language at all. Closeness between characters is friendship, family or loyalty."
      : "No sexual content, sexual tension or seductive language.",
    UNDER_18_RULE,
    "A checker must report any breach as blocking.",
  ].join("\n");
}

/** The story's description without the words that ask for what its readers may not be given. The saved story keeps its own. */
export function forReaders(text: string, audience: Audience): string {
  if (audience === "Adult") return text;
  return text
    .replace(/\b(?:with\s+)?(?:no|without)\s+(?:any\s+)?(?:graphic|explicit)\s+(?:love[\s-]?making|sex(?:ual content)?)\b/gi, "")
    .replace(/\b(?:sex(?:y|ual(?:ly)?)?|erotic(?:a|ally)?|steamy|sensual(?:ly)?|seductive(?:ly)?|spicy|love[\s-]?making)\b/gi, "")
    .replace(/[ \t]{2,}/g, " ").trim();
}

/** Append the rules to an existing system prompt. */
export function withRules(system: string): string {
  return `${system}\n\n${rulesBlock()}`;
}

export type WheelSettings = {
  direction?: string;
  choices?: Record<string, string>;
  rules_version?: string;
};

const clip = (value: unknown, max: number) => String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);

/** Keep only safe, bounded wheel settings from a browser request. */
export function cleanWheelSettings(raw: unknown): WheelSettings | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const direction = String(source.direction ?? "").trim().slice(0, 3000);
  const choices: Record<string, string> = {};
  if (source.choices && typeof source.choices === "object") {
    for (const [key, value] of Object.entries(source.choices as Record<string, unknown>).slice(0, 30)) {
      const k = clip(key, 60), v = clip(value, 160);
      if (k && v) choices[k] = v;
    }
  }
  if (!direction && !Object.keys(choices).length) return null;
  return { direction, choices, rules_version: WRITING_RULES_VERSION };
}

/** The author's wheel guidance, in the order the bots must obey it. */
export function wheelGuidanceBlock(settings: WheelSettings | null | undefined): string {
  if (!settings) return "";
  const lines = Object.entries(settings.choices || {}).map(([k, v]) => `- ${k}: ${v}`);
  const direction = (settings.direction || "").trim();
  return [
    "THE AUTHOR'S BOT WHEEL INSTRUCTIONS FOR THIS BATCH. Obey them in this order of priority:",
    "1. The author's direction (if any). 2. The author's selected options. 3. The 20 core rules and the story so far.",
    "4. Only then your own small creative freedom, used to fill gaps without going against 1–3.",
    "Safety and the intended audience always apply.",
    direction
      ? `AUTHOR'S DIRECTION (binding outline – follow it):\n${direction}`
      : "AUTHOR'S DIRECTION: none written for this batch. Follow the selected options closely; use only a little freedom inside them.",
    ...(lines.length ? ["AUTHOR'S SELECTED OPTIONS (always follow):", ...lines] : []),
  ].join("\n");
}
