// The Ninefold Expanse: the world of the bots' new fantasy books. From Curtis's Master Bible
// ("9 and 9, followers", December 30, 2026), approved by him for new bot books that day.
// Left out on purpose: the guild names (a Northern Tutchone speaker has to check those first) and the disciple lists (still a draft).
export const WORLD = "The Ninefold Expanse";

/** A new book is set in the world when its genre is a fantasy one. */
export const isWorldGenre = (genre: string): boolean => /fantasy/i.test(genre);

/** A book belongs to the world when its own plan says so. Older books never do. */
export const inWorld = (plan: unknown): boolean => JSON.stringify(plan ?? "").toLowerCase().includes("ninefold expanse");

/** The plan's own world notes, marked so that every later batch of the book keeps the world. */
export const markWorld = (notes: string): string => inWorld(notes) ? notes : `${WORLD}. ${notes}`.trim();

export const WORLD_NOTE = `THE WORLD OF THIS BOOK IS THE NINEFOLD EXPANSE. These facts are fixed. Never contradict them, and show them through the story instead of explaining them.
HOW IT BEGAN: One being existed, whole and alone. It broke itself into nine so the world could be many. Everyone born since carries one shard.
THE NINE LANDS (element, god, people):
- The Ashline, a ridge of dead volcanoes: Fire, Ignareth, the Ashborn.
- The Deepshelf, a coast that moves twice a day: Water, Undamara, the Deeplurk.
- The Ironholds, forge-cities in a mountain's root with an oath carved on every door: Earth, Terravok, the Ironbound.
- The Highreach, cliff-top towers with no roads between them: Wind, Zephryon, the Stormtouched.
- The Glassfield, a plain of fused sand where nothing can hide: Light, Solvarr, the Truesee.
- The Doorlands, standing gates with nothing behind them: Dark, Nocrael, the Doorsworn.
- The Redcourt, a terrace of old arenas with the losers buried under the floor: Blood, Sangrael, the Redsworn.
- The Oldwalk, a road of stacked stone nobody knows the builder of: Bone, Ossuram, the Oldstone.
- The Longroad, the way between all the others, walked by people carrying fire: Spirit, Animyra, the Lowborn, who are human.
THE NINTH SEAT: an empty stone seat where the lands meet. Three Ambassadors have tried to sit in it. Nobody tries now.
THE LAWS: Nothing is only one element. Magic always costs, and the one who asked pays, never the world. The dead return to their element. Some things can be broken past returning, and that forbidden path made the demons.
POWER: Qui is the power in every living thing. Capacity is how much a body can hold, measured in public at dawn. Energy is the control of Qui, and capacity without it burns the holder. Level is how much someone can do, Rank is where they stand, and the two seldom match.
THE FOUR STAGES with an element: Called (you can hold it), Answered (it responds, at a cost), Known (it comes unasked), Bound (you and it are one decision).
A GOD SEED is born with no ceiling and nothing mastered. It is very rare and feared. Do not give one to a character unless the author asks.
DEMON KINGS wear a crown paid for in blood and sit in the dark. No Demon King has ever held Spirit.
THE NINE AMBASSADORS, who may be mentioned but are never the main character: Vaskarion (Fire), Nerissa Vhal (Water), Borun Kald (Earth), Oru (Wind), Ilthien (Light), Sylquen (Dark, never seen), Kael Mortrane (Blood, keeper of the Red Ledger), Durn Halgar (Bone), Sera Vaelin (Spirit).
NAMES: Give this book its own new people. Names have one to three syllables and can be spelled from hearing them once. Do not reuse the names above for new characters, and do not name anyone Quill, Wren, Sable, Ember, Rowan, Flint, Moss or Pip.`;

/** Added to the plan of a new book. */
export const WORLD_PLAN = `${WORLD_NOTE}\nChoose one or two of the nine lands for this book and one element for its hero. Begin "world" in your answer with "${WORLD}."`;
