#!/bin/sh
# Builds the throwaway database from the saved copy of the live one, runs the Mythic Storyvs Adventures update twice, then its own tests.
# run.sh starts the PostgreSQL it uses. It only ever touches a database called storyvs_test.
set -e; export PGOPTIONS="-c client_min_messages=warning"
cd "$(dirname "$0")/../.."
createdb storyvs_test
q() { psql -X -q -v ON_ERROR_STOP=1 -d storyvs_test "$@"; }
q <<'SQL'
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema cron; create schema net; create schema vault; create schema extensions; create schema storage;
grant usage on schema auth, public to anon, authenticated, service_role;
create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb, created_at timestamptz default now());
-- Who is signed in, as Supabase tells it.
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
create function auth.role() returns text language sql stable as $$ select null::text $$;
create function auth.jwt() returns jsonb language sql stable as $$ select '{}'::jsonb $$;
create table cron.job(jobid bigint generated always as identity primary key, jobname text unique, schedule text, command text, active boolean default true);
create table cron.job_run_details(jobid bigint, end_time timestamptz);
create function cron.schedule(job_name text, schedule text, command text) returns bigint language sql as $$ insert into cron.job(jobname,schedule,command) values ($1,$2,$3) returning jobid $$;
create function cron.alter_job(job_id bigint, schedule text default null, command text default null, database text default null, username text default null, active boolean default null) returns void language sql as $$ update cron.job j set active = coalesce($6, j.active) where j.jobid = $1 $$;
create table storage.buckets(id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]); create table storage.objects(id uuid, bucket_id text, name text, owner uuid); create function storage.foldername(text) returns text[] language sql as $$ select string_to_array($1,'/') $$;
create table vault.decrypted_secrets(name text, decrypted_secret text);
create function net.http_post(url text, headers jsonb, body jsonb, timeout_milliseconds int) returns bigint language sql as $$ select 1::bigint $$;
SQL
# The live database is PostgreSQL 17, which has one more right than 16.
if [ "$(q -Atc 'show server_version_num')" -lt 170000 ]; then sed -E '/^grant maintain on /Id; s/, maintain//Ig; s/maintain, //Ig' test-copy/schema.sql; else cat test-copy/schema.sql; fi | q >/dev/null
# Today's credit and spending code, then the update itself, twice.
q -f supabase/migrations/20261224080000_credit_history_and_story_log.sql >/dev/null; q -f sql/live/4-live-writing.sql >/dev/null
for _ in 1 2; do q -f supabase/migrations/20261230184357_dungeon_games.sql >/dev/null; done; echo "The update ran twice."
out=$(mktemp); trap 'rm -f "$out"' EXIT
unset PGOPTIONS
if q -f scripts/dungeon-test/rights.sql >"$out" 2>&1; then grep -o 'ok  .*' "$out"; echo "All $(grep -c 'NOTICE:  ok' "$out") database tests passed."
else grep -o 'ok  .*' "$out" || true; grep -A4 ERROR "$out"; exit 1; fi
