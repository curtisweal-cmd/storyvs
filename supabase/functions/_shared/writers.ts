// The eight writing bots (D-01) and who steps in when the owner drops one (D-05).
//
// Every service here says it does not train on what it is sent (D-02). Checked 24 December 2026:
//   Groq         Services Agreement 4.2: inputs and outputs may not be used to train any model.
//   Cloudflare   Workers AI privacy page: "does not use Customer Content processed by Workers AI to train AI models".
// Check a service again before adding it. OpenRouter passes text to whichever company is free, and Google's free plan
// lets people there read it, so the owner had both taken out on 26 December 2026.

import { PAID_WRITERS } from "./cloudflare.ts";

export type Service = "groq" | "cloudflare";
export type Writer = {
  id: string;
  name: string;
  service: Service;
  model: string;
  /** Longest question it can take, in tokens. A longer one goes to another bot. */
  maxPrompt: number;
  /** Extra request fields for this model. */
  extra?: Record<string, unknown>;
};

const noThinking = { chat_template_kwargs: { enable_thinking: false } };

/** Everyone the owner has not dropped is on the team: "I want all the bots running", 30 December 2026. */
export const WRITERS: readonly Writer[] = [
  { id: "quill", name: "Quill", service: "groq", model: "openai/gpt-oss-120b", maxPrompt: 6500, extra: { reasoning_effort: "low" } },
  { id: "wren", name: "Wren", service: "cloudflare", model: "@cf/google/gemma-4-26b-a4b-it", maxPrompt: 60000, extra: noThinking },
  { id: "sable", name: "Sable", service: "cloudflare", model: "@cf/mistralai/mistral-small-3.1-24b-instruct", maxPrompt: 60000 },
  { id: "ember", name: "Ember", service: "groq", model: "qwen/qwen3.8-27b", maxPrompt: 6500, extra: { reasoning_effort: "none" } },
  { id: "rowan", name: "Rowan", service: "cloudflare", model: "@cf/meta/llama-3.3-70b-instruct-fp8-fast", maxPrompt: 14000 },
  { id: "flint", name: "Flint", service: "cloudflare", model: "@cf/zai-org/glm-4.7-flash", maxPrompt: 60000, extra: noThinking },
  { id: "moss", name: "Moss", service: "cloudflare", model: "@cf/meta/llama-4-scout-17b-16e-instruct", maxPrompt: 60000 },
  { id: "pip", name: "Pip", service: "groq", model: "openai/gpt-oss-20b", maxPrompt: 6500, extra: { reasoning_effort: "low" } },
];
export const TEAM_SIZE = 8;
/** Writes and repairs the chapters first of the free bots. It wrote the best free chapter in the test of 25 December 2026. */
export const FIRST_WRITER = "wren";

/**
 * Asked only when no other bot can. Cloudflare gives 10,000 free units a day for all of its bots together. A chapter
 * by Wren takes about 110 and one by Rowan about 1,000, and on 25 December 2026 Sable and Rowan used nearly all of them.
 * They also flatten a chapter when they rewrite one, and mark too kindly.
 */
export const LAST_WRITERS: readonly string[] = ["sable", "rowan", "moss", "pip"];

export function team(dropped: readonly string[] = []): Writer[] {
  return WRITERS.filter((writer) => !dropped.includes(writer.id)).slice(0, TEAM_SIZE);
}
export const isWriter = (id: unknown): id is string => WRITERS.some((writer) => writer.id === id);

/** What the owner sees for a bot id. Old records still name bots that are gone: Onyx and "gemini:<model>". */
export function botLabel(id: unknown): string {
  const writer = WRITERS.find((item) => item.id === id);
  if (writer) return writer.name;
  const paid = PAID_WRITERS.find((item) => item.id === id);
  if (paid) return `${paid.name} (paid)`;
  if (id === "onyx") return "Onyx (removed)";
  return /^gemini/.test(String(id || "")) ? "Gemini (removed)" : String(id || "unknown");
}
