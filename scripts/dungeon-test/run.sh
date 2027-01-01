#!/bin/sh
# Plays D&D Mode's server code against a throwaway PostgreSQL and a stand-in AI. No key, no cost, nothing real is touched.
#   sh scripts/dungeon-test/run.sh
# It starts a PostgreSQL of its own in a new folder, reached only through that folder, and stops and removes that one at the end.
# PostgreSQL will not run as root, so root hands that part to the user "postgres" (or PG_USER). PG_MODULE can name a node_modules that has "pg".
set -e
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd)
bin=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}; [ -n "$bin" ] || bin=$(dirname "$(command -v initdb)")
tmp=$(mktemp -d); mkdir "$tmp/pg"; chmod 755 "$tmp"
if [ "$(id -u)" = 0 ]; then who=${PG_USER:-postgres}; chown "$who" "$tmp/pg"; as() { (cd "$tmp/pg" && setpriv --reuid="$who" --regid="$(id -g "$who")" --clear-groups "$@"); }; else as() { "$@"; }; fi
trap 'as "$bin/pg_ctl" -D "$tmp/pg/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
as "$bin/initdb" -D "$tmp/pg/data" -U postgres -A trust -E UTF8 --no-sync >/dev/null
as "$bin/pg_ctl" -D "$tmp/pg/data" -w -l "$tmp/pg/log" -o "-k $tmp/pg -c listen_addresses='' -c fsync=off" start >/dev/null
export PGHOST="$tmp/pg" PGUSER=postgres PGDATABASE=storyvs_test; unset PGPORT PGPASSWORD PGOPTIONS PGSERVICE
sh "$here/db.sh"
cp -r "$root/supabase/functions" "$tmp/fn"; cp "$here/run.ts" "$here/writing.ts" "$root/scripts/live-writing-test/supabase-stand-in.mjs" "$tmp/"; echo '{"type":"module"}' > "$tmp/package.json"
if [ -n "$PG_MODULE" ]; then ln -s "$PG_MODULE" "$tmp/node_modules"; else (cd "$tmp" && npm install --silent --no-audit --no-fund pg@8.16.3); fi
sed -i 's#^import { createClient } from "npm:.*#const createClient = (..._a: any[]): any => (globalThis as any).DB;#; s#Date.now() - WORKER_STARTED#((globalThis as any).WORKER_AGE || 0)#' "$tmp/fn/_shared/ai.ts" "$tmp/fn/story-ai/index.ts"
# The server code signs in as service_role, so a right it does not have shows up here.
cd "$tmp" && PGOPTIONS="-c role=service_role" node --experimental-strip-types --no-warnings run.ts
PGOPTIONS="-c role=service_role" node --experimental-strip-types --no-warnings writing.ts
