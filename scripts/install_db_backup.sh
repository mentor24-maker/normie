#!/bin/bash
#
# Install (or remove) the nightly backup of Normie's hosted database on THIS
# machine: a launchd job that runs scripts/db_backup.sh under Doppler every
# night at 2:30 AM Mountain time.
#
#   ./scripts/install_db_backup.sh                # install it here
#   ./scripts/install_db_backup.sh --status       # installed? loaded? newest copy? last run?
#   ./scripts/install_db_backup.sh --print-plist  # show the launch file, install nothing
#   ./scripts/install_db_backup.sh --uninstall    # remove it (the copies stay)
#
# Installing is a step for Dane or a session started by hand on the Mini,
# never a loop lane's. The launch file holds no secret: the job asks Doppler
# for NORMIE_DB_URL each time it runs (docs/DATABASE.md).

set -euo pipefail

REPO="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JOB=db-backup
# 2:30 AM in the machine's own time zone, which install checks is Mountain.
HOUR=2
MINUTE=30
BACKUP_DIR="${NORMIE_BACKUP_DIR:-$HOME/normie-backups}"

# The PATH launchd gives the job; tools are checked against this, not this shell's.
LAUNCHD_PATH="/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin:$HOME/.local/bin"

config_value() { PATH="$LAUNCHD_PATH" node "$REPO/scripts/project_config.mjs" "$1"; }
PREFIX="$(config_value launchdPrefix)"
LOG_DIR="$(config_value logDir)"
SLUG="$(config_value productSlug)"

# shellcheck source=lib/launchd_reload.sh
source "$REPO/scripts/lib/launchd_reload.sh"

LABEL="$PREFIX.$JOB"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$LOG_DIR/$SLUG-$JOB.log"

plist_body() {
  local node
  node="$(PATH="$LAUNCHD_PATH" command -v node || echo node)"
  cat <<PLIST_BODY
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>Label</key>
    <string>$LABEL</string>
    <key>ProgramArguments</key>
    <array>
        <string>$node</string>
        <string>$REPO/loop/scripts/with_doppler.mjs</string>
        <string>$REPO/scripts/db_backup.sh</string>
    </array>
    <key>WorkingDirectory</key>
    <string>$REPO</string>
    <key>StartCalendarInterval</key>
    <dict>
        <key>Hour</key>
        <integer>$HOUR</integer>
        <key>Minute</key>
        <integer>$MINUTE</integer>
    </dict>
    <key>EnvironmentVariables</key>
    <dict>
        <key>PATH</key>
        <string>$LAUNCHD_PATH</string>
        <key>HOME</key>
        <string>$HOME</string>
        <key>NORMIE_BACKUP_DIR</key>
        <string>$BACKUP_DIR</string>
    </dict>
    <key>StandardOutPath</key>
    <string>$LOG</string>
    <key>StandardErrorPath</key>
    <string>$LOG</string>
</dict>
</plist>
PLIST_BODY
}

status() {
  local line newest
  echo "── $JOB ($SLUG)"
  if [ -f "$PLIST" ]; then echo "schedule: INSTALLED at $PLIST"; else echo "schedule: not installed on this machine"; fi
  line="$(loaded_line "$LABEL")"
  if [ -n "$line" ]; then
    echo "loaded:   yes — $line"
    echo "          (columns: PID, last exit code, label. '-' for PID is normal between runs; it runs nightly at $(printf '%02d:%02d' "$HOUR" "$MINUTE").)"
  else
    echo "loaded:   no"
  fi
  newest="$( (find "$BACKUP_DIR" -maxdepth 1 -name 'normie-????-??-??.sql.gz' 2>/dev/null || true) | sort | tail -1)"
  if [ -n "$newest" ]; then
    echo "backups:  $(find "$BACKUP_DIR" -maxdepth 1 -name 'normie-????-??-??.sql.gz' | wc -l | xargs) in $BACKUP_DIR, newest $(basename "$newest") ($(du -h "$newest" | cut -f1 | xargs))"
  else
    echo "backups:  none yet in $BACKUP_DIR"
  fi
  if [ -f "$LOG" ]; then
    echo "log:      $LOG"
    echo "last run: $(grep -E 'db backup (OK|FAILED)' "$LOG" | tail -1 || true)"
  else
    echo "log:      $LOG (nothing written yet)"
  fi
}

install() {
  if [ -f "$REPO/.git" ] && grep -q '^gitdir:.*worktrees' "$REPO/.git" 2>/dev/null; then
    echo "Refusing to install: $REPO is a worktree, and worktrees get deleted when their work ships. Run this from the main checkout." >&2
    exit 1
  fi
  for bin in node doppler gzip; do
    if ! (PATH="$LAUNCHD_PATH" command -v "$bin" >/dev/null); then
      echo "Cannot find $bin on launchd's PATH ($LAUNCHD_PATH) — the job would install and then fail every night." >&2
      exit 1
    fi
  done
  local zone
  zone="$(readlink /etc/localtime 2>/dev/null | sed 's#.*/zoneinfo/##' || true)"
  if [ "$zone" != "America/Denver" ] && [ "$zone" != "America/Boise" ]; then
    echo "WARNING: this machine's clock is set to ${zone:-an unknown zone}, not Mountain time; launchd runs the" >&2
    echo "         job at $(printf '%02d:%02d' "$HOUR" "$MINUTE") of THIS machine's time." >&2
  fi
  chmod +x "$REPO/scripts/db_backup.sh"
  mkdir -p "$HOME/Library/LaunchAgents" "$LOG_DIR"
  plist_body >"$PLIST"
  if ! reload_job "$LABEL" "$PLIST"; then
    echo "FAILED: $LABEL is NOT loaded on this machine. Run this installer again; if it fails the same way, check $0 --status." >&2
    exit 1
  fi
  echo "Installed $LABEL — nightly at $(printf '%02d:%02d' "$HOUR" "$MINUTE") into $BACKUP_DIR (newest 14 kept), log $LOG."
  echo "Take one copy now to check it works: cd $REPO && npm run db:backup"
  echo
  status
}

uninstall() {
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"
  echo "Removed $LABEL from this machine. The copies are left in $BACKUP_DIR."
}

case "${1:-}" in
  --uninstall|--remove) uninstall ;;
  --status)             status ;;
  --print-plist)        plist_body ;;
  ""|--install)         install ;;
  *) echo "usage: $0 [--install | --status | --print-plist | --uninstall]" >&2; exit 2 ;;
esac
