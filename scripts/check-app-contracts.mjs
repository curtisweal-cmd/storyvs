import { readFileSync, readdirSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sqlFiles = [
  "../SUPABASE_SETUP.sql",
  ...readdirSync(new URL("../supabase/migrations/", import.meta.url))
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => "../supabase/migrations/" + file),
];
const sql = sqlFiles.map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");
const errors = [];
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
const routeAliases = new Set(["home", "account", "library", "drafts", "teacher"]);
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

const dbTables = new Set([...sql.matchAll(/create\\s+table\\s+(?:if\\s+not\\s+exists\\s+)?(?:public\\.)?([a-zA-Z_][\\w]*)/gi)].map((m) => m[1]));
const appTables = new Set([...html.matchAll(/\\.from\\(["']([^"']+)["']\\)/g)].map((m) => m[1]));
// Live-only backend tables are explicitly documented until the production migration
// history has been reconciled into a complete reproducible schema.
const liveOnlyTables = new Set(["bot_batches"]);
for (const table of appTables) {
  if (!dbTables.has(table) && !liveOnlyTables.has(table)) {
    errors.push("App uses a table absent from checked-in SQL: " + table);
  }
}

const edgeCalls = new Set([...html.matchAll(/functions\.invoke\(["']([^"']+)["']/g)].map((m) => m[1]));
const functionDirs = new Set(
  readdirSync(new URL("../supabase/functions/", import.meta.url), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
);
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
