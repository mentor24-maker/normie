#!/usr/bin/env node
//
// Is Normie's nightly database copy still being taken? (NO-11)
//
//   node scripts/db_backup_check.mjs            # looks in ~/normie-backups
//   node scripts/db_backup_check.mjs <folder>   # looks in another folder
//
// scripts/db_backup.sh writes one copy a night, normie-YYYY-MM-DD.sql.gz, into
// ~/normie-backups (or NORMIE_BACKUP_DIR). This looks at the newest one and
// prints ONE line:
//   - exit 0, "db backup check OK: ..." when the newest copy is fine;
//   - exit 1, "db backup check FAILED: ..." when there is no copy, the newest
//     is more than 36 hours old, or it is less than half the size of the copy
//     before it (a copy that suddenly shrinks has probably lost tables).
// The relay runs it (applicationChecks in spirality.project.json) and posts a
// failure to Normie's Team chat ticket. It only reads the folder; it never
// opens, changes or sends a copy. docs/DATABASE.md, "When the alarm fires".

import { readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const MAX_AGE_HOURS = 36;
export const COPY_NAME = /^normie-\d{4}-\d{2}-\d{2}\.sql\.gz$/;

const HOUR_MS = 60 * 60 * 1000;

/** A byte count the way Dane reads it: "812 KB", "1.4 MB". */
export function readableSize(bytes) {
  if (bytes < 1024) return `${bytes} bytes`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** A moment in Mountain time: "2026-12-15 02:31 MST". */
function mountainTime(ms) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Denver",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
    timeZoneName: "short"
  }).formatToParts(new Date(ms));
  const get = (type) => parts.find((p) => p.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")} ${get("timeZoneName")}`;
}

function hoursAgo(ms, now) {
  const hours = (now - ms) / HOUR_MS;
  return hours < 1 ? "under an hour ago" : `${Math.floor(hours)} hours ago`;
}

/**
 * Look at the copies in `dir` and say whether the newest is fine.
 * Returns `{ ok, line }`; never throws.
 */
export function checkBackups({ dir, now = Date.now() }) {
  let names;
  try {
    names = readdirSync(dir);
  } catch (err) {
    const why = err && err.code === "ENOENT" ? "does not exist" : `could not be read (${err?.code ?? err})`;
    return { ok: false, line: `db backup check FAILED: there is no database copy: the folder ${dir} ${why}.` };
  }

  // Names carry the date, so they sort oldest first.
  const copies = [];
  for (const name of names.filter((n) => COPY_NAME.test(n)).sort()) {
    try {
      const s = statSync(path.join(dir, name));
      if (s.isFile()) copies.push({ name, size: s.size, mtimeMs: s.mtimeMs });
    } catch {
      // Removed between the listing and the look (the nightly job pruning): skip it.
    }
  }

  if (copies.length === 0) {
    return { ok: false, line: `db backup check FAILED: there is no database copy in ${dir}.` };
  }

  const newest = copies[copies.length - 1];
  const before = copies.length > 1 ? copies[copies.length - 2] : null;
  const what = `${newest.name} (${readableSize(newest.size)}, taken ${mountainTime(newest.mtimeMs)})`;

  if (now - newest.mtimeMs > MAX_AGE_HOURS * HOUR_MS) {
    return {
      ok: false,
      line: `db backup check FAILED: the newest database copy is stale: ${what} is ${hoursAgo(newest.mtimeMs, now)}, more than ${MAX_AGE_HOURS} hours.`
    };
  }

  if (before && newest.size * 2 < before.size) {
    return {
      ok: false,
      line: `db backup check FAILED: the newest database copy shrank: ${what} is less than half of ${before.name} (${readableSize(before.size)}).`
    };
  }

  return { ok: true, line: `db backup check OK: newest copy ${what}, ${hoursAgo(newest.mtimeMs, now)}.` };
}

function main() {
  const dir = process.argv[2] || process.env.NORMIE_BACKUP_DIR || path.join(homedir(), "normie-backups");
  const { ok, line } = checkBackups({ dir });
  console.log(line);
  process.exitCode = ok ? 0 : 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
