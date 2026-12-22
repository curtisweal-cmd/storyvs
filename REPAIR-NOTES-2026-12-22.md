# StoryVerse — owner-reported repair pass, 22 December 2026

## Owner's latest report
- The new visual theme was not apparent across the app; every screen needs the same complete visual treatment.
- Planner chooser fields numbered 2, 3, 4, 6 and 7 were reported as not saving/connecting.
- Read Aloud was reported as not working.
- Hide the public Story Suggestion board. Leave Collaboration Forums untouched.
- Remove the small subtitle beneath the StoryVerse logo and remove the informational AI Writing Studio panel from Account; retain actual AI writing actions.
- Put the plot planner first and manuscript format beneath it; keep both in one saved story settings object shared with AI.
- Revisit pricing for profitable margins; no price change is authorised until the pricing target and actual cost basis are established.

## Changes in this commit
- App-wide palette and component overrides, with the writing manuscript remaining parchment.
- Story Suggestions card hidden; forum markup and functions unchanged.
- Account header subtitle and AI Studio information panel removed; inert inline AI Studio block removed from Write; floating writing and Read Aloud tools remain.
- Tone, POV, tense, content level and pacing controls added to the story settings and included in story_plan.
- Eleven manuscript-format controls added beneath the plot planner, persisted inside story_plan.format, restored on story load, and applied to editor typography/alignment where the phone editor can represent them.
- Shared StoryContext now normalizes tone, content level, pacing and manuscript format.
- story-ai serializes nested format data into its prompt; the writing-teacher mode is retired.
- Service-worker cache version incremented to v27.

## Evidence and limits
- The live database schema already has stories.story_plan and story_versions.story_plan as JSONB; no schema migration was needed.
- This commit does not prove phone save/reopen, voice playback, print export, or profitable pricing. Those require live acceptance/cost evidence.
- Collaboration Forum code was intentionally not changed.


## Follow-up implementation — 22 December 2026
- The five planner text areas (Main character, Conflict, Setting, Important characters, Chapter ideas) were already captured in the shared plan object. Source review found two save-path faults that could explain the reported behavior: a version-history error aborted the main story save, and a signed-in owner could manually save an existing phone-only draft only to the device. Both paths are corrected; cloud autosave now displays the actual error text and preserves publication state.
- The writing screen order is plot/planner first, format and writing rules beneath it, then manuscript and assistant. The inline AI Studio block is removed from source; floating AI writing actions remain.
- Read Aloud now checks Android/Web Speech API variants, clears stale utterances, resumes speech, and advances between sentence chunks with a short queue delay. This is a code-level correction only; actual phone playback remains unverified.
- The AI writing-teacher mode returns HTTP 410; no teacher assistant UI remains. The Forum was not changed.
- Still outstanding: phone save/force-close/reopen and web match; actual Read Aloud playback; print page-size/margins/paragraph/export application; Dialogue, Creative Freedom and Ending controls from the full writing-rules specification; profitable pricing after cost tracking.
- Pricing inspection: Plus is currently displayed at $6.99 CAD/month. Credit pack configuration is $2.99/30, $7.99/100 and $19.99/300 credits, but the payment links are Stripe test links and the payments endpoint suppresses the packs while test links are configured. App-level story-ai calls are not recorded in ai_spend, so reliable gross-margin pricing cannot yet be calculated.
