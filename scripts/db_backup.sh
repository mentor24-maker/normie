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
# they are added. docs/DATABASE.md says how to load one back.
#
# The connection string holds the database password, so it is read from the
# environment (Doppler puts it there), split into libpq's PG* variables and
# never put on a command line, in a file or in a log.
#
# Settings, all optional: NORMIE_BACKUP_DIR (default ~/normie-backups),
# NORMIE_BACKUP_KEEP (default 14), PG_DUMP (a pg_dump to use).

set -euo pipefail

BACKUP_DIR="${NORMIE_BACKUP_DIR:-$HOME/normie-backups}"
KEEP="${NORMIE_BACKUP_KEEP:-14}"
CLOSING_LINE='-- PostgreSQL database dump complete'

fail() { echo "db backup FAILED: $*" >&2; exit 1; }
stamp() { TZ=America/Denver date '+%Y-%m-%d %H:%M:%S %Z'; }

# ── pg_dump: on PATH, or where Homebrew keeps it. `brew install libpq` does
# not put it on PATH (Homebrew leaves libpq "keg-only"), so look there too.
find_pg_dump() {
  if [ -n "${PG_DUMP:-}" ]; then echo "$PG_DUMP"; return; fi
  local candidate
  for candidate in \
    "$(command -v pg_dump 2>/dev/null || true)" \
    /opt/homebrew/opt/libpq/bin/pg_dump \
    /usr/local/opt/libpq/bin/pg_dump \
    /opt/homebrew/opt/postgresql@18/bin/pg_dump \
    /opt/homebrew/opt/postgresql@17/bin/pg_dump; do
    if [ -n "$candidate" ] && [ -x "$candidate" ]; then echo "$candidate"; return; fi
  done
}

PG_DUMP_BIN="$(find_pg_dump)"
if [ -z "$PG_DUMP_BIN" ] || [ ! -x "$PG_DUMP_BIN" ]; then
  fail "pg_dump is not installed. Install it with: brew install libpq"
fi
DUMP_MAJOR="$("$PG_DUMP_BIN" --version | sed -E 's/[^0-9]*([0-9]+).*/\1/')"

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
ERR="$(mktemp "${TMPDIR:-/tmp}/normie-db-backup-err.XXXXXX")"
trap 'rm -f "$TMP" "$ERR"' EXIT

echo "db backup START $(stamp) — pg_dump $DUMP_MAJOR, host $PGHOST, into $FINAL"

if ! {
  "$PG_DUMP_BIN" --data-only --table=auth.users --table=auth.identities --no-owner --no-privileges &&
    "$PG_DUMP_BIN" --schema=public --no-owner
} 2>"$ERR" | gzip -9 >"$TMP"; then
  # pg_dump refuses a server newer than itself; say which version to install.
  server="$(sed -nE 's/.*server version: ([0-9]+).*/\1/p' "$ERR" | head -1)"
  if [ -n "$server" ]; then
    fail "pg_dump $DUMP_MAJOR is older than the database (Postgres $server). Install a matching one: brew install postgresql@$server (or brew upgrade libpq)"
  fi
  fail "pg_dump stopped: $(grep -v '^\s*$' "$ERR" | tail -1)"
fi

# ── Whole? gzip must read cleanly, and the last part must end with pg_dump's
# closing line (both parts must have it: a cut-off first part has none).
gzip -t "$TMP" 2>/dev/null || fail "the copy is not a readable gzip file; nothing was kept."
[ -s "$TMP" ] || fail "the copy is empty; nothing was kept."
parts="$(gzip -dc "$TMP" | grep -c -- "^$CLOSING_LINE\$" || true)"
gzip -dc "$TMP" | tail -n 5 | grep -c -- "^$CLOSING_LINE\$" >/dev/null || fail "the copy does not end with pg_dump's closing line, so it is cut off; nothing was kept."
[ "$parts" = "2" ] || fail "the copy holds $parts whole dump part(s), not 2; nothing was kept."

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
