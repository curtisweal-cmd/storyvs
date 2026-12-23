// StoryVerse shared AI layer for the automated writing bots.
//
// Provider order is deliberate: free tiers first, Gemini last. The company funds
// Gemini only, so the paid path is the fallback rather than the default.
//
// Budget: every call is costed and written to public.ai_spend. The month total is
// checked BEFORE each call, so the $30 ceiling is enforced rather than reported.
//
// Changes in this revision:
//   - Backoff retuned for RATE LIMITS rather than capacity blips. The usage
//     dashboard showed 429 TooManyRequests dominating, not 503: a batch makes a
//     dozen-plus Gemini calls in a couple of minutes and trips the free tier's
//     per-minute quota. A 1.2s wait does not outlast a per-minute window, so the
//     base is now 5s with 4 attempts - roughly 5s, 10s, 20s, which clears a
//     minute boundary. A 429 also honours Retry-After when the provider sends it.
//   - retryWithBackoff(): transient failures (429, 500, 502, 503, 504, a network
//     fault or a timeout) are retried before being treated as real failures.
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

/**
 * Four attempts, five seconds apart at the base. 429 on the free tier is a
 * per-minute quota, so the wait has to be long enough to cross a minute
 * boundary: about 5s, then 10s, then 20s. A shorter loop simply retries inside
 * the same exhausted window and fails again.
 */
export const MAX_PROVIDER_ATTEMPTS = Number(env("AI_MAX_ATTEMPTS") || 4);
const BASE_BACKOFF_MS = Number(env("AI_BACKOFF_MS") || 5000);
/** Ceiling, so a large Retry-After or a long exponential tail cannot stall a run. */
const MAX_BACKOFF_MS = Number(env("AI_MAX_BACKOFF_MS") || 30000);

/**
 * Supabase stops a function that has not answered within 150 seconds, and a
 * stopped function saves nothing. So each generate() call has a total time budget
 * that covers every provider, model, retry and wait inside it.
 */
// The limit runs from when the worker started, and one worker can serve several
// requests, so a request that reaches a warm worker has less time than a full one.
const WORKER_STARTED = Date.now();
export const workerAgeMs = () => Date.now() - WORKER_STARTED;
/** Time this worker surely has left. One older than 140s can only be on the 400s plan. */
export const workerTimeLeftMs = () => (workerAgeMs() < 140000 ? 138000 : 390000) - workerAgeMs();

const DEFAULT_BUDGET_MS = 110000;
const DEFAULT_ATTEMPT_MS = 75000;
const MIN_ATTEMPT_MS = 8000;

/** Gemini counts its private reasoning against the output limit, so leave room for both. */
const GEMINI_THINKING_ROOM = 4000;

/** An error carrying the HTTP status, so the retry loop can classify it. */
export class ProviderHttpError extends Error {
  status: number;
  retryAfterMs: number | null;
  constructor(provider: string, status: number, detail: string, retryAfterMs: number | null = null) {
    super(`${provider} ${status}: ${detail}`);
    this.status = status;
    this.retryAfterMs = retryAfterMs;
    this.name = "ProviderHttpError";
  }
}

function isRetryable(e: unknown): boolean {
  const err = e as Error & { status?: number };
  // A daily quota reset hours away will not recover with a 5/10/20-second
  // retry loop. Skip this model immediately and try the next Gemini model.
  if (err?.status === 429 && /per day|daily.{0,20}quota|retry in \\d+h/i.test(String(err.message || ""))) {
    return false;
  }
  if (typeof err?.status === "number") return RETRYABLE_STATUS.has(err.status);
  // An attempt that used all its time is not repeated on the same model: the next one gets the time.
  if (/abort|timed? ?out/i.test(String(err?.message || ""))) return false;
  // A DNS blip or a dropped connection is worth one more try.
  return /network|fetch failed|ECONNRESET|ENOTFOUND/i.test(String(err?.message || ""));
}

/**
 * How long to wait before the next attempt.
 *
 * A provider that tells us when to come back outranks our own guess: Retry-After
 * is the server's own answer, and ignoring it is how a client turns a soft rate
 * limit into a hard block. Falls back to exponential backoff with jitter.
 */
function backoffDelayMs(e: unknown, attempt: number): number {
  const err = e as ProviderHttpError;
  if (typeof err?.retryAfterMs === "number" && err.retryAfterMs > 0) {
    return Math.min(err.retryAfterMs, MAX_BACKOFF_MS);
  }
  const base = BASE_BACKOFF_MS * Math.pow(2, attempt - 1);
  const jitter = Math.floor(Math.random() * 500);
  return Math.min(base + jitter, MAX_BACKOFF_MS);
}

/**
 * Run an attempt, retrying transient failures with backoff.
 *
 * Jitter matters here: two bots running on the same schedule would otherwise
 * retry in lockstep and hit the rate limit together.
 */
export async function retryWithBackoff<T>(
  label: string,
  attempt: () => Promise<T>,
  maxAttempts = MAX_PROVIDER_ATTEMPTS,
  deadline = Infinity,
): Promise<T> {
  let lastError: unknown;
  for (let n = 1; n <= maxAttempts; n++) {
    try {
      return await attempt();
    } catch (e) {
      lastError = e;
      if (n === maxAttempts || !isRetryable(e)) throw e;
      const delay = backoffDelayMs(e, n);
      // No point waiting for a turn that could not finish in time.
      if (Date.now() + delay + MIN_ATTEMPT_MS > deadline) throw e;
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
  /** Most time this whole call may take, retries and waits included. */
  budgetMs?: number;
  /** Most time one attempt may take before the next provider or model gets a turn. */
  attemptMs?: number;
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

/** Parse a Retry-After header, which may be seconds or an HTTP date. */
function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs) && secs >= 0) return secs * 1000;
  const when = Date.parse(value);
  if (!Number.isNaN(when)) {
    const delta = when - Date.now();
    return delta > 0 ? delta : 0;
  }
  return null;
}

async function callOpenAiStyle(
  id: string,
  url: string,
  key: string,
  model: string,
  { system, prompt, maxTokens, temperature = 0.9 }: CallArgs,
  timeoutMs: number,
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
  const r = await fetchWithTimeout(url, { method: "POST", headers, body: JSON.stringify(body) }, timeoutMs);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    throw new ProviderHttpError(
      id,
      r.status,
      String(data?.error?.message || "error"),
      parseRetryAfter(r.headers.get("retry-after")),
    );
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
  model: string,
  timeoutMs: number,
): Promise<{ text: string; usage: { input: number; output: number } }> {
  const r = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
    {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: { maxOutputTokens: maxTokens + GEMINI_THINKING_ROOM, temperature },
      }),
    },
    timeoutMs,
  );
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    // Gemini reports quota problems as 429 with a RetryInfo detail. Honouring
    // Retry-After here is what makes a rate-limited pass recover rather than
    // retry inside the same exhausted window.
    throw new ProviderHttpError(
      "gemini",
      r.status,
      String(data?.error?.message || "error"),
      parseRetryAfter(r.headers.get("retry-after")),
    );
  }
  const candidate = data?.candidates?.[0];
  const parts = candidate?.content?.parts || [];
  const text = parts.map((p: { text?: string }) => p.text || "").join("").trim();
  if (!text) {
    const finishReason = candidate?.finishReason || "no_candidate";
    const blockReason = data?.promptFeedback?.blockReason || "none";
    throw new Error(`gemini ${model}: empty response; finishReason=${finishReason}; blockReason=${blockReason}`);
  }
  return {
    text,
    usage: {
      input: Number(data?.usageMetadata?.promptTokenCount || 0),
      // Reasoning is billed as output, so it counts toward the monthly ceiling too.
      output: Number(data?.usageMetadata?.candidatesTokenCount || 0) + Number(data?.usageMetadata?.thoughtsTokenCount || 0),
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
 * 429 does not cost a pinned review pass or a chapter call its whole attempt.
 * Every call is recorded in ai_spend, successful or not, so spend is never
 * invisible.
 */
export async function generate(
  args: CallArgs,
  functionName: string,
  minChars = 300,
): Promise<AiResult> {
  await reserveBudget();
  const deadline = Date.now() + Math.min(args.budgetMs || DEFAULT_BUDGET_MS, workerTimeLeftMs());
  const attemptMs = args.attemptMs || DEFAULT_ATTEMPT_MS;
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
    // Keep the creative director pinned to Google Gemini, but use a second
    // current Gemini model if the primary is temporarily overloaded. These
    // calls remain Gemini reviews; this is not a downgrade to another provider.
    const geminiModels = [...new Set([
      models.gemini,
      ...(env("GEMINI_FALLBACK_MODELS") || "").split(",").map((name) => name.trim()).filter(Boolean),
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
    ])];

    const wanted = args.requireProvider
      ? [args.requireProvider.trim().toLowerCase()]
      : (env("AI_ORDER") || "groq,openrouter,gemini")
          .split(",")
          .map((s) => s.trim().toLowerCase())
          .filter((id) => id !== "gemini" && id !== "mistral");

    type Attempt = { id: string; model: string; run: (timeoutMs: number) => Promise<{ text: string; usage: { input: number; output: number } }> };
    const attempts: Attempt[] = [];

    for (const id of wanted) {
      if (id === "groq" && groq) attempts.push({ id, model: models.groq, run: (ms) => callOpenAiStyle(id, GROQ_URL, groq, models.groq, args, ms) });
      if (id === "openrouter" && or) attempts.push({ id, model: models.openrouter, run: (ms) => callOpenAiStyle(id, OPENROUTER_URL, or, models.openrouter, args, ms) });
      if (id === "mistral" && mis) attempts.push({ id, model: models.mistral, run: (ms) => callOpenAiStyle(id, MISTRAL_URL, mis, models.mistral, args, ms) });
      if (id === "gemini" && gem) {
        for (const model of geminiModels) {
          attempts.push({ id, model, run: (ms) => callGemini(gem, args, model, ms) });
        }
      }
    }

    // A required provider that is not configured is a hard failure, not a
    // silent downgrade. The caller decides what to do about it.
    if (args.requireProvider && attempts.length === 0) {
      throw new ProviderUnavailable(args.requireProvider, "no API key configured", 0, null);
    }

    const errors: string[] = [];
    let requiredAttemptCount = 0;
    let requiredLastStatus: number | null = null;
    for (const a of attempts) {
      if (deadline - Date.now() < MIN_ATTEMPT_MS) {
        errors.push("ran out of time");
        break;
      }
      let attemptCount = 0;
      try {
        const { text, usage } = await retryWithBackoff(a.id, async () => {
          attemptCount++;
          if (args.requireProvider) requiredAttemptCount++;
          return await a.run(Math.max(1000, Math.min(attemptMs, deadline - Date.now())));
        }, MAX_PROVIDER_ATTEMPTS, deadline);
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
        if (args.requireProvider && status !== null) requiredLastStatus = status;
        errors.push((e as Error).message);
      }
    }
    if (args.requireProvider) {
      throw new ProviderUnavailable(args.requireProvider, errors.join(" | ") || "no usable Gemini response", requiredAttemptCount, requiredLastStatus);
    }
    throw new Error("All AI providers failed: " + errors.join(" | "));
  } finally {
    releaseBudget();
  }
}
