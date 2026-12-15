#!/bin/bash
#
# Take one copy of Normie's hosted database and keep the newest 14.
#
#   npm run db:backup                   # the usual way: Doppler supplies NORMIE_DB_URL
#   ./scripts/install_db_backup.sh      # run it nightly on this machine (launchd)
#
# Since 2026-12-14 Normie's Supabase project sits in a free organization,
# which keeps no backups of its own (NO-10). This script is the backup.
#
# What it writes: ~/normie-backups/normie-YYYY-MM-DD.sql.gz (Mountain-time
# date; a second run on the same day replaces that day's file). Inside is a
# plain SQL script in two parts, each a whole pg_dump:
#   1. the rows of auth.users and auth.identities (the players' accounts),
#      data only, because every Supabase database already has those tables;
#   2. the public schema, tables and rows, which is everything Normie owns.
# Accounts come first so the public tables' links to auth.users hold when
# they are added. Both parts are read from ONE snapshot of the database: a
# psql session opens a read-only transaction, exports its snapshot, and holds
# it open while both pg_dump calls import it (--snapshot). Without that, an
# account created or deleted between the two calls would leave public rows
# pointing at an account the copy does not have, and the restore would fail.
# docs/DATABASE.md says how to load one back.
#
# The connection string holds the database password, so it is read from the
# environment (Doppler puts it there), split into libpq's PG* variables and
# never put on a command line, in a file or in a log.
#
# Settings, all optional: NORMIE_BACKUP_DIR (default ~/normie-backups),
# NORMIE_BACKUP_KEEP (default 14, a whole number of at least 1), PG_DUMP (a
# pg_dump to use; the psql beside it holds the snapshot).

set -euo pipefail

BACKUP_DIR="${NORMIE_BACKUP_DIR:-$HOME/normie-backups}"
KEEP="${NORMIE_BACKUP_KEEP:-14}"
CLOSING_LINE='-- PostgreSQL database dump complete'

fail() { echo "db backup FAILED: $*" >&2; exit 1; }
stamp() { TZ=America/Denver date '+%Y-%m-%d %H:%M:%S %Z'; }

case "$KEEP" in
  '' | 0* | *[!0-9]*) fail "NORMIE_BACKUP_KEEP must be a whole number of at least 1 (it is '$KEEP')." ;;
esac

# ── pg_dump: on PATH, or where Homebrew keeps it. `brew install libpq` does
# not put it on PATH (Homebrew leaves libpq "keg-only"), so look there too.
# Of every one found, take the newest major version: after a "too old"
# message names `brew install postgresql@N`, that new one must win over an
# older libpq.
major_of() { "$1" --version 2>/dev/null | sed -nE 's/[^0-9]*([0-9]+).*/\1/p' | head -1; }

find_pg_dump() {
  if [ -n "${PG_DUMP:-}" ]; then echo "$PG_DUMP"; return; fi
  local candidate major best="" best_major=0 prefix
  for candidate in "$(command -v pg_dump 2>/dev/null || true)" \
    /opt/homebrew/opt/libpq/bin/pg_dump /usr/local/opt/libpq/bin/pg_dump; do
    [ -n "$candidate" ] && [ -x "$candidate" ] || continue
    major="$(major_of "$candidate")"
    if [ -n "$major" ] && [ "$major" -gt "$best_major" ]; then best="$candidate"; best_major="$major"; fi
  done
  for prefix in /opt/homebrew/opt /usr/local/opt; do
    for candidate in "$prefix"/postgresql@*/bin/pg_dump; do
      [ -x "$candidate" ] || continue
      major="$(major_of "$candidate")"
      if [ -n "$major" ] && [ "$major" -gt "$best_major" ]; then best="$candidate"; best_major="$major"; fi
    done
  done
  echo "$best"
}

PG_DUMP_BIN="$(find_pg_dump)"
if [ -z "$PG_DUMP_BIN" ] || [ ! -x "$PG_DUMP_BIN" ]; then
  fail "pg_dump is not installed. Install it with: brew install libpq"
fi
DUMP_MAJOR="$(major_of "$PG_DUMP_BIN")"
# psql comes in the same package as pg_dump (libpq or postgresql@N).
PSQL_BIN="$(dirname "$PG_DUMP_BIN")/psql"
[ -x "$PSQL_BIN" ] || PSQL_BIN="$(command -v psql 2>/dev/null || true)"
if [ -z "$PSQL_BIN" ] || [ ! -x "$PSQL_BIN" ]; then
  fail "psql is not installed (it holds the snapshot both dump parts read). Install it with: brew install libpq"
fi

# ── The connection string, from the environment only.
if [ -z "${NORMIE_DB_URL:-}" ]; then
  fail "NORMIE_DB_URL is not set. Run this through Doppler (npm run db:backup); docs/DATABASE.md says how to add the secret."
fi

# Split the URL into PG* variables with node's URL parser, which decodes a
# percent-encoded password properly. Pairs come back NUL-separated so no value
# is ever word-split, echoed or eval'd.
while IFS= read -r -d '' name && IFS= read -r -d '' value; do
  export "$name=$value"
done < <(node -e '
  let url;
  try { url = new URL(process.env.NORMIE_DB_URL); } catch { process.exit(3); }
  if (!/^postgres(ql)?:$/.test(url.protocol)) process.exit(3);
  const out = {
    PGHOST: url.hostname,
    PGPORT: url.port || "5432",
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.replace(/^\//, "")) || "postgres",
    PGSSLMODE: url.searchParams.get("sslmode") || "require",
  };
  for (const [k, v] of Object.entries(out)) process.stdout.write(`${k}\0${v}\0`);
') || true
if [ -z "${PGHOST:-}" ] || [ -z "${PGUSER:-}" ]; then
  fail "NORMIE_DB_URL is not a postgresql:// connection string (its value is not shown here)."
fi
unset NORMIE_DB_URL

# ── Dump into a temporary file next to the final one, check it, then move it
# into place, so a failed run never leaves a half-written copy under the real
# name.
umask 077
mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"
TODAY="$(TZ=America/Denver date +%Y-%m-%d)"
FINAL="$BACKUP_DIR/normie-$TODAY.sql.gz"
TMP="$(mktemp "$BACKUP_DIR/.normie-$TODAY.XXXXXX")"
WORK="$(mktemp -d "${TMPDIR:-/tmp}/normie-db-backup.XXXXXX")"
ERR="$WORK/err"
HOLDER_PID=""
cleanup() {
  exec 3>&- 2>/dev/null || true
  if [ -n "$HOLDER_PID" ]; then kill "$HOLDER_PID" 2>/dev/null || true; fi
  rm -rf "$TMP" "$WORK"
}
trap cleanup EXIT

echo "db backup START $(stamp) — pg_dump $DUMP_MAJOR, host $PGHOST, into $FINAL"

# ── One snapshot for both parts. A psql session (fed through a named pipe,
# since macOS's bash 3.2 has no coproc) opens a read-only repeatable-read
# transaction and exports its snapshot; it stays open until both dumps end.
# Needs a session connection (Supabase's Session pooler or a direct one),
# not the Transaction pooler.
mkfifo "$WORK/holder.in"
"$PSQL_BIN" -X -q -At -v ON_ERROR_STOP=1 <"$WORK/holder.in" >"$WORK/holder.out" 2>"$WORK/holder.err" &
HOLDER_PID=$!
exec 3>"$WORK/holder.in"
printf '%s\n' \
  'BEGIN ISOLATION LEVEL REPEATABLE READ, READ ONLY;' \
  'SET LOCAL idle_in_transaction_session_timeout = 0;' \
  'SELECT pg_export_snapshot();' >&3

SNAPSHOT=""
for _ in $(seq 1 600); do
  SNAPSHOT="$(grep -m1 -E '^[0-9A-Fa-f]+-[0-9A-Fa-f]+(-[0-9]+)?$' "$WORK/holder.out" 2>/dev/null || true)"
  [ -n "$SNAPSHOT" ] && break
  kill -0 "$HOLDER_PID" 2>/dev/null || break
  sleep 0.1
done
if [ -z "$SNAPSHOT" ]; then
  fail "could not open a snapshot of the database: $(grep -v '^\s*$' "$WORK/holder.err" | tail -1)"
fi

if ! {
  "$PG_DUMP_BIN" --snapshot="$SNAPSHOT" --data-only --table=auth.users --table=auth.identities --no-owner --no-privileges &&
    "$PG_DUMP_BIN" --snapshot="$SNAPSHOT" --schema=public --no-owner
} 2>"$ERR" | gzip -9 >"$TMP"; then
  # pg_dump refuses a server newer than itself; say which version to install.
  server="$(sed -nE 's/.*server version: ([0-9]+).*/\1/p' "$ERR" | head -1)"
  if [ -n "$server" ]; then
    fail "pg_dump $DUMP_MAJOR is older than the database (Postgres $server). Install a matching one: brew install postgresql@$server (or brew upgrade libpq)"
  fi
  fail "pg_dump stopped: $(grep -v '^\s*$' "$ERR" | tail -1)"
fi

# Both dumps are done: end the snapshot's transaction.
printf '%s\n' 'COMMIT;' '\q' >&3
exec 3>&-
wait "$HOLDER_PID" 2>/dev/null || true
HOLDER_PID=""

# ── Whole? gzip must read cleanly, and each of the two parts must carry
# pg_dump's closing line (a part that was cut off has none).
gzip -t "$TMP" 2>/dev/null || fail "the copy is not a readable gzip file; nothing was kept."
[ -s "$TMP" ] || fail "the copy is empty; nothing was kept."
parts="$(gzip -dc "$TMP" | grep -c -- "^$CLOSING_LINE\$" || true)"
[ "$parts" = "2" ] || fail "the copy holds $parts whole dump part(s), not 2, so it is cut off; nothing was kept."

mv -f "$TMP" "$FINAL"
chmod 600 "$FINAL"

# ── Keep the newest $KEEP. Names sort by date, so the oldest come first.
removed=0
count="$(find "$BACKUP_DIR" -maxdepth 1 -name 'normie-????-??-??.sql.gz' | wc -l | tr -d ' ')"
if [ "$count" -gt "$KEEP" ]; then
  while IFS= read -r old; do
    rm -f "$old"; removed=$((removed + 1))
  done < <(find "$BACKUP_DIR" -maxdepth 1 -name 'normie-????-??-??.sql.gz' | sort | head -n "$((count - KEEP))")
fi

size="$(du -h "$FINAL" | cut -f1 | tr -d ' ')"
echo "db backup OK $(stamp) — $FINAL ($size), $((count - removed)) kept, $removed removed"
