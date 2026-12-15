import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { checkBackups } from "./db_backup_check.mjs";

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), "db_backup_check.mjs");
const HOUR = 60 * 60 * 1000;
const NOW = Date.parse("2026-12-15T16:00:00Z");

let dir;

/** Put a copy of `bytes` bytes in the folder, last written `hoursOld` hours before NOW. */
function copy(name, bytes, hoursOld) {
  const file = path.join(dir, name);
  writeFileSync(file, Buffer.alloc(bytes));
  const when = new Date(NOW - hoursOld * HOUR);
  utimesSync(file, when, when);
}

function expectOneLine(line) {
  expect(line).not.toContain("\n");
  expect(line.length).toBeGreaterThan(0);
}

beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), "normie-backup-check-"));
});

afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

describe("db_backup_check", () => {
  it("passes a fresh copy", () => {
    copy("normie-2026-12-14.sql.gz", 1000, 30);
    copy("normie-2026-12-15.sql.gz", 1100, 6);
    const r = checkBackups({ dir, now: NOW });
    expect(r.ok).toBe(true);
    expectOneLine(r.line);
    expect(r.line).toMatch(/^db backup check OK: newest copy normie-2026-12-15\.sql\.gz/);
  });

  it("passes a first copy with none before it", () => {
    copy("normie-2026-12-15.sql.gz", 1000, 2);
    expect(checkBackups({ dir, now: NOW }).ok).toBe(true);
  });

  it("fails when the folder holds no copy", () => {
    writeFileSync(path.join(dir, "notes.txt"), "not a copy");
    const r = checkBackups({ dir, now: NOW });
    expect(r.ok).toBe(false);
    expectOneLine(r.line);
    expect(r.line).toMatch(/^db backup check FAILED: there is no database copy in /);
  });

  it("fails when the folder does not exist", () => {
    const r = checkBackups({ dir: path.join(dir, "missing"), now: NOW });
    expect(r.ok).toBe(false);
    expectOneLine(r.line);
    expect(r.line).toMatch(/there is no database copy: the folder .* does not exist/);
  });

  it("fails when the newest copy is more than 36 hours old", () => {
    copy("normie-2026-12-13.sql.gz", 1000, 37);
    const r = checkBackups({ dir, now: NOW });
    expect(r.ok).toBe(false);
    expectOneLine(r.line);
    expect(r.line).toMatch(/^db backup check FAILED: the newest database copy is stale: normie-2026-12-13\.sql\.gz/);
    expect(r.line).toContain("37 hours ago");
  });

  it("fails when the newest copy is less than half the one before it", () => {
    copy("normie-2026-12-14.sql.gz", 1000, 30);
    copy("normie-2026-12-15.sql.gz", 499, 6);
    const r = checkBackups({ dir, now: NOW });
    expect(r.ok).toBe(false);
    expectOneLine(r.line);
    expect(r.line).toMatch(/^db backup check FAILED: the newest database copy shrank: normie-2026-12-15\.sql\.gz/);
    expect(r.line).toContain("normie-2026-12-14.sql.gz");
  });

  it("passes a copy exactly half the size of the one before it", () => {
    copy("normie-2026-12-14.sql.gz", 1000, 30);
    copy("normie-2026-12-15.sql.gz", 500, 6);
    expect(checkBackups({ dir, now: NOW }).ok).toBe(true);
  });

  it("takes the newest copy by its date, not by when the file was touched", () => {
    copy("normie-2026-12-15.sql.gz", 1000, 40);
    copy("normie-2026-12-01.sql.gz", 1000, 1);
    expect(checkBackups({ dir, now: NOW }).ok).toBe(false);
  });

  it("run as a command: one line and exit 1 on an empty folder, exit 0 on a fresh copy", () => {
    const empty = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    expect(empty.status).toBe(1);
    expect(empty.stdout.trim().split("\n")).toHaveLength(1);
    expect(empty.stdout).toMatch(/there is no database copy/);

    writeFileSync(path.join(dir, "normie-2026-12-15.sql.gz"), Buffer.alloc(10));
    const fresh = spawnSync(process.execPath, [SCRIPT, dir], { encoding: "utf8" });
    expect(fresh.status).toBe(0);
    expect(fresh.stdout.trim().split("\n")).toHaveLength(1);
    expect(fresh.stdout).toMatch(/^db backup check OK/);
  });
});
