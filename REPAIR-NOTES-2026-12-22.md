# StoryVerse — owner-reported repair pass, 22 December 2026

## Owner's latest report
- The new visual theme was not apparent across the app; every screen needs the same complete visual treatment.
- Planner chooser fields numbered 2, 3, 4, 6 and 7 were reported as not saving/connecting.
- Read Aloud was reported as not working.
- Hide the public Story Suggestion board. Leave Collaboration Forums untouched.
- Remove the small subtitle beneath the StoryVerse logo and remove the informational AI Writing Studio panel from Account; retain actual AI writing actions.
- Put manuscript format before the plot planner and connect format and story-direction choices to the saved story plan and AI context.
- Revisit pricing for profitable margins; no price change is authorised until the pricing target and actual cost basis are established.

## Changes in this commit
- App-wide palette and component overrides, with the writing manuscript remaining parchment.
- Story Suggestions card hidden; forum markup and functions unchanged.
- Account header subtitle and AI Studio information panel removed; AI writing tools remain.
- Tone, POV, tense, content level and pacing controls added to the story settings and included in story_plan.
- Eleven manuscript-format controls added above the planner, persisted inside story_plan.format, restored on story load, and applied to editor typography/alignment where the phone editor can represent them.
- Shared StoryContext now normalizes tone, content level, pacing and manuscript format.
- story-ai serializes nested format data into its prompt; the writing-teacher mode is retired.
- Service-worker cache version incremented to v27.

## Evidence and limits
- The live database schema already has stories.story_plan and story_versions.story_plan as JSONB; no schema migration was needed.
- This commit does not prove phone save/reopen, voice playback, print export, or profitable pricing. Those require live acceptance/cost evidence.
- Collaboration Forum code was intentionally not changed.
