// Cloudflare gives 10,000 free units a day and then stops. On its $5-a-month Workers Paid plan it charges for the
// rest instead, and opens stronger models. The key is the same on both plans, so the owner says when the plan is
// paid with the setting CLOUDFLARE_PAID_PLAN = yes. Until then nothing here changes what the bots do.
export const cloudflarePaid = (setting: string | undefined): boolean => /^(yes|on|true|1)$/i.test((setting || "").trim());

/** The plan itself, in cents a month. It comes out of the same monthly ceiling as the AI. */
export const CLOUDFLARE_PLAN_CENTS = 500;

/** Writes and repairs first when the plan is paid. Its own id, so it is never asked to check its own chapter. */
export const PAID_WRITER = {
  id: "sterling",
  name: "Sterling",
  service: "cloudflare" as const,
  model: "@cf/zai-org/glm-5.3",
  maxPrompt: 60000,
  // It always thinks first. "low" is the least it takes; anything it does not know, "none" included, means "max".
  extra: { reasoning_effort: "low" },
};
/** Its private thinking counts against the output limit. */
export const PAID_THINKING_ROOM = 4000;

/** Cents per 1M tokens, from Cloudflare's price page on 25 December 2026. */
const PRICES: Record<string, { inCents: number; outCents: number }> = {
  "@cf/zai-org/glm-5.3": { inCents: 140, outCents: 440 },
  "@cf/google/gemma-4-26b-a4b-it": { inCents: 10, outCents: 30 },
  "@cf/mistralai/mistral-small-3.1-24b-instruct": { inCents: 35.1, outCents: 55.5 },
  "@cf/meta/llama-3.3-70b-instruct-fp8-fast": { inCents: 29.3, outCents: 225.3 },
  "@cf/zai-org/glm-4.7-flash": { inCents: 6, outCents: 40 },
  "@cf/meta/llama-4-scout-17b-16e-instruct": { inCents: 27, outCents: 85 },
};
/** A model with no price here is counted as the dearest one, so the ceiling cannot be missed. */
export const cloudflarePrice = (model: string) => PRICES[model] || PRICES["@cf/zai-org/glm-5.3"];
