# Handoff — Chapter Length & Form config

**Status (2026-12-24), branch `config/chapter-length`:** the config, schema, loader and tests are in
place. `story-bot` now takes its chapter-length numbers from the config.

**Live since 24 Dec 2026:** merged as PR #60 (`b976a76`) and deployed by the "Deploy the story bot"
workflow (run 51485946993). `story-bot` was v57 before (the copy is kept as the run artifact
`story-bot-live-before`) and `story-review` is unchanged. After the deploy, both answer strangers with
401. Because the config is loaded and checked by real Ajv when the bot starts, this also shows the
shipped config passes the schema in the live Deno runtime. **Not yet tested:** a real batch from
Approvals, which needs Curtis's sign-in and uses AI budget.

**Workbook reconciliation: done**, against the extract in `docs/spec/CHAPTER-LENGTH-NUMBERS.md` on
`spec-handover` (`64d2fb4`). The workbook itself stays outside the repo.
- **No existing row changed.** The guide and the workbook agree on every total and per-chapter band.
  Novel is 2,000–5,000 in both. Epic fantasy's total is capped at 200,000, the workbook's figure, not
  the guide's "200,000+".
- **Added from the workbook** (`source` says so on each row):
  - a `target` for each chaptered form: short story 1,200, novelette 3,000, novella 3,000, novel 3,200,
    epic 3,500;
  - signal values that were missing: short vs target ×0.4, long vs target ×1.8, and opening chapter
    ×1.25 of `form.target` (repointed from `chapter.max`, as planned);
  - `seed_words` and `seed_chapters` for the nine genres, each checked to sit inside its band.
- **A decision, not data:** the bot's accepted floor of 2,200 is Curtis's product decision. It is
  deliberately stricter than the workbook's 2,000 per-chapter floor. The bot's 2,600 aim is separate
  from the form and genre seed targets and is not derived from them.
- **Not added, still open:**
  1. *Memoir / narrative nonfiction.* The workbook gives a band (2,000–4,500), a seed (3,000) and a
     seed count (20), but no chapter-count range, which the config requires. That range would have to
     be invented.
  2. The workbook's *"Manuscript total · 0 · code"* pacing row. Its meaning is unclear.
- **The signals are numbers only.** No rule code reads them yet. Wiring them is the rules-service work.

What changed in `story-bot` (rule: the bot may aim, retry once and warn; it never trims and never
fails a batch because of length):

| Before | Now |
|---|---|
| `BOT_MIN/TARGET/MAX_CHAPTER_WORDS` 1800 / 2000 / 2600 in code | `bot_production` in the config: accept 2,200–5,000 (locked spec), default target 2,600 (changeable) |
| Over 2,600 words: trimmed at a paragraph (`word-limit.ts`) | Kept whole, with a `length_warning` on the chapter. `word-limit.ts` deleted |
| Under the minimum: rewritten up to 6 times, then **the batch failed** | Up to three repairs (`max_rewrite_attempts: 3`), then a warning and carry on |
| A rewrite with no reply long enough: **the batch failed** | The longest reply is kept with a warning. Only "no text at all" stops, and that can be resumed |
| A director edit under the minimum: dropped | Length never decides. The re-review judges the edit, and length is recorded as a warning |
| Writer max tokens fixed at 4,500 | `max(4500, accept_max × 1.6)` so a 5,000-word chapter fits |

The approval summary now carries `words` and `length_warning` for each chapter.

**Not changed, on purpose:** quality rewrites (Gemini score under 70) still allow up to 6. The spec's
one repair attempt with "flag, notify and continue" is S7. Cutting the count to 1 without
flag-and-continue would make more batches stop, which is worse than now.

Evidence (24 Dec, this environment):
- Schema and shipped config validate under draft 2020-12 (Python `jsonschema`).
- `chapterLengthConfig.test.ts`: 12/12 pass under Node with stand-ins for Deno's assert and for Ajv.
  **Not yet run under real Deno with real Ajv**, because neither is installed here.
- Bot simulation (`scripts/bot-simulation/run.sh`): 43/43 pass, the same as main. It uses a stand-in for
  Ajv, added to `run.sh`.
- Type check of `story-bot`: the same leftover errors as main, no new ones.

## 1. What this work is

Consolidating chapter-length thresholds scattered across three overlapping documents into one
machine-readable config file that a rules service loads, so no threshold is hard-coded.

Do not re-derive the numbers. They are settled by the reference guide; the job is
reconciliation and wiring, not craft judgement.

## 2. Source documents (in priority order)

1. **chapter-length-spec.xlsx, Inputs sheet** — authoritative for numbers: word ranges,
   per-chapter floors/ceilings, chapter counts, target words, pacing-signal values.
   **Not present.** This is the single biggest gap.
2. **chapter-and-form-reference.docx** — prose rationale. Its numbers are the current config
   defaults, marked `source: guide`. Where it disagrees with the workbook, the workbook wins.
   **Not present in the repo either.**
3. **20-core-rules-implementation-spec section 8** — overlaps on chapter length; rationale and
   cross-check only. **Not present.**

The guide's principle: "Put every number in configuration rather than code." The prose docs
stay as rationale; the config becomes the numeric source of truth.

## 3. Artifacts

| Artifact | Location | State |
|---|---|---|
| Config table | `chapter-length.config.yaml` (from an earlier turn of a different chat) | **Not in repo.** Must be supplied or regenerated from the guide with every row `source: guide` |
| JSON Schema | `supabase/functions/_shared/config/chapter-length.config.schema.json` | As handed off (draft 2020-12; `chapter.class` narrowed; `form.target` added). Parses as JSON. Not yet compiled by Ajv here (no network to install it) |
| Loader v2 | `supabase/functions/_shared/config/chapterLengthConfig.ts` | As handed off, with three changes: Deno imports (`npm:ajv@8`, JSON import attribute), a fixed string-quoting syntax error in the hard_gates message, and `semanticCheck` exported for tests. Type-checks under `--strict` |

**Repo-fit notes:**
- This repo has no `src/` and no Node build. The bots are Supabase Edge Functions (Deno), so the
  loader sits beside the other shared function code instead of at `src/config/`.
- Deno has no built-in YAML parser. Either keep the YAML as the edited source and generate
  `chapter-length.config.json` from it, or load it with `npm:yaml`. To be decided.

## 4. Decisions already made — do not relitigate

- Store words, never pages. `manuscript_page_words: 250` is a display convention. Ebook page count is forbidden.
- Chapter length is `soft_signal` only. No ceiling blocks a save.
- Hard gates are limited to: unsupported form, total below form minimum, empty chapter field,
  empty heading, unresolved TODO/FIXME on a chapter marked complete.
- Placeholders are a separate signal from length. TODO/FIXME can block "complete";
  [TK]/[TBD] warn above 5% of chapter words; [name]/[city] count separately; ---/XXX are not counted.
- Front/end matter are never chapters (title page, dedication, epigraph, acknowledgements, afterword).
- The 40k–50k novella/novel gap is a config decision (`form_gap`), currently `warn_not_block`.
- Every threshold carries `source:` (guide | workbook | spec), flipped during reconciliation.

## 5. Conflict found in the existing code

`story-bot` hard-codes chapter length and enforces it as a blocking rule:
`BOT_MIN_CHAPTER_WORDS` 1800, `BOT_TARGET_CHAPTER_WORDS` 2000 and `BOT_MAX_CHAPTER_WORDS` 2600
(`supabase/functions/story-bot/index.ts`, about lines 71–73). Chapters under the minimum are
rewritten, and the batch fails if no rewrite reaches it. Chapters over the maximum are trimmed
(`story-bot/_shared/word-limit.ts`). That breaks two settled decisions: "no numeric literals in
rule code" and "chapter length is soft_signal only". It has not been changed. The owner must
decide whether bot-generated chapters follow the same soft-signal rule as human writing or keep
a generation target. That choice is not in the source documents.

## 6. Open questions — resolve before merging

1. **Workbook reconciliation.** Read the Inputs sheet, diff every row against the YAML, flip
   `source:` to `workbook` where it wins, and report the diff. Do not silently overwrite.
2. **Target words.** Once the workbook lands, add `target` to every form and repoint
   `signals.opening_chapter_long` from `chapter.max` to `chapter.target`.
3. **Form gap behaviour.** Confirm `warn_not_block` for 40k–50k, or require an explicit form choice.
4. **Genre vs form precedence.** Proposed: form supplies hard gates, genre supplies soft signals. Not stated in any source.
5. **Word-count method.** `counting.record_method: true` needs a field on the manuscript recording which counter produced the count.
6. **Bot chapter length** (section 5 above).
7. **YAML or JSON** as the loaded format (section 3 above).

## 7. Next actions, in order

1. Obtain the YAML and the workbook Inputs sheet. Do not guess workbook values.
2. Reconcile and produce a diff table.
3. Add `target` to every form if the workbook supplies targets.
4. Wire `getConfig()` into the rules service, replace numeric literals in chapter-length rules
   with config lookups, and pass the registry set as `knownHardGateIds` at boot.
5. Register the hard_gates ids in the rules registry.
6. Tests: one per hard gate, one per soft signal, one config-validation failure.
7. Mark the prose docs as rationale-only, pointing to the config as the numeric source.

## 8. Guardrails

- Never invent a threshold. A number not in a source document is a named open question, not a default.
- Every config number traces to a `source:` value.
- Soft signals never block. No `throw` in a soft-signal path.
- The loader fails closed at boot, not at rule time.
- Do not re-check the guide's prose claims. That is a separate task.
