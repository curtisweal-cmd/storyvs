#!/bin/sh
set -e
here=$(cd "$(dirname "$0")" && pwd); tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
cp -r "$here/../../supabase/functions" "$tmp/fn"; cp "$here/run.ts" "$tmp/run.ts"; echo '{"type":"module"}' > "$tmp/package.json"
sed -i 's#^import { createClient } from "npm:.*#const createClient = (..._a: any[]): any => (globalThis as any).DB;#' "$tmp/fn/_shared/ai.ts"
sed -i 's#Date.now() - WORKER_STARTED#Date.now() - (globalThis as any).WORKER#' "$tmp/fn/_shared/ai.ts"
# Whether the timers may start a new book is the owner's switch in story-bot. Here each test sets it, so both ways are tried.
grep -q 'if (!TIMERS_START_NEW_BOOKS)' "$tmp/fn/story-bot/index.ts"
sed -i 's#if (!TIMERS_START_NEW_BOOKS)#if ((globalThis as any).NO_NEW_BOOKS)#' "$tmp/fn/story-bot/index.ts"
# The Owl's approval is a switch too: off for the older tests, on for its own.
grep -q '^const OWL_APPROVES = ' "$tmp/fn/story-bot/index.ts"
sed -i '/^const OWL_APPROVES = /d; s#OWL_APPROVES#(globalThis as any).OWL#g' "$tmp/fn/story-bot/index.ts"
# The tests were written for a $2.50 day, so they run with that one. The real number is checked here.
grep -q '^const DAILY_MOST_CENTS = 80;' "$tmp/fn/_shared/ai.ts"
sed -i 's#^const DAILY_MOST_CENTS = 80;#const DAILY_MOST_CENTS = 250;#' "$tmp/fn/_shared/ai.ts"
# Every pretend worker shares this one process, so money held by a worker that "died" is dropped at each reset.
sed -i 's#^let inFlightReserveCents = 0;##; s#inFlightReserveCents#(globalThis as any).HELD#g' "$tmp/fn/_shared/ai.ts"
# Ajv is not installed offline: a stand-in that accepts the config. The schema itself is checked by
# chapterLengthConfig.test.ts (Deno) and the semantic checks still run for real.
sed -i 's#^import Ajv2020 from "npm:.*#class Ajv2020 { constructor(_o: unknown) {} compile(_s: unknown) { return Object.assign((_r: unknown) => true, { errors: null }); } }#' "$tmp/fn/_shared/config/chapterLengthConfig.ts"
cd "$tmp" && node --experimental-strip-types --no-warnings run.ts 2>"$tmp/err" || { cat "$tmp/err"; exit 1; }
