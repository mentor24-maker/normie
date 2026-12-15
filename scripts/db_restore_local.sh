#!/bin/bash
#
# Load one nightly copy into the LOCAL Supabase stack, to check it restores.
#
#   ./scripts/db_restore_local.sh ~/normie-backups/normie-2026-12-15.sql.gz
#
# It REPLACES the local database's public schema and its auth.users rows
# with the copy's. It only ever talks to the local stack's own database
# container (supabase_db_<project_id>, through `docker exec`), so it cannot
# reach the hosted database whatever is in the environment. Put the local
# stack back afterwards with `supabase db reset`.
#
# At the end it lists the copy's public tables beside the tables
# supabase/schema.sql names, and fails if any of schema.sql's are missing.

set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
FILE="${1:-}"

fail() { echo "restore FAILED: $*" >&2; exit 1; }

[ -n "$FILE" ] || { echo "usage: $0 <normie-YYYY-MM-DD.sql.gz>" >&2; exit 2; }
[ -f "$FILE" ] || fail "no such file: $FILE"
gzip -t "$FILE" 2>/dev/null || fail "$FILE is not a readable gzip file."

PROJECT_ID="$(sed -nE 's/^project_id *= *"([^"]+)".*/\1/p' "$REPO/supabase/config.toml" | head -1)"
CONTAINER="${NORMIE_RESTORE_CONTAINER:-supabase_db_$PROJECT_ID}"
if [ "$(docker inspect -f '{{.State.Running}}' "$CONTAINER" 2>/dev/null || true)" != "true" ]; then
  fail "the local Supabase stack is not running (no container $CONTAINER). Start it: supabase start"
fi
# As supabase_admin, the stack's superuser: the copy sets default privileges
# for Supabase's own roles, which the plain postgres role may not do.
psql_local() {
  docker exec -i -e PGOPTIONS='-c client_min_messages=warning' "$CONTAINER" \
    psql -U supabase_admin -h localhost -d postgres -v ON_ERROR_STOP=1 -q "$@"
}

echo "Emptying the local public schema and auth.users in $CONTAINER ..."
# A copy whose public schema was never dropped on the hosted side has no
# CREATE SCHEMA line; give it an empty one to load into.
if gzip -dc "$FILE" | grep -c '^CREATE SCHEMA public;' >/dev/null; then create_schema=""; else create_schema="create schema public;"; fi
psql_local -c "drop schema if exists public cascade; $create_schema truncate auth.users cascade;"

echo "Loading $FILE ..."
gzip -dc "$FILE" | psql_local --single-transaction >/dev/null

# The check: every table schema.sql names must now exist in the local public schema.
restored="$(psql_local -At -c "select table_name from information_schema.tables where table_schema = 'public' and table_type = 'BASE TABLE' order by 1")"
expected="$(grep -ioE '^create table (if not exists )?(public\.)?[a-z_0-9]+' "$REPO/supabase/schema.sql" | sed -E 's/.* //; s/^public\.//' | sort -u)"
missing="$(comm -13 <(echo "$restored" | sort -u) <(echo "$expected"))"
users="$(psql_local -At -c 'select count(*) from auth.users')"

echo "Restored $(echo "$restored" | grep -c . || true) public tables (schema.sql names $(echo "$expected" | grep -c .)) and $users account(s)."
if [ -n "$missing" ]; then
  fail "these schema.sql tables are not in the copy: $(echo "$missing" | xargs)"
fi
echo "restore OK: every table in supabase/schema.sql is in the copy. Put the local stack back with: supabase db reset"
