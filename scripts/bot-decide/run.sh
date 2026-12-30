#!/bin/sh
set -e
here=$(cd "$(dirname "$0")" && pwd); tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/t"; cp -r "$here/../../supabase/functions" "$tmp/fn"; cp "$here/run.ts" "$tmp/t/run.ts"; echo '{"type":"module"}' > "$tmp/package.json"
schema="$tmp/schema.sql"
for source in "$here"/../../supabase/migrations/*.sql "$here"/../../sql/live/*.sql; do
  [ "$source" = "$here/../../supabase/migrations/20261224200000_story_bots_phase3.sql" ] && continue
  cat "$source" >> "$schema"
  printf '\n' >> "$schema"
done
cd "$tmp/t" && SCHEMA="$schema" PHASE3="$here/../../supabase/migrations/20261224200000_story_bots_phase3.sql" node --experimental-strip-types --no-warnings run.ts
