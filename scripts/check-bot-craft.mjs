// The chapter marks add up honestly, and worn-out habits are caught without catching ordinary good prose.
//   node --experimental-strip-types scripts/check-bot-craft.mjs
import assert from "node:assert/strict";
import { CHAPTER_MARKS, faultPenalty, proseFaults, scoreFromMarks } from "../supabase/functions/_shared/craft.ts";

const marks = (value, change = {}) => ({ ...Object.fromEntries(Object.keys(CHAPTER_MARKS).map((area) => [area, { mark: value, quote: "q" }])), ...change });
assert.equal(scoreFromMarks(marks(9)), 90);
assert.equal(scoreFromMarks(marks(10, { dialogue: { mark: 5 } })), 70, "one bad fault holds the total down");
assert.equal(scoreFromMarks(marks(9, { prose: {} })), null, "a missing mark is not a mark");
assert.equal(scoreFromMarks({}), null);
assert.equal(scoreFromMarks(null), null);

const worn = Array.from({ length: 30 }, (_, i) =>
  `Mara felt the glow of the lamp like a wound, as if the glow knew her name ${"abcdefghijklmnopqrstuvwxyzABCD"[i]}. Her heart hammered. It wasn't fear, it was hunger.`).join("\n\n");
const found = proseFaults(worn).join("\n");
for (const part of ["Stock phrases", "comparisons", "shape is used", "same words come back", "Worn-out words"]) assert.ok(found.includes(part), part);
assert.ok(faultPenalty(proseFaults(worn)) === 15);

const plain = `The ferry had gone. Nell stood on the slip with two suitcases and a cake tin, and Mr Pugh stood beside her holding the rope he had not thrown in time.

"There's the four o'clock," he said.

"It's Sunday."

"There's that, too."

She opened the tin. Most of the icing had stuck to the lid. She broke off a corner anyway and gave it to him, because he had carried the heavier case down from the road and had not mentioned his knee, which everybody in Port Averil knew about.

Across the water a man was painting the wheelhouse door green. He did the edges first. Nell watched him work down one side and thought of her aunt, who would be laying three places by now and counting forks.

"Could your nephew take me over?"

"Could." Mr Pugh ate the cake slowly. "He'd want to know what's in the small case. He's like that. Took a fellow across in March and asked him all the way about his hat."

"Books," said Nell.

"Heavy, for books."

The small case ticked. Neither of them looked at it. A gull walked up the slip, considered the tin and sat down.

"I'll tell him books," Mr Pugh said, and he picked the case up again, further from his body than before, and led the way along the wall to the blue house, where a boy of about nineteen was asleep in a wheelbarrow with a newspaper over his face.

Nell counted out what she had. Four pounds and a button. She put the button back in her pocket, then changed her mind and laid it with the coins, since it was a good one, brass, off a real uniform, and the boy might not have seen many. Mr Pugh kicked the wheel. The newspaper slid down and one eye opened, took in the suitcases, the tin and the money, and settled on the tin.`;
assert.deepEqual(proseFaults(plain), [], "ordinary good prose is left alone");
console.log("Chapter marks and habit checks: OK");
