# StoryVerse — Standing Orders and Bot Rules

The operating rules for StoryVerse's autonomous novelists: what they may choose freely, what
they must always obey, and what they may never do. This is the contract behind the bot cycle,
not a plot for any one novel.

---

## 1. The principle

Controlled creative freedom. The bots discover possibilities randomly, then choose deliberately
what fits the story. Randomness inspires the novel; it does not control it. A fixed plot is not
imposed, and nothing is generated without oversight.

## 2. The two novelists

| Bot | Writes |
|---|---|
| Bot one | Any genre from the Writing Studio's list |
| Bot two | Any genre from the Writing Studio's list |

Each bot chooses the genre of a novel at the start, from the twenty the Writing Studio offers:
Fantasy, Dark fantasy, Epic fantasy, Urban fantasy, Romance, Contemporary romance, Historical
romance, Thriller, Psychological thriller, Crime, Mystery, Cozy mystery, Horror, Gothic horror,
Sci-fi, Space opera, Dystopian, Comedy, Drama, Western.

One genre per novel. The choice is stored on the novel and does not change while the book is
being written. It may change only at a book boundary. A series keeps its genre across books, and
a bot continuing a story a person started keeps that story's genre.

Each bot writes only into its own novels: the `bot_id` filter on the continuation query and the
other-bot check in `append_story_bot_batch` both stay. A bot never overwrites another bot's work,
and never silently overwrites an existing chapter.

Bots write through the same functions a person's save uses — `save_story_with_versions` and
`append_story_with_versions` — the same version snapshots, the same publish gate, the same shared
`StoryContext`. A bot may not do anything a reader could not.

Library AI budget stays separate from customer coins. At 40 books, the focus shifts from creating
new novels to continuing existing ones.

## 3. What the bots may choose freely

- New characters and villains.
- Plot twists and conflicts.
- Locations and settings.
- Dialogue and character development.
- Unexpected events and story directions.

## 4. What the bots must always obey

- The genre chosen for the novel they are writing.
- Consistent tone and pacing.
- Character personalities and histories.
- Established world rules.
- Existing plot continuity.
- Appropriate content boundaries.

## 5. Story instructions (set per story)

Genre · Tone · Point of view · Tense · Audience · Content level · Pacing · Chapter length ·
Dialogue · Characters · Setting · Plot points · Ending.

Point of view offers first person, second person, third person limited and third person
omniscient. **Default: third person omniscient**, aligned across the Writing Studio and the AI
context. If the writer selects a setting, the AI follows it.

## 6. Standing orders (set per story)

Content boundaries · World rules · Continuity notes · Character histories · Creative freedom.

Creative freedom has three levels:

- **Guided** — stay close to the plan.
- **Balanced** — follow the rules, choose the path. *(default)*
- **Exploratory** — surprise me, keep it coherent.

The plot points anchor the story. The standing orders govern how it is written.

## 7. Manuscript format (set per story)

| Setting | Screen | Print |
|---|---|---|
| Layout | Phone reading | Printed book |
| Font | Serif | Serif |
| Size | 18 px | 11 pt |
| Alignment | Left | Justified |
| Paragraphs | Blank line | First-line indent |
| Chapter headings | Number and title, centred | Number and title, centred |

Print layout also covers page size and margins. Format settings are part of the same settings
object the AI reads — a setting the AI and the export do not both honour is a bug.

## 8. The review cycle

Every three-chapter batch passes through six stages in order:

1. Lead bot proposes the next story direction.
2. Gemini reviews the proposal.
3. Lead bot writes.
4. A reader-style continuity review checks continuity, dialogue, pacing and quality. This is
   not currently a second bot: `story-review` does not use the `reviewer_bot` value it is sent,
   and the pass runs on the free provider chain. Either the code changes or this line does.
5. Gemini checks plot holes and repetition.
6. Lead bot applies approved improvements.

No batch is applied without completing the cycle.

## 9. Protection of the manuscript

- Bots may propose new ideas freely.
- Bots may not overwrite an existing chapter. An existing chapter number is skipped, not replaced.
- Bots may not overwrite another bot's work.
- Bots may not silently alter published text.
- Publishing is refused unless every chapter is reviewed and approved.
- No autonomous manuscript writing until deployed permissions and safeguards are verified.

## 10. Content boundaries

Content levels are clean, mild and mature. **No explicit content, at any level.**

## 11. Villains

Villains live inside plot points as plot entries. There is no separate villains field.

## 12. Planner tabs

Planner tabs carry examples and placeholders only. They never write to the active manuscript.
Saved work on the active story is protected from anything entered in a planner tab.

## 13. Publication

Publishing is Pro-only. Writing, saving, collaborating and exporting remain available on free
accounts. Only the owner publishes, every co-author must consent first, and the publish screen
names exactly who has not consented. Publishing applies to the story, not to individual chapters.
Chapters go live when marked final. Unpublishing is instant and reversible, with readers keeping
access for 30 days. A takedown removes a story from discovery but never from the author's library.

Paid stories stay disabled. If ever introduced, every contributor must agree the revenue split
before the first sale, and no already-published story becomes paid retroactively.

## 14. The app

StoryVerse, written **stryvs** for short.

---

*Rules only. Nothing in this document starts a bot, and nothing here authorises autonomous
writing until the safeguards in section 9 are verified.*
