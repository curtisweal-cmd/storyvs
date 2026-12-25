// Cuts a story into chapters without changing a letter: every gap and piece, joined in order, is the story again.
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
for (const ten of ["twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"]) {
  for (let i = 0; i < 10; i++) WORDS.push(ten + (i ? "-" + WORDS[i] : ""));
}
// The same headings the Writing page knows (assets/writing-tools.js), with the marks a bot or an older save may put in front.
const HEADING = new RegExp("^([\\s#*]*chapter\\s+)(\\d{1,3}|" + WORDS.slice(1).sort((a, b) => b.length - a.length).join("|").replace(/-/g, "[- ]")
  + ")(\\s*|\\s*[:.|\\-–—*].{0,90})$", "i");
const numberOf = (text: string) => /^\d/.test(text) ? Number(text) : WORDS.indexOf(text.toLowerCase().replace(" ", "-"));

export type Piece = { position: number; number: number | null; title: string; gap: string; raw: string };

export function splitStory(text: string): Piece[] {
  const cuts: Array<{ at: number; number: number; title: string }> = [];
  let at = 0;
  for (const line of text.split("\n")) {
    const hit = line.replace(/\r$/, "").match(HEADING);
    if (hit) cuts.push({ at, number: numberOf(hit[2]), title: hit[3].replace(/^[\s:.|\-–—*]+|[\s*]+$/g, "") });
    at += line.length + 1;
  }
  const pieces: Piece[] = [];
  let gap = "";
  const add = (position: number, number: number | null, title: string, part: string) => {
    const lead = part.match(/^\s*/)![0], rest = part.slice(lead.length), raw = rest.replace(/\s+$/, "");
    if (!raw) { gap += part; return false; }
    pieces.push({ position, number, title, gap: gap + lead, raw });
    gap = rest.slice(raw.length);
    return true;
  };
  add(0, null, "", text.slice(0, cuts[0]?.at ?? text.length)); // Anything before the first heading.
  cuts.forEach((cut, i) => add(i + 1, cut.number, cut.title, text.slice(cut.at, cuts[i + 1]?.at ?? text.length)));
  if (gap && pieces.length) pieces[pieces.length - 1].raw += gap; // Blank lines at the very end belong to the last piece.
  return pieces;
}
