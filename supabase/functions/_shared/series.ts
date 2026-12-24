// What the old series writer (story-series) knew about its books. Series chapters are ordinary batches now
// (D-07), so a story it began is carried on by a writing bot and waits for approval like any other.

const LEVELUP = "Style: a fantasy level-up serial (system / progression fantasy), like the most popular binge-worthy audio fantasy serials. No dice rolls. Use game-like system messages on their own line in square brackets, for example [Level Up! Curtis has reached Level 25], [New Skill Unlocked: Lightning Rod II] or [Quest Accepted: The Drake Lair], and track levels, classes, skills, stats, quests and loot. The hero is an underdog everyone underestimates who keeps getting stronger. Mix epic fights, rivals, villains, secrets, humour and romance. Lots of spoken dialogue in double quotes. VOICE TAGS (required): every paragraph that contains dialogue must START with the speaker's short name in curly braces, like {Demi} \"Morning,\" she said. One speaker per paragraph; use {Crowd} for a crowd. Never tag narration-only paragraphs or [system] lines. Make it realistic and believable inside its world: real motives and feelings, power-ups earned through effort or cost, consistent rules, smart villains, no convenient coincidences, small grounded everyday details. End on a strong cliffhanger.";
const CORE: Record<number, string> = {
  5: "Curtis and Demi are always the two main characters and are deeply in love. Curtis loves Demi for who she is; his secret Elevate power can lift her level and grows stronger as their love grows; she is the only one he can fully elevate. Let them both keep levelling up over time.",
};
const DEFAULT_CORE = "Keep the main characters at the centre of the story and let them keep levelling up over time.";

export function seriesNote(storyId: number, summary: string, chapters: number): string {
  return [
    "THIS STORY IS A SERIAL. Keep its style and its facts.",
    LEVELUP,
    `The core of this story: ${CORE[storyId] || DEFAULT_CORE}`,
    ...(summary.trim() ? [`SUMMARY OF CHAPTERS 1 TO ${chapters}:\n${summary.trim().slice(0, 6000)}`] : []),
  ].join("\n");
}
