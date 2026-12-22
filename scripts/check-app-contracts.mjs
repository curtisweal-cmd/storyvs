import { readFileSync } from "node:fs";
import { DEFAULT_FORMAT, normalizeStoryContext, randomizeMissingContext, buildPromptContext } from "../lib/story-context.js";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sqlFiles = [
  "../SUPABASE_SETUP.sql",
  "../supabase/migrations/202612180001_storyverse_subscriptions.sql",
  "../supabase/migrations/202612180002_storyverse_core_schema.sql",
  "../supabase/migrations/202612190001_story_plan.sql",
  "../supabase/migrations/202612190001_storyverse_versions.sql",
  "../supabase/migrations/202612190001_storyverse_views_rewards_series.sql",
  "../supabase/migrations/202612200001_story_versions_history.sql",
  "../supabase/migrations/202612200002_purchases_schema.sql",
  "../supabase/migrations/202612200003_trigger_function_hardening.sql",
  "../supabase/migrations/202612200004_collaboration_forums.sql",
  "../supabase/migrations/202612200005_creator_story_views_policy.sql",
  "../supabase/migrations/20261222000300_atomic_story_versions.sql",
  "../supabase/migrations/20261222005900_bot_batch_checkpoint_state.sql",
];
const sql = sqlFiles.map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");
const pipelineFiles = [
  "../supabase/functions/story-save/index.ts",
  "../supabase/functions/story-ai/index.ts",
  "../supabase/functions/story-bot/index.ts",
  "../supabase/functions/story-series/index.ts",
  "../supabase/functions/story-review/index.ts",
];
const pipeline = pipelineFiles.map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");
const errors = [];
const legacyContext = normalizeStoryContext({
  pov: "Third person omniscient",
  tense: "Past tense",
  audience: "Young adult",
  length: "Full-length novel",
  chapterTitle: "Chapter 1",
  cast: [{ name: "Mira", role: "Lead" }],
  chapters: [{ number: 1, title: "Arrival", goal: "Find the map" }],
  points: "Mira discovers the map.",
});
if (legacyContext.pov !== "Third person omniscient" || legacyContext.tense !== "Past"
    || legacyContext.audience !== "Young Adult" || !legacyContext.characters?.includes("Mira")
    || !legacyContext.chapterIdeas?.includes("Arrival") || !legacyContext.plotPoints?.includes("map")) {
  errors.push("Legacy planner fields are not normalized into StoryContext correctly.");
}
const sampleContext = randomizeMissingContext({
  title: "Acceptance Test",
  genre: "Fantasy",
  description: "A test premise used to verify shared story context.",
});
const contextPrompt = buildPromptContext(sampleContext);
for (const field of ["TITLE:", "GENRE:", "DESCRIPTION / PREMISE:", "POINT OF VIEW:", "TENSE:", "INTENDED AUDIENCE:", "BOOK LENGTH:", "CHAPTER HEADING STYLE:", "IMPORTANT CHARACTERS:", "CHAPTER IDEAS:", "PLOT POINTS ALREADY ESTABLISHED:"]) {
  if (!contextPrompt.includes(field)) errors.push("StoryContext prompt is missing: " + field);
}
if (DEFAULT_FORMAT.pov !== "Third person limited" || DEFAULT_FORMAT.tense !== "Past"
    || DEFAULT_FORMAT.audience !== "Adult" || DEFAULT_FORMAT.bookLength !== "Full-length novel"
    || DEFAULT_FORMAT.chapterHeading !== "Chapter 1") {
  errors.push("StoryContext default format values do not match the approved defaults.");
}
const canonicalEnums = randomizeMissingContext({
  pov: "Third-person limited following Liora Vex",
  tense: "Present tense",
  audience: "Adult readers",
  bookLength: "Long full-length novel",
});
if (canonicalEnums.pov !== "Third person limited" || canonicalEnums.tense !== "Present"
    || canonicalEnums.audience !== "Adult" || canonicalEnums.bookLength !== "Full-length novel") {
  errors.push("Free-form planner labels are not normalized to canonical StoryContext enums.");
}
const forbiddenPipelineTokens = [
  "story_" + "chapters",
  "novel_" + "chapters",
  "chapter_" + "index",
  "approved_by_" + "gemini",
];
for (const token of forbiddenPipelineTokens) {
  if (pipeline.includes(token)) errors.push("Active save/read pipeline contains forbidden legacy reference: " + token);
}
const botSource = readFileSync(new URL("../supabase/functions/story-bot/index.ts", import.meta.url), "utf8");
if (!botSource.includes("claim_story_bot_batch") || !botSource.includes("working_state")) {
  errors.push("Automated bot writer is missing its resumable checkpoint mechanism.");
}
for (const stage of ["continuation_plan_generate", "continuation_plan_review", "continuation_plan_revision", "write", "review", "rewrite", "finalize"]) {
  if (!botSource.includes(`"${stage}"`)) errors.push("Bot checkpoint stage is missing: " + stage);
}
if (!botSource.includes("normalizeStoryContext") || !botSource.includes("MAX_WORDS")) {
  errors.push("Bot writer is missing canonical context normalization or chapter word-count limits.");
}
const legacyChapterTables = ["story_" + "chapters", "novel_" + "chapters"];
if (legacyChapterTables.some((table) => html.includes(table))) {
  errors.push("The active app save/read code still references a legacy chapter table.");
}
if (!html.includes("functions.invoke('story-save'")) {
  errors.push("The app is not using the authenticated atomic story-save endpoint.");
}
if (!html.includes("bottom:76px") || !html.includes("id=\"soundDock\"")) {
  errors.push("The non-blocking Read Aloud dock is missing or misplaced.");
}
const ids = [...html.matchAll(/\bid=["']([^"']+)["']/g)].map((m) => m[1]);
const duplicateIds = [...new Set(ids)].filter((id) => ids.filter((x) => x === id).length > 1);
if (duplicateIds.length) errors.push("Duplicate HTML IDs: " + duplicateIds.join(", "));

const pageIds = new Set([...html.matchAll(/<(?:section|div)\b([^>]*)>/gi)]
  .filter((m) => /class=["'][^"']*\bpage\b/.test(m[1]))
  .map((m) => (m[1].match(/\bid=["']([^"']+)["']/) || [])[1])
  .filter(Boolean));
const navTargets = [...html.matchAll(/data-page=["']([^"']+)["']/g)].map((m) => m[1]);
for (const target of navTargets) {
  if (!pageIds.has(target)) errors.push("Navigation target has no page: " + target);
}
const routeAliases = new Set(["home", "account", "library", "drafts", "teacher", "writing", "collaboration"]);
const goTargets = [...html.matchAll(/\bgo\(\s*['"]([^'"]+)['"]/g)].map((m) => m[1]);
for (const target of new Set(goTargets)) {
  if (!pageIds.has(target) && !routeAliases.has(target)) {
    errors.push("Navigation link has no page or alias: " + target);
  }
}

const functions = new Set([...html.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(/g)].map((m) => m[1]));
const handlerRoots = [...html.matchAll(/onclick\s*=\s*["']([^"']+)["']/gi)]
  .map((m) => (m[1].match(/^\s*([A-Za-z_$][\w$]*)\s*\(/) || [])[1])
  .filter(Boolean);
const builtins = new Set(["alert", "confirm", "prompt"]);
for (const name of new Set(handlerRoots)) {
  if (!functions.has(name) && !builtins.has(name)) errors.push("Button calls missing function: " + name);
}

const dbTables = new Set([...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-zA-Z_][\w]*)/gi)].map((m) => m[1]));
const appTables = new Set([...html.matchAll(/\.from\(["']([^"']+)["']\)/g)].map((m) => m[1]));
for (const table of appTables) {
  if (!dbTables.has(table)) errors.push("App uses a table absent from checked-in SQL: " + table);
}

const edgeCalls = new Set([...html.matchAll(/functions\.invoke\(["']([^"']+)["']/g)].map((m) => m[1]));
const functionDirs = new Set(["story-ai", "story-bot", "story-media", "story-narration", "story-series", "storyverse-billing", "storyverse-billing-webhook", "payments", "story-save"]);
for (const name of edgeCalls) {
  if (!functionDirs.has(name)) errors.push("App invokes an undeclared Edge Function: " + name);
}
if (html.includes("/functions/v1/payments/") && !functionDirs.has("payments")) {
  errors.push("Payments endpoint has no payments Edge Function.");
}

if (errors.length) {
  console.error("StoryVerse app contract checks failed:");
  for (const error of errors) console.error(" - " + error);
  process.exit(1);
}
console.log("StoryVerse app contract checks passed:", {
  pages: pageIds.size,
  navigationLinks: navTargets.length,
  buttonHandlers: new Set(handlerRoots).size,
  databaseTables: appTables.size,
  edgeFunctions: edgeCalls.size,
});
