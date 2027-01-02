#!/bin/sh
# Plays the shared world's server side on a throwaway PostgreSQL. Nothing real is touched.
set -e
here=$(cd "$(dirname "$0")" && pwd); root=$(cd "$here/../.." && pwd)
bin=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin 2>/dev/null | sort -V | tail -1)}
tmp=$(mktemp -d); mkdir "$tmp/pg"; chmod 755 "$tmp"
if [ "$(id -u)" = 0 ]; then who=${PG_USER:-postgres}; chown "$who" "$tmp/pg"; as() { (cd "$tmp/pg" && setpriv --reuid="$who" --regid="$(id -g "$who")" --clear-groups "$@"); }; else as() { "$@"; }; fi
trap 'as "$bin/pg_ctl" -D "$tmp/pg/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
as "$bin/initdb" -D "$tmp/pg/data" -U postgres -A trust -E UTF8 --no-sync >/dev/null
as "$bin/pg_ctl" -D "$tmp/pg/data" -w -l "$tmp/pg/log" -o "-k $tmp/pg -c listen_addresses='' -c fsync=off" start >/dev/null
export PGHOST="$tmp/pg" PGUSER=postgres PGDATABASE=storyvs_test; unset PGPORT PGPASSWORD PGOPTIONS PGSERVICE
createdb storyvs_test
psql -X -q -v ON_ERROR_STOP=1 -c "create role anon; create role authenticated; create role service_role; create schema auth; grant usage on schema auth, public to anon, authenticated; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as \$\$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid \$\$;"
for f in server parties deepshelf ironholds nine_lands world; do for _ in 1 2; do psql -X -q -v ON_ERROR_STOP=1 -f "$root"/supabase/migrations/*_expanse_$f.sql 2>&1 | grep -vE 'already exists, skipping|does not exist, skipping' || true; done; done
psql -X -q -f "$here/tests.sql" 2>&1 | grep -oE 'ok  .*|(ERROR|FAILED).*' | tee "$tmp/out"; if grep -qE 'ERROR|FAILED' "$tmp/out"; then exit 1; fi; grep -q 'takes its hero' "$tmp/out"
