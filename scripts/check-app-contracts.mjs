import { readFileSync, readdirSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
// The page's own script files count as the app too: buttons, tables and server calls live there as well.
const scriptFiles = [...html.matchAll(/<script\b[^>]*\bsrc=["']\.\/(assets\/[^"'?]+)/g)].map((m) => m[1]);
const app = [html, ...scriptFiles.map((file) => readFileSync(new URL("../" + file, import.meta.url), "utf8"))].join("\n");
const sqlFiles = [
  "../SUPABASE_SETUP.sql",
  ...readdirSync(new URL("../supabase/migrations/", import.meta.url))
    .filter((file) => file.endsWith(".sql"))
    .sort()
    .map((file) => "../supabase/migrations/" + file),
];
const sql = sqlFiles.map((path) => readFileSync(new URL(path, import.meta.url), "utf8")).join("\n");

// Edge Function source, so RPC calls made from the server are checked too. The
// frontend alone is not a complete picture: payments, story-ai and story-bot all
// call database functions.
const functionDir = new URL("../supabase/functions/", import.meta.url);
const edgeFiles = [];
for (const entry of readdirSync(functionDir, { withFileTypes: true })) {
  if (!entry.isDirectory()) continue;
  const dir = new URL(entry.name + "/", functionDir);
  for (const file of readdirSync(dir)) {
    if (file.endsWith(".ts") || file.endsWith(".js")) edgeFiles.push(new URL(file, dir));
  }
}
const edgeSource = edgeFiles.map((url) => readFileSync(url, "utf8")).join("\n");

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

const functions = new Set([...app.matchAll(/(?:async\s+)?function\s+([A-Za-z_$][\w$]*)\s*\(|^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*=>/gm)].map((m) => m[1] || m[2]));
const handlerRoots = [...app.matchAll(/onclick\s*=\s*["']([^"']+)["']/gi)]
  .map((m) => (m[1].match(/^\s*([A-Za-z_$][\w$]*)\s*\(/) || [])[1])
  .filter(Boolean);
const builtins = new Set(["alert", "confirm", "prompt"]);
for (const name of new Set(handlerRoots)) {
  if (!functions.has(name) && !builtins.has(name)) errors.push("Button calls missing function: " + name);
}

const dbTables = new Set([...sql.matchAll(/create\s+table\s+(?:if\s+not\s+exists\s+)?(?:public\.)?([a-zA-Z_][\w]*)/gi)].map((m) => m[1]));
const appTables = new Set([...app.matchAll(/\.from\(["']([^"']+)["']\)/g)].map((m) => m[1]));
// Live-only backend tables are explicitly documented until the production migration
// history has been reconciled into a complete reproducible schema.
const liveOnlyTables = new Set(["bot_batches", "story_chapter_versions"]);
for (const table of appTables) {
  if (!dbTables.has(table) && !liveOnlyTables.has(table)) {
    errors.push("App uses a table absent from checked-in SQL: " + table);
  }
}

// Every function defined in the checked-in SQL, by lowercase name.
const definedFns = new Set(
  [...sql.matchAll(/create\s+(?:or\s+replace\s+)?function\s+(?:public\.)?([a-zA-Z0-9_]+)\s*\(/gi)]
    .map((m) => m[1].toLowerCase())
);

// Calls that are Postgres builtins or catalog helpers, not StoryVerse RPCs.
const sqlBuiltins = new Set([
  "coalesce", "greatest", "least", "count", "sum", "max", "min", "avg",
  "string_agg", "array_append", "array_length", "regexp_split_to_array",
  "date_trunc", "jsonb_build_object", "to_jsonb", "format", "now",
  "set_config", "current_setting", "has_function_privilege", "pg_get_functiondef",
  "pg_get_function_identity_arguments", "pg_get_function_result", "uuid_generate_v4",
]);

// Database functions that exist in production but whose SQL has never been
// committed. Presence was recorded from the live database in
// BOT-FIXES-REMAINING.md ("Database facts confirmed during this pass").
// Remove a name here as soon as its definition lands in supabase/migrations.
const liveOnlyFunctions = new Set([
  "admin_adjust_credits",
  "append_story_with_versions",
  "approve_story_bot_batch",
  "claim_story_bot_batch",
  "reject_story_bot_batch",
  "save_story_with_versions",
  "sv_activate_beta_plus",
]);

// 1) RP51 drift from code: every .rpc("name") call, in the frontend or in an Edge
//    Function, must resolve to a committed function. This is the class that
//    fails only at runtime, on a payment or a credit spend.
const rpcCalls = new Set([
  ...[...app.matchAll(/\.rpc\(\s*["']([a-zA-Z0-9_]+)["']/g)].map((m) => m[1]),
  ...[...edgeSource.matchAll(/\.rpc\(\s*["']([a-zA-Z0-9_]+)["']/g)].map((m) => m[1]),
]);
for (const name of rpcCalls) {
  if (!definedFns.has(name.toLowerCase()) && !liveOnlyFunctions.has(name.toLowerCase())) {
    errors.push("RPC referenced but not defined in checked-in migrations: " + name);
  }
}

// 2) Drift inside SQL: functions invoked from policies, triggers or other
//    function bodies as public.name(...). is_admin is called this way from five
//    policies and is defined in no committed migration, so an .rpc()-only scan
//    misses the entire admin-privilege path.
//    "public.stories (" also matches this pattern in create table, insert into,
//    references and "create index ... on", so known table names are skipped.
const tableNames = new Set([...dbTables, ...liveOnlyTables].map((name) => name.toLowerCase()));
const sqlCalls = new Set(
  [...sql.matchAll(/\bpublic\.([a-zA-Z0-9_]+)\s*\(/g)].map((m) => m[1])
);
for (const name of sqlCalls) {
  const key = name.toLowerCase();
  if (definedFns.has(key) || sqlBuiltins.has(key) || tableNames.has(key) || liveOnlyFunctions.has(key)) continue;
  errors.push("SQL references a function not defined in checked-in migrations: " + name);
}

const edgeCalls = new Set([...app.matchAll(/functions\.invoke\(["']([^"']+)["']/g)].map((m) => m[1]));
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
console.log("Live-only database functions still missing from migrations:", [...liveOnlyFunctions].filter((name) => !definedFns.has(name)).join(", ") || "none");
console.log("StoryVerse app contract checks passed:", {
  pages: pageIds.size,
  navigationLinks: navTargets.length,
  buttonHandlers: new Set(handlerRoots).size,
  databaseTables: appTables.size,
  rpcCalls: rpcCalls.size,
  sqlFunctionRefs: sqlCalls.size,
  edgeFunctions: edgeCalls.size,
});
