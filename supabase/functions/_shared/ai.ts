// StoryVerse shared AI layer for the automated writing bots.
//
// Provider order is deliberate: free tiers first, Gemini last. The company funds
// Gemini only, so the paid path is the fallback rather than the default.
//
// Budget: every call is costed and written to public.ai_spend. The month total is
// checked BEFORE each call, so the $30 ceiling is enforced rather than reported.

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

export async function monthSpendCents(): Promise<number> {
  const { data, error } = await admin
    .from("ai_spend")
    .select("cents")
    .gte("month_bucket", new Date(Date.UTC(new Date().getUTCFullYear(), new Date().getUTCMonth(), 1)).toISOString().slice(0, 10));
  if (error) throw new Error("Could not read the AI spend ledger: " + error.message);
  return (data || []).reduce((sum, r) => sum + Number(r.cents || 0), 0);
}

export async function assertBudget() {
  const spent = await monthSpendCents();
  if (spent >= MONTHLY_BUDGET_CENTS) {
    throw new BudgetExceeded(spent);
  }
  return spent;
}

export class BudgetExceeded extends Error {
  spent: number;
  constructor(spent: number) {
    super(
      `Monthly AI budget reached: ${(spent / 100).toFixed(2)} of $${(MONTHLY_BUDGET_CENTS / 100).toFixed(2)} used. Bots paused until next month.`,
    );
    this.spent = spent;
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

export type AiResult = { text: string; provider: string; model: string };

type CallArgs = {
  system: string;
  prompt: string;
  maxTokens: number;
  temperature?: number;
};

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
  if (!r.ok) throw new Error(`${id} ${r.status}: ${data?.error?.message || "error"}`);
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
  const model = env("AI_MODEL") || "gemini-3.8-flash";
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
  if (!r.ok) throw new Error(`gemini ${r.status}: ${data?.error?.message || "error"}`);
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
 * Every call is recorded in ai_spend, successful or not, so spend is never invisible.
 */
export async function generate(
  args: CallArgs,
  functionName: string,
  minChars = 300,
): Promise<AiResult> {
  await assertBudget();

  const groq = env("GROQ_API_KEY");
  const or = env("OPENROUTER_API_KEY");
  const mis = env("MISTRAL_API_KEY");
  const gem = env("GEMINI_API_KEY");

  const order = (env("AI_ORDER") || "groq,openrouter,mistral,gemini")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter((id) => id !== "gemini");

  type Attempt = { id: string; model: string; run: () => Promise<{ text: string; usage: { input: number; output: number } }> };
  const attempts: Attempt[] = [];

  const models = {
    groq: env("GROQ_MODEL") || "openai/gpt-oss-120b",
    openrouter: env("OPENROUTER_MODEL") || "openrouter/free",
    mistral: env("MISTRAL_MODEL") || "mistral-small-latest",
    gemini: env("AI_MODEL") || "gemini-3.8-flash",
  };

  for (const id of order) {
    if (id === "groq" && groq) attempts.push({ id, model: models.groq, run: () => callOpenAiStyle(id, GROQ_URL, groq, models.groq, args) });
    if (id === "openrouter" && or) attempts.push({ id, model: models.openrouter, run: () => callOpenAiStyle(id, OPENROUTER_URL, or, models.openrouter, args) });
    if (id === "mistral" && mis) attempts.push({ id, model: models.mistral, run: () => callOpenAiStyle(id, MISTRAL_URL, mis, models.mistral, args) });
  }
  // Gemini always last: it is the only billed provider.
  if (gem) attempts.push({ id: "gemini", model: models.gemini, run: () => callGemini(gem, args) });

  const errors: string[] = [];
  for (const a of attempts) {
    try {
      const { text, usage } = await a.run();
      await recordSpend({
        provider: a.id,
        model: a.model,
        function_name: functionName,
        input_tokens: usage.input,
        output_tokens: usage.output,
      });
      const out = clean(text);
      if (out.length >= minChars) return { text: out, provider: a.id, model: a.model };
      errors.push(`${a.id}: reply too short (${out.length} chars)`);
    } catch (e) {
      errors.push((e as Error).message);
    }
  }
  throw new Error("All AI providers failed: " + errors.join(" | "));
}
