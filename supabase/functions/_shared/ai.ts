// Storyvs shared AI layer for the writing bots.
//
// The seven free bots in writers.ts do the work. Paid Gemini is the backup, and so are Cloudflare's paid writers unless
// CLOUDFLARE_PAID_PLAN is "no" (cloudflare.ts). The monthly and daily caps cover everything that costs money: when
// one is reached the bots that are still free carry on, and a batch pauses only when they are out too (D-04).
//
//   - Every call names the bot that answered, so a chapter's writer and checker are always known, and a
//     caller can keep a bot from checking its own chapter with "avoid".
//   - A bot that fails is tried once more, then the next bot takes over. "rest" remembers which bots are out
//     and until when. The caller keeps it with the batch, so the next step does not ask them again.
//   - Every paid call is reserved against the cap BEFORE it is made and recorded in ai_spend after.

import { createClient } from "npm:@supabase/supabase-js@2";
import { CLOUDFLARE_PLAN_CENTS, cloudflarePaid, cloudflarePrice, isPaidModel, PAID_THINKING_ROOM, PAID_WRITERS } from "./cloudflare.ts";
import { googleAllowed } from "./google.ts";
import { LAST_WRITERS, team, WRITERS, type Service, type Writer } from "./writers.ts";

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
/** Kept back for the paid backup, so slow free bots cannot use up all the time before it is asked. */
const BACKUP_MS = 45000;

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
  if (err?.status === 429 && /per day|daily.{0,20}quota|retry in \d+h/i.test(String(err.message || ""))) {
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

/** What a service says when a bot has had its share for the day. */
const USED_UP = /per.day|daily|\((TPD|RPD)\)|free allocation/i;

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
      // A bot that is out for the day will not answer five seconds later.
      if (n === maxAttempts || !isRetryable(e) || USED_UP.test(String((e as Error)?.message))) throw e;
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
const cloudflareOn = () => cloudflarePaid(env("CLOUDFLARE_PAID_PLAN"));
type Price = { inCents: number; outCents: number };

function priceFor(provider: string, model: string): Price {
  if (provider === "gemini") {
    const afterNewYear = new Date() >= new Date("2027-01-01T00:00:00Z");
    return afterNewYear ? { inCents: 150, outCents: 750 } : { inCents: 75, outCents: 375 };
  }
  // Counted from the first unit, so the 10,000 free units a day are overcounted rather than missed.
  if (provider === "cloudflare" && cloudflareOn()) return cloudflarePrice(model);
  // The free services cost nothing, but are recorded so volume is visible.
  return { inCents: 0, outCents: 0 };
}

/** What is left for AI each month. Cloudflare's own monthly fee comes out of the ceiling first. */
export const MONTHLY_BUDGET_CENTS = Math.max(
  0,
  Number(env("BOT_MONTHLY_BUDGET_CENTS") || 3000) - (cloudflareOn() ? CLOUDFLARE_PLAN_CENTS : 0),
);
/** Most paid AI in one UTC day, so bots that start by themselves cannot use up the month at once. */
const DAILY_BUDGET_CENTS = Number(env("BOT_DAILY_BUDGET_CENTS") || 100);
/** Days the owner gave another limit, by UTC date. It counts everything spent that day, and the month's limit still holds. */
const DAY_LIMITS: Record<string, number> = {
  "2026-12-26": 500, // To finish a whole book.
};
export const dailyBudgetCents = (): number => DAY_LIMITS[new Date(Date.now()).toISOString().slice(0, 10)] ?? DAILY_BUDGET_CENTS;

/**
 * Part of the day's money that only the Writing page's assistant may use. The bots write on their own and would
 * otherwise use all of it before the author sits down.
 */
export const ASSISTANT_SHARE_CENTS = 10;

/**
 * The most one call can cost: its question, counted generously, and every token it may write.
 * A retry inside one call does not take a second reservation.
 */
function mostItCanCost(provider: string, model: string, args: CallArgs): number {
  const p = priceFor(provider, model);
  const room = provider === "gemini" ? GEMINI_THINKING_ROOM : isPaidModel(model) ? PAID_THINKING_ROOM : 0;
  const input = (args.system.length + args.prompt.length) / 3;
  return (input * p.inCents + (args.maxTokens + room) * p.outCents) / 1_000_000;
}
let inFlightReserveCents = 0;

/** The database update that adds a function is a separate step, so its absence means "use the old way", and nothing else does. */
const notThere = (error: { code?: string; message?: string } | null) =>
  !!error && (error.code === "PGRST202" || /could not find the function/i.test(String(error.message || "")));

export async function monthSpendCents(): Promise<number> {
  const total = await admin.rpc("ai_month_spend_cents");
  if (!total.error) return Number(total.data || 0);
  if (!notThere(total.error)) throw new Error("Could not read the AI spend ledger: " + total.error.message);
  const month = new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10);
  // Supabase returns at most 1,000 rows at a time. The free calls cost nothing, so only the paid ones are read.
  const { data, error } = await admin.from("ai_spend").select("cents").gte("month_bucket", month).gt("cents", 0)
    .order("cents", { ascending: false }).limit(1000);
  if (error) throw new Error("Could not read the AI spend ledger: " + error.message);
  return (data || []).reduce((sum: number, r: { cents: unknown }) => sum + Number(r.cents || 0), 0);
}
/** Paid AI so far this UTC day, for every feature together. */
export async function todaySpendCents(): Promise<number> {
  const now = new Date(Date.now());
  const start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const { data, error } = await admin.from("ai_spend").select("cents, created_at").gte("created_at", new Date(start).toISOString()).gt("cents", 0)
    .order("cents", { ascending: false }).limit(1000);
  if (error) throw new Error("Could not read the AI spend ledger: " + error.message);
  return (data || []).reduce((sum: number, r: { cents: unknown; created_at: string }) =>
    sum + (Date.parse(r.created_at) >= start ? Number(r.cents || 0) : 0), 0);
}

/** For work that writes its own spend row first, such as covers: is what is already recorded, that row included, over a limit? */
export async function overBudget(): Promise<boolean> {
  return await monthSpendCents() > MONTHLY_BUDGET_CENTS || await todaySpendCents() > dailyBudgetCents();
}

type Reservation = { id: string | null; cents: number };

/**
 * Check this month's total plus every paid call on its way, in every worker, then reserve. The day limit is for all
 * paid AI together, and live writing has its own on top.
 * Throws BudgetExceeded when the money is not there.
 */
async function reserveBudget(cents: number, dayCap?: number, forAssistant = false): Promise<Reservation> {
  const today = await todaySpendCents();
  if (today + inFlightReserveCents + cents > dailyBudgetCents() - (forAssistant ? 0 : ASSISTANT_SHARE_CENTS)) throw new BudgetExceeded(today, true);
  const { data, error } = await admin.rpc("ai_reserve_paid", {
    p_cents: cents, p_month_cap: MONTHLY_BUDGET_CENTS, p_feature: dayCap === undefined ? "bots" : "live", p_day_cap: dayCap ?? null,
  });
  if (!error) {
    const row = Array.isArray(data) ? data[0] : data;
    if (!row?.id) throw new BudgetExceeded(Number(row?.spent || 0), row?.why === "day");
    return { id: String(row.id), cents };
  }
  if (!notThere(error)) throw new Error("Could not reserve paid AI: " + error.message);
  const spent = await monthSpendCents();
  if (spent + inFlightReserveCents + cents > MONTHLY_BUDGET_CENTS) throw new BudgetExceeded(spent);
  inFlightReserveCents += cents;
  return { id: null, cents };
}

/** Ends a reservation. With a row, what the call really cost is saved in the same step. */
async function settleBudget(held: Reservation, row?: SpendRow) {
  if (held.id === null) {
    inFlightReserveCents = Math.max(0, inFlightReserveCents - held.cents);
    if (row) await recordSpend(row);
    return;
  }
  const { error } = await admin.rpc("ai_settle_paid", {
    p_id: held.id, ...(row ? {
      p_provider: row.provider, p_model: row.model, p_function: row.function_name,
      p_input: row.input_tokens, p_output: row.output_tokens, p_cents: centsFor(row),
    } : {}),
  });
  // The reservation stays for ten minutes, so the money is never counted as free meanwhile.
  if (error) { console.error("ai_settle_paid failed:", error.message); if (row) await recordSpend(row); }
}

export class BudgetExceeded extends Error {
  spent: number;
  today: boolean;
  constructor(spent: number, today = false) {
    super(
      today ? "Today's paid AI limit is reached." : `This month's paid AI limit is reached ($${(spent / 100).toFixed(2)} of $${(MONTHLY_BUDGET_CENTS / 100).toFixed(2)}).`,
    );
    this.spent = spent;
    this.today = today;
    this.name = "BudgetExceeded";
  }
}

type SpendRow = { provider: string; model: string; function_name: string; input_tokens: number; output_tokens: number };
function centsFor(row: SpendRow): number {
  const p = priceFor(row.provider, row.model);
  return (row.input_tokens / 1_000_000) * p.inCents + (row.output_tokens / 1_000_000) * p.outCents;
}
export async function recordSpend(row: SpendRow) {
  const cents = centsFor(row);
  const { error } = await admin.from("ai_spend").insert({ ...row, cents });
  if (error) console.error("ai_spend write failed:", error.message);
  return cents;
}

// ---------------------------------------------------------------- providers

/** Where a free service is and its key, or null when its key is not set. */
function serviceAccess(service: Service): { url: string; key: string } | null {
  if (service === "groq") {
    const key = env("GROQ_API_KEY");
    return key ? { url: "https://api.groq.com/openai/v1/chat/completions", key } : null;
  }
  if (service === "openrouter") {
    const key = env("OPENROUTER_API_KEY");
    return key ? { url: "https://openrouter.ai/api/v1/chat/completions", key } : null;
  }
  // The same two secrets as the story covers.
  const key = env("CLOUDFLARE_API_TOKEN"), account = env("CLOUDFLARE_ACCOUNT_ID");
  return key && account
    ? { url: `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(account)}/ai/v1/chat/completions`, key }
    : null;
}
export const hasKey = (writer: Writer) => serviceAccess(writer.service) !== null;

/** Bots the owner has dropped. Until the table exists, none are. */
export async function droppedBots(): Promise<string[]> {
  const { data, error } = await admin.from("bot_writers").select("id").eq("dropped", true);
  if (error) console.warn("bot_writers:", error.message);
  return (data || []).map((row: { id: string }) => row.id);
}

/** Bot id to the time (ms) it may be asked again. */
export type Rest = Record<string, number>;

/** "bot" is a writer id, or "gemini:<model>" for the paid backup. */
export type AiResult = { text: string; provider: string; model: string; attempts: number; bot: string };

type CallArgs = {
  system: string;
  prompt: string;
  maxTokens: number;
  temperature?: number;
  /** The bot to ask first. */
  lead?: string;
  /** Used instead of prompt for the paid writers, who can take far more of the book at once. */
  longPrompt?: string;
  /** When the money for the day or month is used up, stop until the next day instead of letting a free bot write. */
  waitForPaid?: boolean;
  /** The paid writer the owner picked. It goes before the other one. */
  paidLead?: string;
  /** Bots that may not answer this: whoever wrote the chapter being checked. */
  avoid?: string[];
  /** Ask only this bot. For trying one out. */
  only?: string;
  /** The paid AI: "backup" (default) after the free bots, "first" before them, "only" (Gemini alone) or "never". */
  gemini?: "backup" | "first" | "only" | "never";
  /** Asked only after every other free bot. */
  last?: string;
  /** Live writing: most cents a day that its paid calls may cost. */
  paidDayCents?: number;
  /** Bots that are resting. Changed in place, so the caller can save it. */
  rest?: Rest;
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

/** Every free bot is out for a while and the paid backup may not be used. The batch waits, nothing is lost. */
export class BotsPaused extends Error {
  resumeAt: number;
  constructor(resumeAt: number, why = "the free AI is used up for now and there is no paid AI to take over.") {
    super(`Paused: ${why} Every finished chapter is saved.`);
    this.resumeAt = resumeAt;
    this.name = "BotsPaused";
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

type Reply = { text: string; usage: { input: number; output: number }; cut?: boolean };

async function callWriter(
  writer: Writer,
  { url, key }: { url: string; key: string },
  { system, prompt, maxTokens, temperature = 0.9 }: CallArgs,
  timeoutMs: number,
): Promise<Reply> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    authorization: `Bearer ${key}`,
  };
  if (writer.service === "openrouter") {
    headers["HTTP-Referer"] = "https://curtisweal-cmd.github.io/storyvs";
    headers["X-Title"] = "Storyvs";
  }
  const r = await fetchWithTimeout(url, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model: writer.model,
      messages: [
        { role: "system", content: system },
        { role: "user", content: prompt },
      ],
      // gpt-oss thinks before it writes, and that counts against the limit.
      max_tokens: maxTokens + (/gpt-oss/i.test(writer.model) ? 1500 : isPaidModel(writer.model) ? PAID_THINKING_ROOM : 0),
      temperature,
      ...(writer.extra || {}),
    }),
  }, timeoutMs);
  const data = await r.json().catch(() => ({}));
  if (!r.ok) {
    const detail = data?.error?.message || data?.errors?.[0]?.message || data?.error || "error";
    throw new ProviderHttpError(
      writer.id,
      r.status,
      (typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 300),
      parseRetryAfter(r.headers.get("retry-after")),
    );
  }
  const choice = data?.choices?.[0];
  return {
    text: String(choice?.message?.content || ""),
    usage: {
      input: Number(data?.usage?.prompt_tokens || 0),
      output: Number(data?.usage?.completion_tokens || 0),
    },
    cut: choice?.finish_reason === "length",
  };
}

async function callGemini(
  key: string,
  { system, prompt, maxTokens, temperature = 0.9 }: CallArgs,
  model: string,
  timeoutMs: number,
): Promise<Reply> {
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
    cut: candidate?.finishReason === "MAX_TOKENS",
  };
}

function clean(t: string) {
  // Thinking that was never closed means the reply ran out before the answer began.
  return t.replace(/<think>[\s\S]*?<\/think>/gi, "").replace(/<think>[\s\S]*$/i, "").trim();
}

const MINUTE = 60_000;
const nextUtcDay = () => { const d = new Date(Date.now()); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1, 0, 5); };

/** How long a bot sits out after this failure. 0 means the question was the problem, not the bot. */
function restUntil(e: unknown): number {
  const err = e as ProviderHttpError;
  const message = String(err?.message || "");
  if (err?.status === 413 || /request too large|context.{0,20}(length|window)/i.test(message)) return 0;
  // Cloudflare answers 429 with "you have used up your daily free allocation".
  if (USED_UP.test(message)) {
    return err?.retryAfterMs && err.retryAfterMs > MINUTE ? Date.now() + err.retryAfterMs : nextUtcDay();
  }
  if (err?.status === 429) return Date.now() + Math.max(MINUTE, err.retryAfterMs || 0);
  if (err?.status && RETRYABLE_STATUS.has(err.status)) return Date.now() + 2 * MINUTE;
  // A wrong key or a model that is gone will not fix itself today.
  if (err?.status) return Date.now() + 6 * 60 * MINUTE;
  return Date.now() + 5 * MINUTE;
}

/**
 * Ask the free bots in turn, then paid Gemini. The lead goes first, bots that are resting are passed over,
 * and each bot gets one more try before the next takes over. Every reply is recorded in ai_spend.
 */
export async function generate(
  args: CallArgs,
  functionName: string,
  minChars = 300,
): Promise<AiResult> {
  const deadline = Date.now() + Math.min(args.budgetMs || DEFAULT_BUDGET_MS, workerTimeLeftMs());
  const attemptMs = args.attemptMs || DEFAULT_ATTEMPT_MS;
  const rest = args.rest || {};
  const avoid = args.avoid || [];
  const mode = args.only ? "never" : args.gemini || "backup";

  // "paid" bots are the backup. "costs" is wider: on Cloudflare's paid plan its free bots are charged for too.
  type Attempt = { bot: string; provider: string; model: string; paid: boolean; costs: boolean; run: (timeoutMs: number) => Promise<Reply> };
  const promptTokens = Math.ceil((args.system.length + args.prompt.length) / 4);
  const pool = mode === "only" ? [] : args.only ? WRITERS.filter((w) => w.id === args.only) : team(await droppedBots());
  const start = Math.max(0, pool.findIndex((w) => w.id === args.lead));
  const free = [...pool.slice(start), ...pool.slice(0, start)]
    .filter((w) => !avoid.includes(w.id) && promptTokens <= w.maxPrompt)
    .sort((a, b) => Number(a.id !== args.lead && LAST_WRITERS.includes(a.id)) - Number(b.id !== args.lead && LAST_WRITERS.includes(b.id)))
    .sort((a, b) => Number(a.id === args.last) - Number(b.id === args.last))
    .flatMap((writer): Attempt[] => {
      const access = serviceAccess(writer.service);
      return access ? [{
        bot: writer.id, provider: writer.service, model: writer.model, paid: false, costs: writer.service === "cloudflare" && cloudflareOn(),
        run: (ms) => callWriter(writer, access, args, ms),
      }] : [];
    });
  const key = googleAllowed(env("GOOGLE_PAID_PLAN")) ? env("GEMINI_API_KEY") : undefined;
  const cloudflare = cloudflareOn() && mode !== "only" ? serviceAccess("cloudflare") : null;
  // A second Gemini model covers for the first when it is overloaded, and checks what the first one wrote.
  const google: Attempt[] = !key ? [] : [...new Set([
    env("GEMINI_MODEL") || env("AI_MODEL") || "gemini-3.8-flash",
    ...(env("GEMINI_FALLBACK_MODELS") || "").split(",").map((name) => name.trim()).filter(Boolean),
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
  ])].filter((model) => !avoid.includes("gemini:" + model))
    .map((model) => ({ bot: "gemini:" + model, provider: "gemini", model, paid: true, costs: true, run: (ms) => callGemini(key, args, model, ms) }));
  const paidArgs = args.longPrompt ? { ...args, prompt: args.longPrompt } : args;
  const paidTokens = Math.ceil((paidArgs.system.length + paidArgs.prompt.length) / 4);
  const paid: Attempt[] = mode === "never" ? [] : [
    ...(cloudflare ? PAID_WRITERS.filter((w) => !avoid.includes(w.id) && paidTokens <= w.maxPrompt)
      .sort((a, b) => Number(b.id === args.paidLead) - Number(a.id === args.paidLead)).map((writer) => ({
      bot: writer.id, provider: writer.service, model: writer.model, paid: true, costs: true,
      run: (ms: number) => callWriter(writer, cloudflare, paidArgs, ms),
    })) : []),
    ...google,
  ];
  const awake = free.filter((a) => args.only || !(rest[a.bot] > Date.now()));
  const attempts = mode === "first" ? [...paid, ...awake] : [...awake, ...paid];

  const freeDeadline = mode === "backup" && paid.length && deadline - Date.now() > BACKUP_MS * 2 ? deadline - BACKUP_MS : deadline;
  const errors: string[] = [];
  let capReached: BudgetExceeded | null = null;
  let unfinished: AiResult | null = null;
  let tries = 0, lastStatus: number | null = null, noMoney = 0;
  for (const a of attempts) {
    // Only the money is missing, so the chapter waits for its writer. A free bot takes over only when the writers are down.
    if (args.waitForPaid && cloudflare && !a.paid && paid.length && noMoney === paid.length) {
      throw new BotsPaused(nextUtcDay(), capReached!.today ? "today's paid AI money is used up. The bot carries on by itself tomorrow." : "this month's paid AI money is used up. The bot carries on by itself when there is money again.");
    }
    const until = a.paid ? deadline : freeDeadline;
    if (!a.paid && until < deadline && until - Date.now() < MIN_ATTEMPT_MS) continue; // On to the backup.
    if (deadline - Date.now() < MIN_ATTEMPT_MS) {
      errors.push("ran out of time");
      break;
    }
    let held: Reservation | null = null, used: SpendRow | undefined;
    if (a.costs) {
      try { held = await reserveBudget(mostItCanCost(a.provider, a.model, a.paid ? paidArgs : args), args.paidDayCents, functionName.startsWith("story-ai")); } catch (e) {
        if (!(e instanceof BudgetExceeded)) throw e;
        capReached = e;
        noMoney++;
        errors.push(e.message);
        if (!a.paid) rest[a.bot] = nextUtcDay();
        continue;
      }
    }
    let count = 0;
    try {
      const { text, usage, cut } = await retryWithBackoff(a.bot, async () => {
        count++; tries++;
        return await a.run(Math.max(1000, Math.min(attemptMs, until - Date.now())));
      }, a.paid ? MAX_PROVIDER_ATTEMPTS : 2, until);
      const row = {
        provider: a.provider, model: a.model, function_name: functionName,
        input_tokens: usage.input, output_tokens: usage.output,
      };
      if (held) used = row; else await recordSpend(row);
      const out = clean(text);
      const result: AiResult = { text: out, provider: a.provider, model: a.model, attempts: count, bot: a.bot };
      if (out.length >= minChars && !cut) return result;
      if (out.length >= minChars) {
        // It stopped mid-sentence. Another bot may finish; this is kept in case none does.
        if (!unfinished || out.length > unfinished.text.length) unfinished = result;
        errors.push(`${a.bot}: reply was cut off`);
      } else {
        errors.push(`${a.bot}: reply too short (${out.length} chars)`);
        if (!a.paid) rest[a.bot] = Date.now() + 5 * MINUTE;
      }
    } catch (e) {
      lastStatus = (e as ProviderHttpError)?.status ?? lastStatus;
      errors.push(`${a.bot}: ${(e as Error).message}`);
      // Cloudflare may still charge for an answer we stopped waiting for, so count the most it could cost.
      if (a.costs && a.provider === "cloudflare" && !(e instanceof ProviderHttpError)) {
        used = {
          provider: a.provider, model: a.model, function_name: functionName + ":no-answer",
          input_tokens: Math.ceil((args.system.length + (a.paid ? paidArgs : args).prompt.length) / 3),
          output_tokens: args.maxTokens + (a.paid ? PAID_THINKING_ROOM : 0),
        };
      }
      if (!a.paid) {
        const back = restUntil(e);
        if (back) rest[a.bot] = back;
        // Cloudflare's free amount is shared by all of its bots.
        if (back && a.provider === "cloudflare" && /free allocation|daily/i.test((e as Error).message)) {
          for (const other of WRITERS) if (other.service === "cloudflare") rest[other.id] = back;
        }
      }
    } finally {
      if (held) await settleBudget(held, used);
    }
  }
  if (unfinished) return unfinished;
  if (mode === "only") throw new ProviderUnavailable("gemini", errors.join(" | ") || "no API key configured", tries, lastStatus);
  // With no paid backup, or none left this month, the batch waits for the free bots to come back.
  if ((capReached || (!paid.length && free.length)) && !args.only) {
    const back = free.length ? Math.min(...free.map((a) => rest[a.bot] || 0)) : nextUtcDay();
    // The daily refill counts however near it is. Anything else that short is only a busy bot.
    if (back > Date.now() + 15 * MINUTE || back === nextUtcDay()) throw new BotsPaused(back);
  }
  throw new Error("All AI providers failed: " + (errors.join(" | ") || "every bot is resting or has no key"));
}
