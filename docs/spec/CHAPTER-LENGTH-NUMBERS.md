# Chapter-length numbers — reconciliation

Where the two source documents agree, where they differ, and which one wins. Prepared 24 December 2026 so the config can be checked without access to the workbook.

## Verdict, first

**No config row needs changing.** The workbook and the reference guide agree on every per-chapter band. Novel is 2,000–5,000 words per chapter in both. The bot's default was 2,600 then. On 26 December 2026 the owner set 3,000 words a chapter at most, so the bots now aim for 2,800.

The accepted range was **2,200–5,000** and is now **2,200–3,000**. It is Curtis's product decision. It is deliberately narrower than the workbook's per-chapter floor of 2,000. Record it as a decision, not as a correction.

## Forms — total words

| Form | Guide | Workbook | Source |
|---|---|---|---|
| Flash fiction | 250–1,000 | 250–1,000 | both agree |
| Short story | 1,000–7,500 | 1,000–7,500 | both agree |
| Novelette | 7,500–20,000 | 7,500–20,000 | both agree |
| Novella | 20,000–40,000 | 20,000–40,000 | both agree |
| Novel | 50,000–120,000 | 50,000–120,000 | both agree |
| Epic fantasy | 120,000–200,000+ | 120,000–200,000 | guide writes "+" |

## Words per chapter, by form

| Form | Guide | Workbook | Source |
|---|---|---|---|
| Flash fiction | — | 0 (no chapters) | workbook |
| Short story | 500–1,500 | 500–1,500 | both agree |
| Novelette | 1,000–3,000 | 1,000–3,000 | both agree |
| Novella | 2,000–4,000 | 2,000–4,000 | both agree |
| Novel | 2,000–5,000 | 2,000–5,000 | both agree |
| Epic fantasy | 2,000–6,000 | 2,000–6,000 | both agree |

Chapter counts: Novelette 0–10, Novella 5–15, Novel 15–60, Epic 20–80. Flash fiction and short story do not require chapters.

## Seed targets — workbook only

| Form | Target words |
|---|---|
| Short story | 1,200 |
| Novelette | 3,000 |
| Novella | 3,000 |
| Novel | 3,200 |
| Epic fantasy | 3,500 |

These are genre-neutral seeds. The bot's 2,800 aim is a separate setting and is not derived from them.

## Pacing signals

| Signal | Value | Unit |
|---|---|---|
| Short chapter vs. target | 40% | of target words |
| Long chapter vs. target | 180% | of target words |
| Chapter-length swing | 3.0 | ratio |
| Consecutive short chapters | 3 | chapters |
| Opening chapter vs. target | 125% | of target words |
| Dialogue share | 60% | of chapter words |
| Manuscript total | 0 | code |

## Genres

| Genre | Seed words/chapter | Band | Chapter count |
|---|---|---|---|
| Thriller / suspense | 1,800 | 1,200–2,500 | 65 |
| Romance | 2,000 | 1,500–2,800 | 45 |
| Crime / mystery | 2,200 | 1,500–3,000 | 45 |
| Young adult | 2,000 | 1,400–2,800 | 40 |
| Science fiction | 2,800 | 2,000–4,000 | 35 |
| Fantasy (secondary world) | 3,500 | 2,500–5,000 | 40 |
| Horror | 2,500 | 1,500–3,500 | 35 |
| Historical | 3,200 | 2,500–4,500 | 35 |
| Literary / upmarket | 4,000 | 2,500–6,000 | 20 |
| Memoir / narrative nonfiction | 3,000 | 2,000–4,500 | 20 |

## Rules the numbers answer to

1. Store words, never pages. 250 words per manuscript page is a display convention only.
2. Chapter length is a soft signal. No ceiling blocks a save and none cuts a chapter.
3. Genre supplies soft signals; the form supplies the hard gates.
4. Front matter and end matter are never chapters.
5. Every threshold carries its source. A number in no source document is an open question, not a default.

## Source

The workbook is `chapter-length-spec.xlsx`, Inputs and Genre thresholds sheets. The prose is `chapter-and-form-reference.docx`. Both were prepared on 23 December 2026 and are held outside this repository; the tables above are the extract the config was checked against.
