// Brings a finished chapter under the word limit, paragraph by paragraph. The AI only names what may go or gives a
// shorter version of a paragraph; every other word stays exactly as it was written.

export const SHORTEN_FORMAT = `Return one line for each paragraph you change, and nothing else:
12: DELETE
15: a shorter version of paragraph 15, on one line`;

const paragraphs = (text: string) => text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);

export const numberedParagraphs = (text: string) => paragraphs(text).map((part, i) => `[${i + 1}] ${part}`).join("\n\n");

/** The chapter with the named cuts made. The first and last paragraphs always stay. Nothing may get longer. */
export function shortenChapter(text: string, reply: string, count: (text: string) => number, atLeast: number): string {
  const parts = paragraphs(text);
  const next = [...parts];
  for (const [, digits, rest] of reply.matchAll(/^\s*\[?(\d+)\]?\s*[:.)]\s*(\S.*)$/gm)) {
    const i = Number(digits) - 1;
    if (!(i >= 0 && i < parts.length)) continue;
    if (/^\W*(delete|remove|cut)\W*$/i.test(rest)) { if (i > 0 && i < parts.length - 1) next[i] = ""; continue; }
    const shorter = rest.trim();
    if (count(shorter) && count(shorter) < count(parts[i])) next[i] = shorter;
  }
  const cut = next.filter(Boolean).join("\n\n");
  return count(cut) >= atLeast && count(cut) < count(text) ? cut : text;
}
