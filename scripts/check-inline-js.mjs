import { readFileSync } from "node:fs";

const targets = ["index.html", "backup.html"];
let checked = 0;
for (const target of targets) {
  const html = readFileSync(new URL("../" + target, import.meta.url), "utf8");
  const scripts = [...html.matchAll(/<script\\b([^>]*)>([\\s\\S]*?)<\\/script>/gi)];
  const inline = scripts.filter(([, attrs]) => !/\\bsrc\\s*=/.test(attrs)).map(([, , body]) => body);
  if (!inline.length) {
    console.error(`No inline script found in ${target}.`);
    process.exitCode = 1;
    continue;
  }
  for (const [index, source] of inline.entries()) {
    try {
      // Parse only; do not execute browser-dependent application code.
      new Function(source);
      checked++;
    } catch (error) {
      console.error(`${target} inline script ${index + 1} has a syntax error:`, error.message);
      process.exitCode = 1;
    }
  }
}
if (!process.exitCode) console.log(`Checked ${checked} inline script(s) across ${targets.join(", ")}: syntax OK.`);
