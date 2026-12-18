import { readFileSync } from "node:fs";

const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
const inline = scripts.filter(([, attrs]) => !/\bsrc\s*=/.test(attrs)).map(([, , body]) => body);
if (!inline.length) {
  console.error("No inline application script found.");
  process.exit(1);
}
for (const [index, source] of inline.entries()) {
  try {
    // Parse only; do not execute browser-dependent application code.
    new Function(source);
  } catch (error) {
    console.error(`Inline script ${index + 1} has a syntax error:`, error.message);
    process.exitCode = 1;
  }
}
if (!process.exitCode) console.log(`Checked ${inline.length} inline script(s): syntax OK.`);
