# Owner decisions — 24 December 2026

Decided by Curtis in conversation with Claude, recorded here so they change the specification
formally. Spec area: Automatic Bot Wheel (S4) and Bot Failure Recovery (S9). Nothing here is
implemented or tested. Phase 0 is still open, and nothing is built before it closes.

## Record of intentional deletions

Curtis deleted these himself, on purpose. They are not data loss and must not be restored:

- Story 6, *The Roofer of Highgable*
- The test book
- Three saved versions

Expected inventory after the deletions: 10 stories and 15 saved versions, still to be checked
against the database.

## D-01 · Seven writing bots, all free

The Bot Wheel has **7 writing bots**, all running on free AI service tiers.

## D-02 · No training on manuscripts

A bot may only use a service that **does not train on the text it is sent**. Services whose
training policy is unknown are treated as training, and excluded.

- Eligible as of the 19–20 Dec checks: Groq, Cloudflare Workers AI, and OpenRouter free models
  only where the provider is confirmed not to train (OpenRouter's "no training" account setting
  must be on for free models).
- Excluded: Gemini's free tier (it trains outside the UK/EU/EEA), free OpenRouter models from
  providers with no stated policy (for example GLM-5.3 free via Decart, which also retires on
  7 Jan 2027), and Vaaya (testing and prototypes only, not real apps).
- Free tiers and their limits change without notice, so each one must be checked again before
  it is used.

## D-03 · Checking: free first, paid Gemini as backup

- Chapters are checked by a **free bot that did not write them**. A bot never checks its own work.
- **Paid Gemini** (which does not train on paid traffic) checks only when the free bots are
  busy or out of free allowance.
- Every check records which bot and service did it.

## D-04 · When the free bots run out for the day

- **Paid Gemini writes the rest of the batch.**
- **Monthly cap: $20** for all paid Gemini use, checking and writing together. This replaces the
  old $30 `BOT_MONTHLY_BUDGET_CENTS` default.
- When the cap is reached, the batch **pauses**, every finished chapter stays saved, Curtis gets
  **one** notification, and the batch carries on with the free bots when their limits reset.
  The cap is never exceeded.

## D-05 · Choosing the 7 bots

- Claude picks the starting 7 from creative-writing rankings and the eligible services.
- Gemini scores each candidate's test chapter against the 19 writing rules, within the $20 cap.
  This needs no reading or cost from Curtis.
- Curtis judges the bots through the chapters he already reviews in Approvals. "Drop that bot"
  swaps one out.
- Every chapter records which bot wrote it (as the spec already requires), so each bot can be
  judged.

## Effect on the current code (for the builder, after Phase 0)

- `_shared/ai.ts` provider order, `AI_ORDER`, and the Gemini pinning in `story-review` must
  change. Today Gemini is pinned for every review.
- `BOT_MONTHLY_BUDGET_CENTS` changes from 3000 to 2000.
- A daily-limit pause and resume is needed (D-04).
- A bot registry with 7 named bots, their services and models, and per-chapter attribution is
  needed (S4).
- Keys for each free service must be created by Curtis and stored only as Edge Function secrets.

## Sources checked for D-02 and D-05

- Vaaya, "Best Free LLM APIs (December 2026)", checked 19–20 Dec: https://vaaya.ai/blog/free-llm-api
- OpenRouter, "Free LLM APIs compared": https://openrouter.ai/blog/tutorials/free-llm-apis-compared/
- EQ-Bench Creative Writing v3, 23 Dec: https://www.benchleader.com/benchmarks/eqbench_creative_writing
- OpenRouter GLM 5.3 (free) page: https://openrouter.ai/z-ai/glm-5.3:free
- OpenRouter privacy and logging: https://openrouter.ai/docs/guides/privacy/logging
