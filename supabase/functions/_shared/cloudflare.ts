// Cloudflare gives 10,000 free units a day and then stops. On its $5-a-month Workers Paid plan it charges for the
// rest instead, and opens stronger models. The owner paid for that plan on 25 December 2026, so it counts as paid
// unless the setting CLOUDFLARE_PAID_PLAN is "no". Set that if the plan is ever cancelled. A wrong "paid" only
// overcounts the spending. A wrong "free" would let real charges past the limits.
export const cloudflarePaid = (setting: string | undefined): boolean => !/^(no|off|false|0)$/i.test((setting || "").trim());

/** The plan itself, in cents a month. It comes out of the same monthly ceiling as the AI. */
export const CLOUDFLARE_PLAN_CENTS = 500;

/**
 * They write and repair first when the plan is paid, in this order unless the
 * owner picks the other one for a batch. The owner chose DeepSeek on 25 December 2026.
 * Both run on Cloudflare's own computers, so no text goes to the companies that made them. Each has its own id,
 * so neither is ever asked to check its own chapter.
 */
export const PAID_WRITERS = [
  { id: "deepseek", name: "DeepSeek", service: "cloudflare" as const, model: "@cf/deepseek-ai/deepseek-v4.1-flash-1214", maxPrompt: 60000, extra: { reasoning_effort: "low" } },
  // GLM always thinks first. "low" is the least it takes; anything it does not know, "none" included, means "max".
  { id: "glm", name: "GLM", service: "cloudflare" as const, model: "@cf/zai-org/glm-5.3", maxPrompt: 60000, extra: { reasoning_effort: "low" } },
];
/** Their private thinking counts against the output limit. */
export const PAID_THINKING_ROOM = 4000;
export const isPaidWriter = (id: unknown): id is string => PAID_WRITERS.some((writer) => writer.id === id);
export const isPaidModel = (model: string) => PAID_WRITERS.some((writer) => writer.model === model);

/** Cents per 1M tokens, from Cloudflare's price page on 25 December 2026. */
const PRICES: Record<string, { inCents: number; outCents: number }> = {
  "@cf/deepseek-ai/deepseek-v4.1-flash-1214": { inCents: 30, outCents: 120 },
  "@cf/zai-org/glm-5.3": { inCents: 140, outCents: 440 },
  "@cf/google/gemma-4-26b-a4b-it": { inCents: 10, outCents: 30 },
  "@cf/mistralai/mistral-small-3.1-24b-instruct": { inCents: 35.1, outCents: 55.5 },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { inCents: 29.3, outCents: 225.3 },
  "@cf/zai-org/glm-4.7-flash": { inCents: 6, outCents: 40 },
  "@cf/meta/llama-4-scout-17b-16e-instruct": { inCents: 27, outCents: 85 },
};
/**
 * One cover picture, in cents: two tries at 0.115 each, and the scene that is written first. Counted whole each time,
 * so a second try is never missed.
 */
export const COVER_CENTS = 0.25;
/** A model with no price here is counted as the dearest one, so the ceiling cannot be missed. */
export const cloudflarePrice = (model: string) => PRICES[model] || PRICES["@cf/zai-org/glm-5.3"];
