// Chapter Length & Form config loader (handoff v2, adapted for Supabase Edge Functions / Deno).
// Changes from the handoff text, and nothing else:
//  - Imports use Deno specifiers (npm:ajv, JSON import attribute). This repo has no src/ or
//    Node build; the bots run as Deno Edge Functions.
//  - Fixed a string-quoting syntax error in the hard_gates registry message.
//  - semanticCheck is exported so the invariants can be unit-tested without Ajv.
// The numbers live in the config file, never here. See CHAPTER-LENGTH-CONFIG.md.

import Ajv2020 from "npm:ajv@8.17.1/dist/2020.js";
import type { ValidateFunction } from "npm:ajv@8.17.1";
import schema from "./chapter-length.config.schema.json" with { type: "json" };

export type RuleClass = "hard_gate" | "soft_signal" | "display" | "hard_gate_on_complete";
export type ChapterClass = "soft_signal" | "display";

export interface Range { min: number; max: number }
export interface Form {
  total: Range;
  chapters: { allowed: boolean; usually?: boolean; optional?: boolean };
  chapter: Range;
  target?: number;
  source: string;
}
export interface Genre {
  chapter_min: number; chapter_max: number;
  chapters_min: number; chapters_max: number;
  seed_words?: number; seed_chapters?: number;
  source: string;
}
export interface Signal {
  class: RuleClass; rule?: string;
  factor?: number; count?: number; threshold?: number;
  [k: string]: unknown;
}
export interface Placeholder {
  pattern: string; warn_ratio?: number; unit?: string;
  blocks_complete?: boolean; count_separately?: boolean;
  count?: boolean; class?: RuleClass;
}
// Optional block. The shipped values come from the locked spec: see CHAPTER-LENGTH-CONFIG.md.
export interface BotProduction {
  target_words?: number;
  accept_min?: number;
  accept_max?: number;
  max_rewrite_attempts?: number;
  on_short?: "rewrite_then_warn" | "warn" | "fail";
  on_long?: "warn" | "trim" | "fail";
  source?: string;
}
export interface ChapterLengthConfig {
  meta: { version: number; manuscript_page_words: 250; store_unit: "words" };
  forms: Record<string, Form>;
  form_gap?: Record<string, { low: number; high: number; behaviour: string }>;
  chapter: { floor_words: number; class: ChapterClass };
  genres: Record<string, Genre>;
  signals: Record<string, Signal>;
  placeholders: Record<string, Placeholder>;
  hard_gates: string[];
  counting: {
    include: string[]; exclude: string[];
    hyphenated?: "single_word" | "two_words";
    numerals?: "as_written" | "normalised";
    brackets?: "as_written" | "excluded" | "inner_only";
    record_method: boolean;
  };
  display: {
    manuscript_page: 250;
    ebook: { unit: "location"; page_count: "forbidden" };
    [k: string]: unknown;
  };
  bot_production?: BotProduction;
}

export interface LoadOptions {
  knownHardGateIds?: ReadonlySet<string>;
}

let cached: ChapterLengthConfig | null = null;

export function loadChapterLengthConfig(raw: unknown, opts: LoadOptions = {}): ChapterLengthConfig {
  const ajv = new Ajv2020({ allErrors: true, strict: false });
  const validate: ValidateFunction = ajv.compile(schema);
  if (!validate(raw)) {
    throw new ConfigError("schema", validate.errors ?? []);
  }
  const cfg = raw as ChapterLengthConfig;
  const errors = semanticCheck(cfg, opts);
  if (errors.length) throw new ConfigError("semantic", errors);
  cached = deepFreeze(cfg);
  return cached;
}

export function getConfig(source?: unknown, opts: LoadOptions = {}): ChapterLengthConfig {
  if (cached) return cached;
  if (source === undefined) throw new ConfigError("missing", ["no config source and no cached config"]);
  return loadChapterLengthConfig(source, opts);
}

export function semanticCheck(c: ChapterLengthConfig, opts: LoadOptions = {}): string[] {
  const e: string[] = [];

  for (const [name, f] of Object.entries(c.forms)) {
    if (f.total.min > f.total.max) e.push("forms." + name + ": total.min > total.max");
    if (f.chapter.min > f.chapter.max) e.push("forms." + name + ": chapter.min > chapter.max");
    if (f.chapter.max > f.total.max) e.push("forms." + name + ": chapter.max > total.max");
    if (f.target !== undefined && (f.target < f.chapter.min || f.target > f.chapter.max)) {
      e.push("forms." + name + ": target outside chapter range");
    }
    if (!f.chapters.allowed) {
      if (f.chapter.max !== 0) e.push("forms." + name + ": chapters.allowed=false but chapter.max !== 0");
      if (f.chapter.min !== 0) e.push("forms." + name + ": chapters.allowed=false but chapter.min !== 0");
    } else if (f.chapter.max === 0) {
      e.push("forms." + name + ": chapters.allowed=true but chapter.max === 0");
    }
  }

  for (const [name, g] of Object.entries(c.genres)) {
    if (g.chapter_min > g.chapter_max) e.push("genres." + name + ": chapter_min > chapter_max");
    if (g.chapters_min > g.chapters_max) e.push("genres." + name + ": chapters_min > chapters_max");
    if (g.seed_words !== undefined && (g.seed_words < g.chapter_min || g.seed_words > g.chapter_max)) {
      e.push("genres." + name + ": seed_words outside chapter_min..chapter_max");
    }
    if (g.seed_chapters !== undefined && (g.seed_chapters < g.chapters_min || g.seed_chapters > g.chapters_max)) {
      e.push("genres." + name + ": seed_chapters outside chapters_min..chapters_max");
    }
  }

  const forms = Object.values(c.forms);
  for (const [key, gap] of Object.entries(c.form_gap ?? {})) {
    if (gap.low >= gap.high) e.push("form_gap." + key + ": low >= high");
    if (!forms.some((f) => f.total.max === gap.low)) {
      e.push("form_gap." + key + ": low " + gap.low + " does not match any form total.max");
    }
    if (!forms.some((f) => f.total.min === gap.high)) {
      e.push("form_gap." + key + ": high " + gap.high + " does not match any form total.min");
    }
  }

  const b = c.bot_production;
  if (b) {
    if (b.accept_min !== undefined && b.accept_max !== undefined && b.accept_min > b.accept_max) {
      e.push("bot_production: accept_min > accept_max");
    }
    if (b.target_words !== undefined && ((b.accept_min !== undefined && b.target_words < b.accept_min)
        || (b.accept_max !== undefined && b.target_words > b.accept_max))) {
      e.push("bot_production: target_words outside accept_min..accept_max");
    }
  }

  // Skipped when no registry is passed: that is a wiring gap, not a pass.
  if (opts.knownHardGateIds) {
    for (const id of c.hard_gates) {
      if (!opts.knownHardGateIds.has(id)) e.push('hard_gates: unknown rule id "' + id + '"');
    }
  }

  return e;
}

function deepFreeze<T>(o: T): T {
  Object.values(o as object).forEach((v) => v && typeof v === "object" && deepFreeze(v));
  return Object.freeze(o);
}

export class ConfigError extends Error {
  kind: "schema" | "semantic" | "missing";
  details: unknown;
  constructor(kind: "schema" | "semantic" | "missing", details: unknown) {
    super("chapter-length config " + kind + " error");
    this.name = "ConfigError";
    this.kind = kind;
    this.details = details;
  }
}
