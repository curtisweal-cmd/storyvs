#!/bin/sh
# Checks that published stories keep their plans private and that deleting an account leaves nothing, on a throwaway PostgreSQL
# and a stand-in Supabase. Nothing real is touched. It borrows the database setup from scripts/dungeon-test.
set -e
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd)
bin=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
tmp=$(mktemp -d); mkdir "$tmp/pg"; chmod 755 "$tmp"
if [ "$(id -u)" = 0 ]; then who=${PG_USER:-postgres}; chown "$who" "$tmp/pg"; as() { (cd "$tmp/pg" && setpriv --reuid="$who" --regid="$(id -g "$who")" --clear-groups "$@"); }; else as() { "$@"; }; fi
trap 'as "$bin/pg_ctl" -D "$tmp/pg/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
as "$bin/initdb" -D "$tmp/pg/data" -U postgres -A trust -E UTF8 --no-sync >/dev/null
as "$bin/pg_ctl" -D "$tmp/pg/data" -w -l "$tmp/pg/log" -o "-k $tmp/pg -c listen_addresses='' -c fsync=off" start >/dev/null
export PGHOST="$tmp/pg" PGUSER=postgres PGDATABASE=storyvs_test; unset PGPORT PGPASSWORD PGOPTIONS PGSERVICE
sh "$root/scripts/dungeon-test/db.sh" >/dev/null
psql -X -q -c 'truncate auth.users cascade' 2>/dev/null
psql -X -q -v ON_ERROR_STOP=1 -f "$root/sql/live/1-recovery-bin.sql" >/dev/null 2>&1
psql -X -q -v ON_ERROR_STOP=1 -f "$root/supabase/migrations/20261230055737_account_characters.sql" >/dev/null 2>&1
for _ in 1 2; do psql -X -q -v ON_ERROR_STOP=1 -f "$root/supabase/migrations/20261230184414_private_plans_and_account_delete.sql" >/dev/null 2>&1; done
for _ in 1 2; do psql -X -q -v ON_ERROR_STOP=1 -f "$root"/supabase/migrations/*_admin_story_templates.sql >/dev/null; done
psql -X -q -f "$here/templates.sql" 2>&1 | grep -oE 'ok  .*|(ERROR|FAILED).*' | tee "$tmp/out"; if grep -qE 'ERROR|FAILED' "$tmp/out"; then exit 1; fi; grep -q 'plot box' "$tmp/out"
for _ in 1 2; do psql -X -q -v ON_ERROR_STOP=1 -f "$root"/supabase/migrations/*_tavern_chat.sql >/dev/null; done
psql -X -q -f "$here/tavern.sql" 2>&1 | grep -oE 'ok  .*|(ERROR|FAILED).*' | tee "$tmp/out"; if grep -qE 'ERROR|FAILED' "$tmp/out"; then exit 1; fi; grep -q 'its tavern messages' "$tmp/out"
psql -X -q -f "$here/rights.sql" 2>&1 | grep -oE 'ok  .*|(ERROR|FAILED).*' | tee "$tmp/out"; if grep -qE 'ERROR|FAILED' "$tmp/out"; then exit 1; fi; grep -q 'other people' "$tmp/out"
sed 's#^import { createClient } from "npm:.*#const createClient = (globalThis as any).CREATE;#' "$root/supabase/functions/delete-account/index.ts" > "$tmp/fn.ts"; cp "$here/run.ts" "$tmp/"; echo '{"type":"module"}' > "$tmp/package.json"
cd "$tmp" && node --experimental-strip-types --no-warnings run.ts
