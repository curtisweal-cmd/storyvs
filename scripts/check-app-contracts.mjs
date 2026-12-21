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

// RPC drift: every .rpc("name") call, in the frontend or in an Edge Function,
// must resolve to a function defined in a checked-in migration. Without this,
// a renamed or uncommitted RPC fails only at runtime, on a payment or a credit
// spend, which is the worst place to find it.
const rpcCalls = new Set([
  ...[...html.matchAll(/\.rpc\(\s*["']([a-zA-Z0-9_]+)["']/g)].map((m) => m[1]),
  ...[...edgeSource.matchAll(/\.rpc\(\s*["']([a-zA-Z0-9_]+)["']/g)].map((m) => m[1]),
]);
const rpcCases = [];
for (const name of rpcCalls) {
  const re = new RegExp("create\\s+(?:or\\s+replace\\s+)?function\\s+(?:public\\.)?" + name + "\\s*\\(", "i");
  if (!re.test(sql)) rpcCases.push(name);
}
for (const name of rpcCases) {
  errors.push("RPC referenced but not defined in checked-in migrations: " + name);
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
  rpcCalls: rpcCalls.size,
  edgeFunctions: edgeCalls.size,
});
