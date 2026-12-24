# Handoff — Chapter Length & Form config

**Status (2026-12-23):** JSON Schema and loader v2 are in the repo at
`supabase/functions/_shared/config/`. The loader type-checks and its semantic checks pass
small unit tests. **BLOCKED:** `chapter-length.config.yaml` and the `chapter-length-spec.xlsx`
Inputs sheet are not in this repo or this session. No config values exist yet, no
reconciliation has been done, nothing is wired into the rules service, and nothing is merged
or deployed.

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
