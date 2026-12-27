#!/usr/bin/env bash
# Runs the SQL files in sql/live on the live database, in order (all of them, or the one named in FILES), and checks that no story changed.
# Started only by hand, from the "Update the live database" workflow. Every file is safe to run twice.
set -euo pipefail
: "${SUPABASE_ACCESS_TOKEN:?missing}" "${PROJECT_REF:?missing}"
API="${SUPABASE_API:-https://api.supabase.com}/v1/projects/$PROJECT_REF/database/query"
OUT="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
reply=$(mktemp)

run() { # $1: file with SQL. The answer lands in $reply.
  local code
  code=$(jq -Rs '{query: .}' "$1" | curl -sS -o "$reply" -w '%{http_code}' -X POST "$API" \
    -H "Authorization: Bearer $SUPABASE_ACCESS_TOKEN" -H 'Content-Type: application/json' --data-binary @-)
  if [[ "$code" != 2* ]]; then
    echo "Supabase answered $code: $(jq -r '.message // .' "$reply" | head -c 600)"
    return 1
  fi
}
stories() {
  local q; q=$(mktemp)
  echo "select count(*) as n, md5(coalesce(string_agg(md5(to_jsonb(s)::text), '' order by id), '')) as h from public.stories s" > "$q"
  run "$q" && jq -r '.[0] | "\(.n) \(.h)"' "$reply"
}

before=$(stories) || { echo "$before"; echo "Nothing was changed." | tee -a "$OUT"; exit 1; }
for file in sql/live/${FILES:-*}.sql; do
  echo "Running $file"
  if ! run "$file"; then
    echo "**$file did not run, and nothing from it was kept.** Send Claude a screenshot of this page." | tee -a "$OUT"
    exit 1
  fi
  jq -c '.[0]' "$reply"
done
after=$(stories)
if [[ "$before" == "$after" ]]; then
  echo "**Done.** The update is in. All ${after%% *} stories are exactly as they were." | tee -a "$OUT"
else
  echo "**The update is in.** A story was saved, added or removed during the run (${before%% *} before, ${after%% *} now), so Claude should compare them." | tee -a "$OUT"
fi
