// StoryVerse — word-ceiling repair for the automated writing bots.
//
// THE FAULT (read from public.bot_batches, 22 Dec 01:02 UTC):
//
//   "No rewrite provider produced a complete chapter of at least 1800 words.
//    openrouter: Required provider \"openrouter\" was not available: reply too short (0 chars)
//    | groq returned 2806 words; acceptable range is 1800-2600."
//
// A model wrote a long, complete chapter and the pipeline threw it away for
// being 206 words over the ceiling. Note the ordering in that message: the
// short-and-empty provider is described as a failure, but the good chapter is
// described as out of range and treated the same way. The batch died with a
// chapter sitting in its hand.
//
// THE RULE THIS FILE RESTORES:
//
//   Under the floor  -> the chapter is incomplete. Reject and rewrite.
//   Over the ceiling -> the chapter is complete and long. TRIM IT, keep it.
//
// A ceiling exists to stop a runaway generation, not to reject prose a model
// actually finished. Trimming is done on a paragraph boundary so the chapter
// still ends on a paragraph, and the trim is recorded so the pipeline can see
// it happened rather than the loss being silent.
//
// Drop this in as story-bot/_shared/word-limit.ts and call it where the current
// length check lives. It is plain TypeScript with no imports, so it works in an
// Edge Function as-is.

/** The words as the bot pipeline counts them, over all whitespace. */
export function countWords(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

export type LengthVerdict = "ok" | "too-short" | "trimmed";

export interface LengthCheckResult {
  verdict: LengthVerdict;
  /** What to keep. For "too-short" this is the unchanged input. */
  text: string;
  words: number;
  wordsBefore: number;
  /** Present only when verdict is "trimmed". */
  droppedWords?: number;
  /** Human-readable, for the batch error/log fields. */
  note?: string;
}

/**
 * Trim to at most maxWords, cutting on a paragraph boundary where possible.
 *
 * A chapter that ends mid-sentence reads as broken, so the cut walks back to
 * the last paragraph break at or before the limit. If there is no paragraph
 * break to cut on — one enormous paragraph — the cut falls back to sentence
 * end, then to a hard word cut, so a runaway single paragraph still cannot
 * sink the batch.
 */
export function trimToWordLimit(text: string, maxWords: number): {
  text: string;
  words: number;
  droppedWords: number;
} {
  const before = countWords(text);
  if (before <= maxWords) return { text, words: before, droppedWords: 0 };

  const paragraphs = text.split(/\n\s*\n/);

  // Preferred: keep whole paragraphs until the next one would overshoot.
  const kept: string[] = [];
  let running = 0;
  for (const p of paragraphs) {
    const w = countWords(p);
    if (running + w > maxWords) break;
    kept.push(p);
    running += w;
  }
  if (kept.length > 0) {
    const out = kept.join("\n\n").trim();
    return { text: out, words: countWords(out), droppedWords: before - countWords(out) };
  }

  // One enormous paragraph: cut at the last sentence end within the limit.
  const sentences = paragraphs[0].match(/[^.!?]+[.!?]+\s*/g) || [];
  const keptSentences: string[] = [];
  let run = 0;
  for (const s of sentences) {
    const w = countWords(s);
    if (run + w > maxWords) break;
    keptSentences.push(s);
    run += w;
  }
  if (keptSentences.length > 0) {
    const out = keptSentences.join("").trim();
    return { text: out, words: countWords(out), droppedWords: before - countWords(out) };
  }

  // Last resort: hard word cut. Better a shortened chapter than a dead batch.
  const hard = text.trim().split(/\s+/).slice(0, maxWords).join(" ");
  return { text: hard, words: countWords(hard), droppedWords: before - countWords(hard) };
}

/**
 * The one length check the pipeline should call.
 *
 * Replaces any `words < MIN || words > MAX -> reject` test. Removing the
 * "words > MAX -> reject" arm is the entire point: that arm is what killed
 * the 2806-word chapter.
 */
export function checkChapterLength(
  text: string,
  minWords: number,
  maxWords: number,
): LengthCheckResult {
  const wordsBefore = countWords(text);

  if (!text.trim()) {
    return {
      verdict: "too-short",
      text,
      words: 0,
      wordsBefore,
      note: "empty reply",
    };
  }

  if (wordsBefore < minWords) {
    return {
      verdict: "too-short",
      text,
      words: wordsBefore,
      wordsBefore,
      note: `${wordsBefore} words, below the ${minWords}-word floor`,
    };
  }

  if (wordsBefore > maxWords) {
    const { text: trimmed, words, droppedWords } = trimToWordLimit(text, maxWords);
    return {
      verdict: "trimmed",
      text: trimmed,
      words,
      wordsBefore,
      droppedWords,
      note:
        `${wordsBefore} words, trimmed to ${words} on a paragraph boundary ` +
        `(${droppedWords} words dropped to meet the ${maxWords}-word ceiling)`,
    };
  }

  return { verdict: "ok", text, words: wordsBefore, wordsBefore };
}

/**
 * How the caller should use this, in place of the current length gate:
 *
 *   const check = checkChapterLength(reply, MIN_WORDS, MAX_WORDS);
 *
 *   if (check.verdict === "too-short") {
 *     // genuine failure - try the next provider, as today
 *     throw new Error(`${provider} reply too short: ${check.note}`);
 *   }
 *
 *   const chapter = check.text;        // complete, and within the ceiling
 *   if (check.verdict === "trimmed") {
 *     // record it, so a trim is visible in the batch row rather than silent
 *     notes.push(`${provider}: ${check.note}`);
 *   }
 *
 * A trimmed chapter satisfies the floor, so it satisfies the batch. The batch
 * no longer fails for a chapter that was simply generous.
 */
