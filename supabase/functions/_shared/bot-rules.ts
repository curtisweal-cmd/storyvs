// The owner's own rules for the bots, set in the Control Matrix. One row, read by every step, so a change counts from the next step on.
// Each rule here does something. A setting no bot can follow does not belong in this list.

/** Decided by Curtis on 29 December 2026: the bots write 8 chapters, then stop until he has read them and said yes. */
export const RELAY_CHAPTERS = 8;

export type BotRules = { words: number; pov: string; language: string; quotes: string; new_names: boolean };
export const RULE_OPTIONS = {
  words: [3000, 3500, 4000],
  pov: ["book", "first", "limited", "omniscient"],
  language: ["standard", "clean"],
  quotes: ["asis", "curly", "straight"],
} as const;
export const USUAL_RULES: BotRules = { words: 3500, pov: "book", language: "standard", quotes: "asis", new_names: true };

export function cleanRules(raw: unknown): BotRules {
  const from = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const one = <T>(list: readonly T[], value: unknown, usual: T) => (list as readonly unknown[]).includes(value) ? value as T : usual;
  return {
    words: one<number>(RULE_OPTIONS.words, Number(from.words), USUAL_RULES.words),
    pov: one<string>(RULE_OPTIONS.pov, from.pov, USUAL_RULES.pov),
    language: one<string>(RULE_OPTIONS.language, from.language, USUAL_RULES.language),
    quotes: one<string>(RULE_OPTIONS.quotes, from.quotes, USUAL_RULES.quotes),
    new_names: from.new_names !== false,
  };
}

// deno-lint-ignore no-explicit-any
type Db = any;
/** The rules now. When they can't be read the bots go by the usual ones and carry on. */
export async function readRules(db: Db): Promise<BotRules> {
  const { data, error } = await db.from("bot_rules").select("rules").eq("rule_set", "owner").maybeSingle();
  if (error) console.warn("bot_rules:", error.message);
  return cleanRules(data?.rules);
}
export async function saveRules(db: Db, raw: unknown): Promise<BotRules> {
  const rules = cleanRules(raw);
  const { error } = await db.from("bot_rules").upsert({ rule_set: "owner", rules, updated_at: new Date().toISOString() });
  if (error) throw new Error("Your rules were not saved: " + error.message);
  return rules;
}

/** Goes with every plan, chapter and check. "" when there is nothing to add. */
export function rulesNote(rules: BotRules): string {
  return rules.language === "clean"
    ? "THE OWNER'S LANGUAGE RULE: no swearing, slurs or crude words, in speech or narration. Show anger through what people do and say plainly. A checker must report any breach as blocking."
    : "";
}

/** For the plan of a new book only. A book already begun keeps its own point of view and its own people. */
export function newBookNote(rules: BotRules, usedNames: string[] = []): string {
  const pov = { first: "First person", limited: "Third person limited", omniscient: "Third person omniscient" }[rules.pov];
  return [
    pov ? `Point of view: ${pov}. Set pov to exactly that.` : "",
    rules.new_names && usedNames.length ? `Every character needs a new name. These are taken by other books, so use none of them, first name or last: ${usedNames.join(", ")}.` : "",
  ].filter(Boolean).join("\n");
}

/** The names of the people in other books, without repeats. */
export function namesIn(lists: unknown[], most = 120): string[] {
  const names = lists.flatMap((list) => Array.isArray(list) ? list : []).map((person) => String((person as Record<string, unknown> | null)?.name || "").trim().slice(0, 40)).filter(Boolean);
  return [...new Set(names)].slice(0, most);
}

export function withQuotes(text: string, style: string): string {
  if (style === "straight") return text.replace(/[“”]/g, '"').replace(/[‘’]/g, "'");
  if (style !== "curly") return text;
  return text.replace(/(^|[\s([{—–‘“])"/gm, "$1“").replace(/"/g, "”").replace(/(^|[\s([{—–“])'(?=\S)/gm, "$1‘").replace(/'/g, "’");
}
