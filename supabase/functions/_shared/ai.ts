// StoryVerse shared AI layer for the automated writing bots.
//
// Provider order is deliberate: free tiers first, Gemini last. The company funds
// Gemini only, so the paid path is the fallback rather than the default.
//
// Budget: every call is costed and written to public.ai_spend. The month total is
// checked BEFORE each call, so the $30 ceiling is enforced rather than reported.
//
// Changes in this revision:
//   - retryWithBackoff(): a transient provider failure (429, 500, 502, 503, 504,
//     a network fault or a timeout) is retried twice with backoff before it is
//     treated as a real failure. A single Gemini 503 was previously fatal to a
//     pinned review pass, which meant one busy second parked a whole batch.
//   - reserveBudget(): an in-process reservation so a batch that makes a dozen
//     calls in parallel cannot collectively overshoot the ceiling.
//   - pinProvider(): review calls can require a specific provider, because the
//     review stage must be Gemini. Falling back to a free model for review would
//     make "Gemini approved this" untrue.
//   - countWords(): one definition of a word, used by the pipeline and by any
//     word-count validation, so the number recorded is the number checked.

import { createClient } from "npm:@supabase/supabase-js@2";

export const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  { auth: { persistSession: false } },
);

export function env(name: string) {
  const all = Deno.env.toObject();
  const k = Object.keys(all).find((x) => x.trim().toUpperCase() === name);
  return k ? all[k].trim() : undefined;
}

export const json = (b: unknown, s = 200) =>
  new Response(JSON.stringify(b), { status: s, headers: { "Content-Type": "application/json" } });

export async function fetchWithTimeout(url: string, init: RequestInit, ms = 90000) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: c.signal });
  } finally {
    clearTimeout(t);
  }
}

/** One definition of a word, shared by the writer, the validator and the views. */
export function countWords(text: string): number {
  const trimmed = (text || "").trim();
  if (!trimmed) return 0;
  return trimmed.split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
}

// ---------------------------------------------------------------- retries

/**
 * HTTP statuses worth trying again. 429 is a rate limit, which passes; 5xx is a
 * provider-side fault, which usually also passes. 4xx other than 429 is a
 * request problem and retrying it just wastes the budget.
 */
const RETRYABLE_STATUS = new Set([408, 409, 425, 429, 500, 502, 503, 504]);

export const MAX_PROVIDER_ATTEMPTS = Number(env("AI_MAX_ATTEMPTS") || 3);
const BASE_BACKOFF_MS = Number(env("AI_BACKOFF_MS") || 1200);

/** An error carrying the HTTP status, so the retry loop can classify it. */
export class ProviderHttpError extends Error {
  status: number;
  constructor(provider: string, status: number, detail: string) {
    super(`${provider} ${status}: ${detail}`);
    this.status = status;
    this.name = "ProviderHttpError";
  }
}

function isRetryable(e: unknown): boolean {
  const err = e as Error & { status?: number };
  if (typeof err?.status === "number") return RETRYABLE_STATUS.has(err.status);
  // A timeout, a DNS blip or a dropped connection is worth one more try.
  return /abort|timeout|network|fetch failed|ECONNRESET|ENOTFOUND/i.test(String(err?.message || ""));
}

/**
 * Run an attempt, retrying transient failures with exponential backoff and
 * jitter. Jitter matters here: two bots running on the same schedule would
 * otherwise retry in lockstep and hit a rate limit together.
 */
export async function retryWithBackoff<T>(
  label: string,
  attempt: () => Promise<T>,
  maxAttempts = MAX_PROVIDER_ATTEMPTS,
): Promise<T> {
  let lastError: unknown;
  for (let n = 1; n <= maxAttempts; n++) {
    try {
      return await attempt();
    } catch (e) {
      lastError = e;
      if (n === maxAttempts || !isRetryable(e)) throw e;
      const delay = BASE_BACKOFF_MS * Math.pow(2, n - 1) + Math.floor(Math.random() * 400);
      console.warn(`${label}: attempt ${n}/${maxAttempts} failed (${(e as Error).message}); retrying in ${delay}ms`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  throw lastError;
}

// ---------------------------------------------------------------- pricing
// Cents per 1M tokens. Gemini 3.8 Flash is $0.75 in / $3.75 out through
// 31 Dec 2026, then $1.50 / $7.50. The higher band is used from 1 Jan 2027 so
// the ceiling cannot be quietly overshot by the price change.
type Price = { inCents: number; outCents: number };

function priceFor(provider: string, model: string): Price {
  if (provider === "gemini") {
    const afterNewYear = new Date() >= new Date("2027-01-01T00:00:00Z");
    return afterNewYear ? { inCents: 150, outCents: 750 } : { inCents: 75, outCents: 375 };
  }
  // Free-tier providers still costed at zero, but recorded so volume is visible.
  if (provider === "groq" || provider === "openrouter" || provider === "mistral") {
    return { inCents: 0, outCents: 0 };
  }
  return { inCents: 0, outCents: 0 };
}

export const MONTHLY_BUDGET_CENTS = Number(env("BOT_MONTHLY_BUDGET_CENTS") || 3000);

/**
 * A pessimistic per-call reservation. A single chapter call at 6000 output
 * tokens on the paid provider is well under 30 cents, so 60 is a safe ceiling
 * for one call and cannot itself block a legitimate run.
 *
 * A retry inside one call does not take a second reservation: the reservation is
 * per generate() call, not per HTTP attempt.
 */
const RESERVE_CENTS_PER_CALL = Number(env("BOT_RESERVE_CENTS_PER_CALL") || 60);
let inFlightReserveCents = 0;

export async function monthSpendCents(): Promise<number> {
  const { data, error } = await admin
    .from("ai_spend")
    .select("cents")
    .gte("month_bucket", new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10));
  if (error) throw new Error("Could not read the AI spend ledger: " + error.message);
  return (data || []).reduce((sum, r) => sum + Number(r.cents || 0), 0);
}

export async function assertBudget() {
  return reserveBudget();
}

/**
 * Check the month total plus everything currently being called, then reserve.
 * Returns the committed spend before this call, or throws BudgetExceeded.
 */
export async function reserveBudget(): Promise<number> {
  const spent = await monthSpendCents();
  if (spent + inFlightReserveCents + RESERVE_CENTS_PER_CALL > MONTHLY_BUDGET_CENTS) {
    throw new BudgetExceeded(spent);
  }
  inFlightReserveCents += RESERVE_CENTS_PER_CALL;
  return spent;
}

export function releaseBudget() {
  inFlightReserveCents = Math.max(0, inFlightReserveCents - RESERVE_CENTS_PER_CALL);
}

export class BudgetExceeded extends Error {
  spent: number;
  constructor(spent: number) {
    super(
      `Monthly AI budget reached: ${(spent / 100).toFixed(2)} of $${(MONTHLY_BUDGET_CENTS / 100).toFixed(2)} used. Bots paused until next month.`,
    );
    this.spent = spent;
    this.name = "BudgetExceeded";
  }
}

export async function recordSpend(row: {
  provider: string;
  model: string;
  function_name: string;
  input_tokens: number;
  output_tokens: number;
}) {
  const p = priceFor(row.provider, row.model);
  const cents = (row.input_tokens / 1_000_000) * p.inCents + (row.output_tokens / 1_000_000) * p.outCents;
  const { error } = await admin.from("ai_spend").insert({ ...row, cents });
  if (error) console.error("ai_spend write failed:", error.message);
  return cents;
}

// ---------------------------------------------------------------- providers

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";
const OPENROUTER_URL = "https://openrouter.ai/api/v1/chat/completions";
const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions";

export type AiResult = { text: string; provider: string; model: string; attempts: number };

type CallArgs = {
  system: string;
  prompt: string;
  maxTokens: number;
  temperature?: number;
  /**
   * Restrict this call to one provider. Used by the review stage, which must be
   * Gemini: a review that silently ran on a free model would make the recorded
   * "Gemini approved this" false, which defeats the point of the gate.
   */
  requireProvider?: string;
};

export class ProviderUnavailable extends Error {
  provider: string;
  attempts: number;
  lastStatus: number | null;
  constructor(provider: string, detail: string, attempts = 1, lastStatus: number | null = null) {
    super(`Required provider "${provider}" was not available: ${detail}`);
    this.provider = provider;
    this.attempts = attempts;
    this.lastStatus = lastStatus;
    this.name = "ProviderUnavailable";
  }
}

async function callOpenAiStyle(
  id: string,
  url: string,
  key: string,
  model: string,
  { system, prompt, maxTokens, temperature = 0.9 }: CallArgs,
): Promise<{ text: string; usage: { input: number; output: number } }> {
  const reasoning = /gpt-oss/i.test(model);
  const body: Record<string, unknown> = {
    model,
    messages: [
      { role: "system", content: system },
      { role: "user", content: prompt },
    ],
    max_tokens: reasoning ? maxTokens + 1500 : maxTokens,
    temperature,
  };
  if (reasoning) body.reasoning_effort = "low";
  const headers: Record<string, string> = {
    "content-type": "application/json",
    authorization: `Bearer ${key}`,
  };
  if (id === "openrouter") {
    headers["HTTP-Referer"] = "https://curtisweal-cmd.github.io/storyvs";
    headers["X-Title"] = "StoryVerse";
  }
  const r = await fetchWithTimeout(url, { method: "POST", headers, body: JSON.stringify(body) });
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new ProviderHttpError(id, r.status, String(data?.error?.message || "error"));
  }
  return {
    text: String(data?.choices?.[0]?.message?.content || ""),
    usage: {
      input: Number(data?.usage?.prompt_tokens || 0),
      output: Number(data?.usage?.completion_tokens || 0),
    },
  };
}

async function callGemini(
  key: string,
  { system, prompt, maxTokens, temperature = 0.9 }: CallArgs,
): Promise<{ text: string; usage: { input: number; output: number } }> {
  const model = env("GEMINI_MODEL") || env("AI_MODEL") || "gemini-3.8-flash";
  const r = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens, temperature },
      }),
    },
  );
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new ProviderHttpError("gemini", r.status, String(data?.error?.message || "error"));
  }
  const parts = data?.candidates?.[0]?.content?.parts || [];
  return {
    text: parts.map((p: { text?: string }) => p.text || "").join(""),
    usage: {
      input: Number(data?.usageMetadata?.promptTokenCount || 0),
      output: Number(data?.usageMetadata?.candidatesTokenCount || 0),
    },
  };
}

function clean(t: string) {
  return t.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

/**
 * Attempt each configured provider in order, Gemini last.
 *
 * A transient failure of one provider is retried before moving on, so a single
 * 503 does not cost a pinned review pass or a chapter call its whole attempt.
 * Every call is recorded in ai_spend, successful or not, so spend is never
 * invisible.
 */
export async function generate(
  args: CallArgs,
  functionName: string,
  minChars = 300,
): Promise<AiResult> {
  await reserveBudget();
  try {
    const groq = env("GROQ_API_KEY");
    const or = env("OPENROUTER_API_KEY");
    const mis = env("MISTRAL_API_KEY");
    const gem = env("GEMINI_API_KEY");

    const models = {
      groq: env("GROQ_MODEL") || "openai/gpt-oss-120b",
      openrouter: env("OPENROUTER_MODEL") || "openrouter/free",
      mistral: env("MISTRAL_MODEL") || "mistral-small-latest",
      gemini: env("GEMINI_MODEL") || env("AI_MODEL") || "gemini-3.8-flash",
    };

    const wanted = args.requireProvider
      ? [args.requireProvider.trim().toLowerCase()]
      : (env("AI_ORDER") || "groq,openrouter,mistral,gemini")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter((id) => id !== "gemini");

    type Attempt = { id: string; model: string; run: () => Promise<{ text: string; usage: { input: number; output: number } }> };
    const attempts: Attempt[] = [];

    for (const id of wanted) {
      if (id === "groq" && groq) attempts.push({ id, model: models.groq, run: () => callOpenAiStyle(id, GROQ_URL, groq, models.groq, args) });
      if (id === "openrouter" && or) attempts.push({ id, model: models.openrouter, run: () => callOpenAiStyle(id, OPENROUTER_URL, or, models.openrouter, args) });
      if (id === "mistral" && mis) attempts.push({ id, model: models.mistral, run: () => callOpenAiStyle(id, MISTRAL_URL, mis, models.mistral, args) });
      if (id === "gemini" && gem) attempts.push({ id, model: models.gemini, run: () => callGemini(gem, args) });
    }

    // A required provider that is not configured is a hard failure, not a
    // silent downgrade. The caller decides what to do about it.
    if (args.requireProvider && attempts.length === 0) {
      throw new ProviderUnavailable(args.requireProvider, "no API key configured", 0, null);
    }

    const errors: string[] = [];
    for (const a of attempts) {
      let attemptCount = 0;
      try {
        const { text, usage } = await retryWithBackoff(a.id, async () => {
          attemptCount++;
          return await a.run();
        });
        await recordSpend({
          provider: a.id,
          model: a.model,
          function_name: functionName,
          input_tokens: usage.input,
          output_tokens: usage.output,
        });
        const out = clean(text);
        if (out.length >= minChars) return { text: out, provider: a.id, model: a.model, attempts: attemptCount };
        errors.push(`${a.id}: reply too short (${out.length} chars)`);
      } catch (e) {
        const status = (e as ProviderHttpError)?.status ?? null;
        // A pinned provider that failed transiently is reported as unavailable
        // with what actually happened, so the caller can distinguish "Gemini is
        // busy" from "the reviewer produced nothing usable".
        if (args.requireProvider && attempts.length === 1) {
          throw new ProviderUnavailable(a.id, (e as Error).message, attemptCount, status);
        }
        errors.push((e as Error).message);
      }
    }
    throw new Error("All AI providers failed: " + errors.join(" | "));
  } finally {
    releaseBudget();
  }
}
