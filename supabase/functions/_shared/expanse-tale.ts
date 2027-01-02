// The words of a world event in the Ninefold Expanse: what the AI is asked, what is let through, and ready-made words for when
// it can't be. No network here, so scripts/check-expanse-world.mjs can test it. Children play: anything doubtful is thrown away.
// Lands, people and foes are the ones already in the game (assets/expanse-world.js, assets/expanse-nine.js).

export type Words = { title: string; tale: string; won: string; lost: string; says: string[] };
export type Claim = { id: number; land: string; kind: string; past: { title: string | null; land: string; won: boolean }[] };

/** people: in the order they stand in the game. home: who or what gets through it. says: for the ready-made words. */
const LANDS: Record<string, { about: string; home: string; people: string[]; says: string[] }> = {
  ashline: { about: "The Ashline, a warm land of ash and old fire. Its town is Cinderwell.", home: "Cinderwell", people: ["the Reader, who reads people by touch and says little", "the smith, blunt and kind", "the innkeeper, who keeps the fire going"],
    says: ["The ground told me first.", "Good boots, and a good swing. That’s all you need.", "Supper’s late until this is sorted."] },
  deepshelf: { about: "The Deepshelf, a harbour on stilts where the tide covers the sand and uncovers it again. People here bargain over everything.", home: "The harbour", people: ["Kurtwell, a cheerful trader who never has the right coin", "Harbourmistress Sand, strict and always on time", "the kelp smith, who wants more kelp-iron"],
    says: ["I’ve fish to sell and no way to fetch them.", "The tide’s on time. This is not.", "One of them went off with my tongs."] },
  ironholds: { about: "The Ironholds, forge-halls cut into the root of a mountain, where people take promises very seriously.", home: "The mountain hall", people: ["Borun Kald, the Deep Warden, who talks about contracts", "the old smith, who has seen everything", "the door-warden, who is fond of his doors"],
    says: ["This is not in the contract. I looked.", "I’ve hit hotter things than that.", "They scratched a door. My door."] },
  highreach: { about: "The Highreach, towers on cliff tops with wind and storms between them and no roads.", home: "The tower town", people: ["the tower-keeper, dry and calm", "the glass smith, who works with storm-glass", "an old runner, who gives advice about running"],
    says: ["I’d wave a flag, but the wind’s got it.", "Mind the glass. Mind everything.", "Run low, and don’t look at the view."] },
  glassfield: { about: "The Glassfield, a flat bright plain of glass where nothing can hide.", home: "The finder’s camp", people: ["the finder, who reads footprints", "the glass cutter, careful and quiet", "a woman with no papers, who trusts nobody yet"],
    says: ["So many tracks. I ran out of fingers.", "They scratch. I spent all week on that.", "You came to help? Nobody asked you to. Thank you."] },
  doorlands: { about: "The Doorlands, where gates stand up on their own with nothing behind them, mostly.", home: "The lamp town", people: ["the lamp-keeper, who counts doors", "the hinge smith, who hates squeaking", "a very polite man waiting at a door"],
    says: ["I counted the doors twice. There’s one more.", "Something’s squeaking, and it isn’t a hinge.", "I knocked. They came out instead."] },
  redcourt: { about: "The Redcourt, a red stone city where everything is written down by somebody.", home: "The court", people: ["the usher, who knows more than he says", "the seal smith, who makes red wax seals", "the second reader, who thinks everyone should be asked twice"],
    says: ["I have no note of this. That worries me.", "They’ve used up my good wax.", "Look again. People never look again."] },
  oldwalk: { about: "The Oldwalk, the deep old quarry that the first road was cut from.", home: "The haulers’ yard", people: ["the foreman’s widow, steady and sad and kind", "the mason, proud of his stone", "a hauler, strong and cheerful"],
    says: ["We’ve been through worse, and together.", "All these years that wall stood still.", "Lift with your legs. Then run with them."] },
  longroad: { about: "The Longroad, farms and a wood beside a long road, where neighbours share what they have.", home: "The village", people: ["Tilda, who is always doing sums about bread", "the plough smith, practical and quick", "an old root-digger, who remembers every quarrel"],
    says: ["I’ve put the bread somewhere high.", "I make ploughs. Today I’m making sticks.", "My clan and her clan agree on this. Imagine."] },
};
/** The foe, where it is, and a ready-made title. */
const FOES: Record<string, [string, string, string]> = {
  rat: ["cinder rats", "the west field", "The rats found the grain"], hound: ["ash hounds", "the hills in the north-west", "The hounds came down early"],
  red: ["Red Ledger collectors", "the north road", "The Red Ledger wants the road"], clinker: ["clinkers, slow walking heaps of hot stone", "the crater road", "The crater road is walking"],
  crab: ["tide crabs", "the low sand in the south-east", "Crabs on the washing"], eel: ["silt eels", "the south channel", "Eels in the channel"],
  ringer: ["the Bellwright’s ringers", "the north rocks", "The bells have gone quiet"], claim: ["Claim Office men", "the north-west", "The Claim Office is measuring"],
  beetle: ["slag beetles", "the slag yard in the east", "Beetles in the slag yard"], kiln: ["Kilnmaster Roa’s men", "the shared chimney in the west", "Somebody blocked the chimney"],
  bat: ["ember bats", "the long gallery", "The long gallery is full"], sleeper: ["stone sleepers", "the halls in the north-west", "The sleepers are sleepwalking"],
  gull: ["storm gulls", "the east ledge", "The gulls took the letters"], wing: ["the Wingless Captain’s men", "the west ledge", "Somebody shut the runners’ path"],
  guild: ["Lightning Guild recruiters", "the middle road", "The Guild won’t take no"], ram: ["cliff rams", "the south-west road", "The rams want the road"],
  shard: ["glass crawlers", "the north", "Something is scratching the glass"], unbound: ["Unbound scouts", "the south", "The scouts have lost their way"],
  census: ["the Ledger’s census men", "the middle of the plain", "The census men are counting again"], glasshound: ["glass hounds", "the south", "The hounds you can see through"],
  shade: ["door shades", "the gates in the north", "A door was left open"], stairman: ["the stair-keeper’s men", "the south stair", "The stair is shut today"],
  hinge: ["hinge stones", "the middle road", "The stones are swinging shut"], moth: ["lamp moths", "the north-west", "The moths are after the lamps"],
  clerk: ["Clerks of Absences", "the north-west", "The Clerks are crossing out names"], inkhound: ["ink hounds", "the north-east", "Paw marks on the papers"],
  readerman: ["Reader’s Guild men", "the south-west", "The Guild wants everyone read"], redguard: ["Ledger guards", "the west", "The guards shut the archive"],
  terrace: ["the Terrace Boss’s men", "the west terraces", "The Terrace Boss wants his rung"], borer: ["stone borers", "the north quarry", "Something is chewing the quarry"],
  quarry: ["quarry hounds", "the south-west", "The hounds have the ladders"], walker: ["walking stones", "the north", "The stones are in a hurry"],
  weevil: ["store beetles", "the south barns", "Beetles in the barns"], leafman: ["the Archivist of Leaves’ men", "the east wood", "Names pinned up in the wood"],
  hired: ["Elder Birch’s hired men", "the east road", "Somebody is paying for a quarrel"], whelp: ["the Render’s whelps", "the south-west", "The whelps are at the gate"],
};

export const SYSTEM = `You write short news for a family game that children play. The game already has its rules. You only write words.
Plain, warm, a little funny. Short sentences that a ten-year-old can read aloud.
Never write: digits or amounts, blood, injury, death, killing, romance, alcohol, drugs, swearing, religion, real people or real places.
Foes are driven off, chased away or sent home, never killed.
Never invent a name for a person, place, creature or thing. Use only the names you are given.
Never promise a prize, money, gear or magic. Never talk about the real world, apps, links or phones. Never tell the player to do anything outside the game.
Answer with one JSON object and nothing else.`;

export function ask(c: Claim): string {
  const l = LANDS[c.land], [foe, where] = FOES[c.kind];
  return `The land: ${l.about}
The trouble: ${foe}, at ${where}. There are far more of them than usual today.
${c.past.length ? "What happened here lately, newest first:\n" + c.past.map((p) => `- ${p.title || "Trouble"} (${p.won ? "the players sorted it out" : "nobody stopped it in time"})`).join("\n") + "\nDo something different from those.\n" : ""}
Make up a small, clear reason for it. Then write:
{"title": "three to six words, only the first word with a capital letter",
"tale": "two or three sentences: what is going on, and that everyone is needed to drive them off at ${where}",
"won": "one or two sentences: how the people there celebrate when they are gone",
"lost": "one or two sentences: how the people there put up with it when they are not, hopeful at the end",
"says": ["one thing said aloud today by ${l.people[0]}", "one by ${l.people[1]}", "one by ${l.people[2]}"]}`;
}

// Every name an answer may use: the ones in the lists above, and "I".
const SMALL = new Set("The,Its,People,A,An,Something,Somebody,Names,Paw,Crabs,Eels,Beetles".split(","));
const NAMES = new Set(["I", "Ninefold", "Expanse", "Sand", ...[...Object.values(LANDS).flatMap((l) => [l.about, l.home, ...l.people]), ...Object.values(FOES).flatMap((f) => f.slice(0, 1))]
  .flatMap((t) => t.match(/\b[A-Z][\wÀ-ÿ-]*/g) || []).filter((n) => !SMALL.has(n))]);
const NEVER = /\d|[<>{}[\]\\@#*_=|`]|https?:|www\.|\.(com|ca|net)\b|emberquest|talebound|\b(blood\w*|gore|guts|kill\w*|slay\w*|slain|slaughter\w*|murder\w*|dead|death|deaths|die|dies|died|dying|corpse\w*|grave|graves|wound\w*|stab\w*|torture\w*|hanged|noose|suicid\w*|sex\w*|naked|nude|kiss\w*|lover\w*|breast\w*|rape\w*|drunk\w*|beer|ale|wine|rum|whisk\w*|drug\w*|smok(e|ing) (a|his|her) pipe|hell|damn\w*|crap|arse|ass|bastard\w*|bitch\w*|shit\w*|fuck\w*|god|gods|pray\w*|church|jesus|allah|satan|devil\w*|demon\w*|slave\w*|gun|guns|bomb\w*|password|address|phone|app|click|download|email|credits?|dollars?|prize|reward\w*|magic\w*|ai|hundred\w*|thousand\w*|dozen\w*)\b/i;

function tidy(v: unknown, least: number, most: number): string {
  if (typeof v !== "string") throw new Error("a part is missing");
  const t = v.normalize("NFC").replace(/\s+/g, " ").replace(/(\w)'(\w)/g, "$1’$2").replace(/^["“]+|["”]+$/g, "").trim();
  if (t.length < least || t.length > most) throw new Error("a part is too long or too short: " + t.slice(0, 40));
  // Letters and plain marks only. Nothing that can change how a line is shown.
  if (!/^[A-Za-zÀ-ÿ0-9 .,;:!?'’"“”()–—…-]+$/.test(t)) throw new Error("a strange letter: " + t.slice(0, 40));
  const bad = NEVER.exec(t); if (bad) throw new Error("not for this game: " + bad[0]);
  // A capital in the middle of a sentence is a name, and the AI may not make up names.
  for (const m of t.matchAll(/([.!?:…]["”’)]?\s+|["“(]|^|[–—]\s*)?\b([A-ZÀ-Þ][\wÀ-ÿ’]*)/g)) if (m.index > 0 && m[1] === undefined && !NAMES.has(m[2].replace(/’(s|ll|d|ve|m|re)?$/, ""))) throw new Error("a made-up name: " + m[2]);
  return t;
}

/** Reads the answer, or throws. Nothing is mended: a bad answer is asked for again or replaced by ready-made words. */
export function read(raw: string): Words {
  const a = raw.indexOf("{"), b = raw.lastIndexOf("}"); if (a < 0 || b < a) throw new Error("no answer");
  const o = JSON.parse(raw.slice(a, b + 1)); if (!Array.isArray(o.says) || o.says.length !== 3) throw new Error("three people speak");
  return { title: tidy(o.title, 6, 48).replace(/\.$/, ""), tale: tidy(o.tale, 40, 340), won: tidy(o.won, 20, 220), lost: tidy(o.lost, 20, 220), says: o.says.map((s: unknown) => "“" + tidy(s, 8, 150) + "”") };
}

/** Ready-made words, so there is always news even when the AI is out. */
export function ready(c: Claim): Words {
  const l = LANDS[c.land], [foe, where, title] = FOES[c.kind], them = foe.split(",")[0];
  return { title, tale: `There have never been this many ${them.replace(/^the /, "of the ")} ${/(est|outh|orth|plain|wood|gallery|barns|channel|field|quarry)$/.test(where) && !/^the gates/.test(where) ? "in" : /^the gates/.test(where) ? "at" : "on"} ${where}. Nobody can get past, and one person can’t shift them alone. Everyone is needed to send them home.`,
    won: `They’re gone. ${l.home} has hung lanterns on every roof, and nobody is going to bed early.`, lost: `Nobody could shift them this time. ${l.home} has shut its windows and is waiting it out. There’ll be another chance.`,
    says: l.says.map((s) => "“" + s + "”") };
}
/** For the test: what this file knows. */
export const KNOWN = { lands: Object.keys(LANDS), foes: Object.keys(FOES) };
