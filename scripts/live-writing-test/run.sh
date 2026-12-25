#!/bin/sh
# Runs the live-writing server code against a throwaway PostgreSQL and a stand-in AI. No key, no cost, nothing real is touched.
set -e
here=$(cd "$(dirname "$0")" && pwd); sh "$here/db.sh"
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r "$here/../../supabase/functions" "$tmp/fn"; cp "$here/run.ts" "$here/supabase-stand-in.mjs" "$tmp/"; echo '{"type":"module"}' > "$tmp/package.json"
if [ -n "$PG_MODULE" ]; then ln -s "$PG_MODULE" "$tmp/node_modules"; else (cd "$tmp" && npm install --silent --no-audit --no-fund pg@8.16.3); fi
sed -i 's#^import { createClient } from "npm:.*#const createClient = (..._a: any[]): any => (globalThis as any).DB;#' "$tmp/fn/_shared/ai.ts"
sed -i 's#Date.now() - WORKER_STARTED#((globalThis as any).WORKER_AGE || 0)#' "$tmp/fn/_shared/ai.ts"
sed -i 's#^import Ajv2020 from "npm:.*#class Ajv2020 { constructor(_o: unknown) {} compile(_s: unknown) { return Object.assign((_r: unknown) => true, { errors: null }); } }#' "$tmp/fn/_shared/config/chapterLengthConfig.ts"
cd "$tmp" && node --experimental-strip-types --no-warnings run.ts
