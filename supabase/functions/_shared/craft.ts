// How the bots are asked to write, and how a chapter is marked.
//
// The 20 core rules say what must be true of a story. This file says how to get there on the page. It was
// written from faults found in real bot chapters: scenes summed up instead of played out, a comparison in
// every other sentence, feelings explained after they were shown, everyone speaking in the same voice, and
// a "moment of change" speech at the end of every scene.

/** The mark, out of 100, that a chapter has to reach. The owner asked for 9 out of 10. */
export const CHAPTER_TARGET = 90;

export const CRAFT_GUIDE = `HOW TO WRITE THE CHAPTER. The author's own instructions win wherever they differ from this.
SCENES
- Play the chapter out in two to four full scenes, moment by moment. Do not sum up a scene that matters.
- In every scene someone wants something definite, someone or something is in the way, and by the end the position has changed. Cut a scene where nothing changes.
- Start each scene late, when things are already moving. Stop it early, on an action, a line of speech or a fact, never on a lesson.
- Cover this chapter's beats and stop. Never use up, solve or hint at events that belong to a later chapter.
PEOPLE
- Give each speaker their own way of talking: length of sentence, favourite words, what they dodge. A reader should know who is speaking with the names covered.
- People talk past each other, interrupt, joke, change the subject and hide what they want. Nobody explains their own feelings or the plot in a tidy speech.
- Let the main character make a choice that costs something, and let them be wrong or funny at times.
- Stay with what the viewpoint character would notice and the words they would use, at their age.
SENTENCES
- Prefer the exact plain detail that belongs only to this place and person over a grand or misty one. One good detail beats three.
- At most one comparison ("like", "as if") in about 200 words, and only when it is fresh and suits the viewpoint character.
- Show a feeling by what a person does, or say it once, plainly. Never show it and then explain it.
- Do not use "not X, but Y" for effect, rows of one-line paragraphs, or a last line that sums up what it all meant.
- Vary how sentences and paragraphs begin and how long they are. Do not start line after line with the same name or pronoun.
- Leave out stock phrases: a breath they didn't know they were holding, a heart hammering against ribs, eyes that flicker, voices barely above a whisper, silence that is deafening, a shiver down the spine, air thick with anything, something shifting between them.
- Keep the facts straight: who is in the room, what they hold, where they are hurt, what time it is, who knows which secret.

THE SOUND TO AIM FOR. This is from a different book. Learn from how it works, and never reuse its people, objects, jokes or lines:
<example>
The ferry had gone. Nell stood on the slip with two suitcases and a cake tin, and Mr Pugh stood beside her holding the rope he had not thrown in time.

"There's the four o'clock," he said.

"It's Sunday."

"There's that, too."

She opened the tin. Most of the icing had stuck to the lid. She broke off a corner anyway and gave it to him, because he had carried the heavier case down from the road and had not mentioned his knee, which everybody in Port Averil knew about.

"Could your nephew take me over?"

"Could." Mr Pugh ate the cake slowly. "He'd want to know what's in the small case. He's like that. Took a fellow across in March and asked him all the way about his hat."

"Books," said Nell.

"Heavy, for books."

The small case ticked. Neither of them looked at it.

"I'll tell him books," Mr Pugh said, and he picked the case up again, further from his body than before.
</example>
Why it works: ordinary things carry the danger, people say less than they mean, the joke and the worry sit in the same line, and nobody's heart, breath or eyes are described.`;

export const PLAN_GUIDE = `Make the plan easy to turn into scenes:
- Give each chapter three to five beats, no more. Each beat is something that happens on the page: who wants what, who or what stops them, and what is different afterwards. No themes or summaries.
- One beat in each chapter should surprise the reader and still make sense looking back.
- Do not settle the book's main conflict in these chapters unless the author asked for it.
- For every character give name, role, wants, fears and speech (how they talk, in one line, different from the others).
- List each character once.
Make it a book nobody else would have planned:
- Give the main character a job or duty with its own tools and annoyances, a small everyday want beside the big one, and a fault that causes trouble in this chapter. They act on purpose; they do not just stumble on things.
- Give the world one odd practical rule, and show what it does to ordinary life: what people queue for, cheat at, joke about and pay for.
- The person standing in the way believes they are right, and has a good reason.
- Write beats with exact objects, places and numbers. "She hides the jar in the flour bin, and her aunt decides to bake" is a beat. "Tension rises in the village" is not.
- Pick names that suit this place and its people, plain or odd, as if from a parish register. Never use the names every machine picks: Elara, Kael, Kaelen, Lyra, Elias, Thorne, Silas, Aria, Mira, Mara, Seraphina, Vance, Blackwood, Oakhaven, Ravenwood, Whispering anything, Eternal anything.
- No chosen ones, ancient evils, nameless hooded figures, or visions that explain the plot, unless the author asked for them.`;

/** What a chapter is marked on. The marks are added up in code, so the total cannot be a guess. */
export const CHAPTER_MARKS: Record<string, string> = {
  scenes: "scenes are played out moment by moment, each with a want, an obstacle and a change",
  characters: "people act from their own wants, make choices that cost them, and surprise you",
  dialogue: "each voice is different; people hide, dodge and interrupt instead of explaining",
  prose: "exact and fresh wording; no stock phrases, piled-up comparisons or feelings explained twice",
  emotion: "the feeling is earned by events and shown through behaviour",
  pacing: "no drag, no rush; the important moment gets the most room",
  continuity: "names, facts, places, injuries, secrets and time all agree with the story so far",
  plan: "covers this chapter's goal and beats, obeys the author's instructions, and stops where it should",
  pull: "opens with something happening and ends so that you want the next chapter",
};

export const MARKING_SCALE = `Mark each area from 0 to 10, using the whole scale:
10 = among the best you have read in this genre. 9 = would stand in a well-edited published novel. 8 = good, with one small weakness.
7 = sound but ordinary in places. 5 or 6 = readable, but generic or flat. 3 or 4 = a clear fault a reader would notice. 0 to 2 = broken.
Start from 6 and move up only for something you can quote. A mark of 8 or more needs a quote from the chapter that earns it. A mark of 7 or less needs a quote that shows the fault. Never give every area the same mark.`;

type Marks = Record<string, unknown>;

/** The score out of 100 from the separate marks, or null when they were not all given. */
export function scoreFromMarks(raw: unknown): number | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const marks: number[] = [];
  for (const area of Object.keys(CHAPTER_MARKS)) {
    const item = (raw as Marks)[area];
    const given = item && typeof item === "object" ? (item as Marks).mark : item;
    const mark = Number(given);
    if (given === null || given === undefined || given === "" || !Number.isFinite(mark)) return null;
    marks.push(Math.max(0, Math.min(10, mark)));
  }
  const average = marks.reduce((sum, mark) => sum + mark, 0) / marks.length;
  // One bad fault spoils a chapter, however good the rest is, so the total stays within two marks of the weakest area.
  return Math.round(Math.min(average, Math.min(...marks) + 2) * 10);
}

const STOCK: Array<[string, RegExp]> = [
  ["white knuckles", /knuckles (?:\w+ ){0,3}(?:white|pale)|white-knuckled/gi],
  ["a breath that hitches or catches", /breath(?:ing)? (?:\w+ ){0,2}(?:hitch|catch|caught)\w*/gi],
  ["a racing or skipping heart", /(?:hearts?|pulse) (?:\w+ ){0,3}(?:rac(?:es|ed|ing)|skipp?(?:s|ed|ing)|lurch\w*|flutter\w*|sink\w*|sank)/gi],
  ["a hollow ache", /(?:hollow|gnawing|sharp|dull|sudden) (?:\w+,? ){0,2}(?:ache|pang)/gi],
  ["the world shattering or falling away", /world (?:\w+ ){0,3}(?:shatter|fell away|falls away|tilt|narrow|blur)\w*/gi],
  ["the smell of ozone", /\bozone\b/gi],
  ["knowing nothing will be the same", /(?:nothing would (?:ever )?be the same|(?:could|can)(?:not|n't| never) go back to being)/gi],
  ["a predator or shroud of mist or dark", /(?:like|as) an? (?:\w+ )?(?:shroud|predator)/gi],
  ["a breath they had not realised they were holding", /breath (?:\w+ ){0,3}(?:had ?n[o']t|hadn’t|did ?n[o']t|didn’t) (?:\w+ )?(?:reali[sz]ed?|known?|knew)/gi],
  ["heart hammering or pounding", /hearts? (?:was |were )?(?:hammer|pound|thud|thunder)\w*/gi],
  ["voice barely above a whisper", /(?:barely|scarcely|hardly) (?:\w+ ){0,2}a whisper/gi],
  ["something flickering in the eyes", /flicker(?:ed|s|ing)? (?:of \w+ )?(?:in|across|behind) (?:his|her|their) (?:eyes|face|gaze)/gi],
  ["deafening or heavy silence", /silence (?:\w+ ){0,3}(?:deafening|heavy|thick|stretched)|deafening silence/gi],
  ["a chill unrelated to the temperature", /chill (?:that )?(?:had )?nothing to do with/gi],
  ["shiver down the spine", /(?:shiver|chill|rush)\w* (?:\w+ ){0,3}(?:down|up|through) (?:his|her|their) spine/gi],
  ["air thick or heavy with something", /air (?:\w+ ){0,3}(?:thick|heavy) with/gi],
  ["the weight of something settling", /weight of (?:\w+ ){1,5}(?:settl|press)\w*/gi],
  ["fists clenching or jaw tightening", /(?:jaw (?:tighten|clench|set)\w*|(?:fists?|hands?) (?:clench|ball)\w*)/gi],
  ["a testament to", /a testament to/gi],
  ["time standing still", /time (?:seemed to |had )?(?:stop|slow|stretch|stand|stood)\w*/gi],
];

// Words every page is full of. Anything else that keeps coming back is a crutch.
const EVERYDAY = new Set(("about above after again against along already always another anything around asked away back because been before "
  + "behind being below beside between both came come could didn't does don't door down each even ever every eyes face first from gave give going gone "
  + "good hadn't hand hands have head help here hers herself himself house into it's just keep kept knew know last left like little long look looked "
  + "made make many more most mother much must never next night nothing once only open other over people place right room said same says should side "
  + "some something still such take than that that's their them then there these they thing things think this those thought three through time told "
  + "took toward towards turn turned under until upon very voice want wanted wasn't water well went were what when where which while white will with "
  + "without words work would years your you're father brother sister story back's can't couldn't").split(" "));

const plain = (text: string) => text.replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

/**
 * Habits a reader notices, counted in code. It costs nothing, and no checker can miss them or be talked round.
 * Each line is written as a note the writer can act on.
 */
export function proseFaults(raw: string): string[] {
  const text = plain(raw || "");
  const words = (text.match(/[\p{L}\p{N}']+/gu) || []).length;
  if (words < 300) return [];
  const notes: string[] = [];
  const per = (count: number, size: number) => (count / words) * size;

  // The lines themselves go with the note. Told only "too many comparisons", a writer changes the wrong ones.
  const show = (patterns: RegExp[], most: number) => {
    const lines = text.split(/(?<=[.!?]["']?)\s+/).map((line) => line.trim()).filter((line) => patterns.some((pattern) => line.search(pattern) >= 0));
    return lines.slice(0, most).map((line) => `\n    "${line.length > 160 ? line.slice(0, 160) + "…" : line}"`).join("");
  };
  const stock = STOCK.map(([name, pattern]) => ({ name, pattern, count: (text.match(pattern) || []).length })).filter((item) => item.count);
  const stockTotal = stock.reduce((sum, item) => sum + item.count, 0);
  if (stockTotal >= 3) notes.push(`Stock phrases used ${stockTotal} times (${stock.map((item) => item.name).slice(0, 5).join("; ")}). Replace each with something only this character in this place would do:${show(stock.map((item) => item.pattern), 10)}`);

  const COMPARED = /\b(?:as if|as though|like an?|like the)\b/gi;
  const compared = (text.match(COMPARED) || []).length;
  if (compared >= 6 && per(compared, 200) > 1.5) notes.push(`${compared} comparisons ("like a…", "as if…") in ${words} words. Keep the best ${Math.max(3, Math.round(words / 250))} and cut the rest from these lines:${show([COMPARED], 14)}`);

  const notBut = (text.match(/\b(?:was|were|is|did)(?:n't| not)\b[^.!?\n]{2,70}[.;,] (?:it|he|she|they|this|that) (?:was|were|is|did|simply)\b/gi) || []).length
    + (text.match(/\bnot (?:just |only |merely )?[^.,;!?\n]{2,40}, but\b/gi) || []).length;
  if (notBut >= 4) notes.push(`The "it wasn't X, it was Y" shape is used ${notBut} times. Say what the thing is, once.`);

  const paragraphs = text.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
  // Speech is meant to be short. These are the one-line paragraphs of telling that try to sound important.
  const punchy = paragraphs.filter((part) => !/["\[{*]/.test(part) && part.split(/\s+/).length <= 7).length;
  if (punchy >= 8 && punchy / paragraphs.length > 0.12) notes.push(`${punchy} one-line paragraphs used for effect. Fold most of them into the paragraphs around them.`);

  const sentences = text.split(/(?<=[.!?]["']?)\s+/).filter((part) => /\p{L}/u.test(part));
  const starts = new Map<string, number>();
  for (const sentence of sentences) {
    const first = (sentence.match(/[\p{L}']+/u) || [""])[0];
    if (first) starts.set(first, (starts.get(first) || 0) + 1);
  }
  const common = [...starts].filter(([word]) => !/^(?:the|a|an|I)$/i.test(word)).sort((a, b) => b[1] - a[1])[0];
  if (common && sentences.length >= 40 && common[1] / sentences.length > 0.22) notes.push(`${common[1]} of ${sentences.length} sentences start with "${common[0]}". Vary some of them, but keep who does what plain: things do not move by themselves.`);

  const seen = new Map<string, number>();
  const list = text.toLowerCase().match(/[\p{L}']+/gu) || [];
  for (let i = 0; i + 5 <= list.length; i++) {
    const phrase = list.slice(i, i + 5).join(" ");
    seen.set(phrase, (seen.get(phrase) || 0) + 1);
  }
  const repeated = [...seen].filter(([, count]) => count >= 3).sort((a, b) => b[1] - a[1]).slice(0, 3);
  if (repeated.length) notes.push(`The same words come back: ${repeated.map(([phrase, count]) => `"${phrase}" (${count} times)`).join(", ")}. Keep one.`);

  const names = new Set((text.match(/(?<=[\p{L},;] )\p{Lu}[\p{L}']+/gu) || []).map((word) => word.toLowerCase()));
  const uses = new Map<string, number>();
  for (const word of list) if (word.length >= 4 && !EVERYDAY.has(word) && !names.has(word)) uses.set(word, (uses.get(word) || 0) + 1);
  const worn = [...uses].filter(([, count]) => count >= 10 && per(count, 200) >= 1).sort((a, b) => b[1] - a[1]).slice(0, 4);
  if (worn.length) notes.push(`Worn-out words: ${worn.map(([word, count]) => `"${word}" (${count} times)`).join(", ")}. Cut most of them, or show something else in the scene.`);
  return notes;
}

/** Marks taken off for the habits above, so a checker that likes everything cannot wave them through. */
export const faultPenalty = (notes: string[]): number => Math.min(15, notes.length * 4);


const STOCK_NAMES = /\b(?:Elara|Kael(?:en|an)?|Lyra|Elias|Thorne|Silas|Seraphina|Blackwood|Oakhaven|Ravenwood|Elowen|Isolde|Aldric|Eldoria|(?:Whispering|Eternal|Shattered|Forgotten) \p{Lu}\w+)\b/gu;

/** Names that turn up in every machine-made story. The author's own words are never held against a plan. */
export function planFaults(plan: unknown, authorWords = ""): string[] {
  const found = [...new Set(JSON.stringify(plan || {}).match(STOCK_NAMES) || [])]
    .filter((name) => !authorWords.toLowerCase().includes(name.toLowerCase()));
  return found.length ? [`These names are in every machine-made story: ${found.join(", ")}. Give each person and place a new name that belongs to this book alone.`] : [];
}

/** The chapter without a heading of its own, since the app adds one. */
export function withoutTitle(text: string, title: string): string {
  const bare = (line: string) => line.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  let rest = text.trim();
  for (let i = 0; i < 2; i++) {
    const [first, ...others] = rest.split("\n");
    const line = bare(first);
    const heading = /^#{1,4}\s/.test(first) || (first.length < 90 && /^chapter (?:\d+|[a-z]+)\b/.test(line) && !/[.!?]["”']?\s*$/.test(first)) || (!!line && line === bare(title));
    if (!heading || !others.join("").trim()) break;
    rest = others.join("\n").trim();
  }
  return rest;
}

export const EDIT_FORMAT = `Reply with edits only, never the whole chapter. For each edit write exactly this:
<<<OLD
the passage to change, copied exactly from the draft (one to five sentences)
===
the new passage
>>>
Make between 6 and 20 edits. Each new passage must read smoothly with the lines around it, in the same tense and point of view, and must not repeat something said elsewhere in the draft. To add material, copy the line it goes after and then write that line again followed by the new paragraphs. To cut something, leave the new passage empty.`;

/** Takes out lines that are only an edit mark. A bot once wrote a second "===" inside a new passage, and it stayed in the chapter. */
export const withoutEditMarks = (text: string) =>
  text.replace(/^[ \t]*(?:={3,}|<<<\s*OLD|>>>)[ \t]*$/gm, "").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();

/** Puts a writer's edits into the draft. An edit whose old passage is not in the draft, or is there twice, is left out. */
export function applyEdits(draft: string, reply: string): { text: string; applied: number; missed: number } {
  let text = draft, applied = 0, missed = 0;
  const loose = (part: string) => part.trim().split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/['‘’]/g, "['‘’]").replace(/["“”]/g, "[\"“”]")).join("\\s+");
  for (const [, before, after] of reply.matchAll(/<<<\s*OLD[ \t]*\n([\s\S]*?)\n===+[ \t]*\n?([\s\S]*?)\n?>>>/g)) {
    const old = before.trim();
    const hits = old.length < 12 ? [] : [...text.matchAll(new RegExp(loose(old), "g"))];
    if (hits.length !== 1) { missed++; continue; }
    const at = hits[0].index!;
    text = text.slice(0, at) + after.trim() + text.slice(at + hits[0][0].length);
    applied++;
  }
  return { text: withoutEditMarks(text), applied, missed };
}
