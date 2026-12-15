import { spawnSync } from "node:child_process";
import { chmodSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { gunzipSync } from "node:zlib";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const SCRIPT = path.resolve(__dirname, "db_backup.sh");
const PASSWORD = "s3cr3t p@ss/word";
const URL_WITH_PASSWORD = `postgresql://postgres.abc:${encodeURIComponent(PASSWORD)}@db.example.test:5432/postgres`;

// A stand-in pg_dump: prints a tiny dump (or fails the way FAKE_MODE says)
// and records its arguments and the password it was given, so the tests can
// check the password reached it through the environment and not the command line.
const FAKE_PG_DUMP = `#!/bin/bash
if [ "$1" = "--version" ]; then echo "pg_dump (PostgreSQL) 17.6"; exit 0; fi
echo "$*" >> "$FAKE_LOG"
echo "PGPASSWORD=$PGPASSWORD" >> "$FAKE_LOG"
case "\${FAKE_MODE:-ok}" in
  mismatch)
    echo "pg_dump: error: aborting because of server version mismatch" >&2
    echo "pg_dump: detail: server version: 18.1; pg_dump version: 17.6" >&2
    exit 1 ;;
  cut)
    echo "-- PostgreSQL database dump"
    echo "CREATE TABLE public.polls (id uuid);" ;;
  *)
    echo "-- PostgreSQL database dump"
    echo "CREATE TABLE public.polls (id uuid);"
    echo "-- PostgreSQL database dump complete" ;;
esac
`;

// A stand-in psql for the session that holds the snapshot: answers
// pg_export_snapshot() with a fixed id and records when the transaction ends,
// so the tests can check both dumps ran inside it.
const SNAPSHOT_ID = "00000003-0000001B-1";
const FAKE_PSQL = `#!/bin/bash
while IFS= read -r line; do
  case "$line" in
    *pg_export_snapshot*)
      if [ "\${FAKE_PSQL_MODE:-ok}" = "refuse" ]; then
        echo "psql: error: connection to server failed" >&2; exit 2
      fi
      echo "SNAPSHOT EXPORTED" >> "$FAKE_LOG"
      echo "${SNAPSHOT_ID}" ;;
    COMMIT*) echo "SNAPSHOT RELEASED" >> "$FAKE_LOG" ;;
  esac
done
`;

let work: string;
let backupDir: string;
let fakeDump: string;
let fakeLog: string;

function run(env: Record<string, string | undefined>) {
  const result = spawnSync("bash", [SCRIPT], {
    encoding: "utf8",
    env: {
      PATH: process.env.PATH,
      HOME: work,
      NORMIE_BACKUP_DIR: backupDir,
      PG_DUMP: fakeDump,
      FAKE_LOG: fakeLog,
      NORMIE_DB_URL: URL_WITH_PASSWORD,
      ...env
    }
  });
  return { code: result.status, output: `${result.stdout}${result.stderr}` };
}

function copies(): string[] {
  return readdirSync(backupDir).filter((name) => /^normie-\d{4}-\d{2}-\d{2}\.sql\.gz$/.test(name)).sort();
}

beforeEach(() => {
  work = mkdtempSync(path.join(tmpdir(), "normie-db-backup-"));
  backupDir = path.join(work, "backups");
  fakeDump = path.join(work, "pg_dump");
  fakeLog = path.join(work, "pg_dump.log");
  writeFileSync(fakeDump, FAKE_PG_DUMP);
  chmodSync(fakeDump, 0o755);
  writeFileSync(path.join(work, "psql"), FAKE_PSQL);
  chmodSync(path.join(work, "psql"), 0o755);
});

afterEach(() => {
  rmSync(work, { recursive: true, force: true });
});

describe("scripts/db_backup.sh", () => {
  it("writes a dated, whole copy holding both dump parts", () => {
    const { code, output } = run({});
    expect(code, output).toBe(0);
    expect(output).toContain("db backup OK");
    const [file] = copies();
    expect(file).toBeDefined();
    const text = gunzipSync(readFileSync(path.join(backupDir, file))).toString("utf8");
    expect(text.match(/^-- PostgreSQL database dump complete$/gm)).toHaveLength(2);
    const calls = readFileSync(fakeLog, "utf8");
    expect(calls).toContain("--data-only --table=auth.users --table=auth.identities");
    expect(calls).toContain("--schema=public --no-owner");
  });

  it("reads both parts from one snapshot, held open until both dumps finish", () => {
    const { code, output } = run({});
    expect(code, output).toBe(0);
    const lines = readFileSync(fakeLog, "utf8").split("\n");
    const dumps = lines.filter((line) => line.includes("--no-owner"));
    expect(dumps).toHaveLength(2);
    for (const dump of dumps) expect(dump).toContain(`--snapshot=${SNAPSHOT_ID}`);
    const exported = lines.indexOf("SNAPSHOT EXPORTED");
    const released = lines.indexOf("SNAPSHOT RELEASED");
    expect(exported).toBeGreaterThanOrEqual(0);
    expect(released).toBeGreaterThan(exported);
    for (const dump of dumps) {
      const at = lines.indexOf(dump);
      expect(at).toBeGreaterThan(exported);
      expect(at).toBeLessThan(released);
    }
  });

  it("keeps nothing when the snapshot cannot be opened", () => {
    const { code, output } = run({ FAKE_PSQL_MODE: "refuse" });
    expect(code).not.toBe(0);
    expect(output).toContain("could not open a snapshot");
    expect(copies()).toHaveLength(0);
  });

  it.each(["0", "-1", "two", "07"])("refuses a keep setting of %j before taking a copy", (keep) => {
    const { code, output } = run({ NORMIE_BACKUP_KEEP: keep });
    expect(code).not.toBe(0);
    expect(output).toContain("NORMIE_BACKUP_KEEP must be a whole number of at least 1");
    expect(output).not.toContain("db backup OK");
  });

  it("hands the password to pg_dump in the environment, never on its command line or in the output", () => {
    const { code, output } = run({});
    expect(code, output).toBe(0);
    const calls = readFileSync(fakeLog, "utf8");
    expect(calls).toContain(`PGPASSWORD=${PASSWORD}`);
    const argumentLines = calls.split("\n").filter((line) => !line.startsWith("PGPASSWORD="));
    expect(argumentLines.join("\n")).not.toContain("s3cr3t");
    expect(output).not.toContain("s3cr3t");
  });

  it("keeps the newest 14 when a 15th copy is written", () => {
    run({});
    const [today] = copies();
    for (let day = 1; day <= 14; day += 1) {
      writeFileSync(path.join(backupDir, `normie-2020-01-${String(day).padStart(2, "0")}.sql.gz`), "old");
    }
    expect(copies()).toHaveLength(15);
    const { code, output } = run({});
    expect(code, output).toBe(0);
    const left = copies();
    expect(left).toHaveLength(14);
    expect(left).not.toContain("normie-2020-01-01.sql.gz");
    expect(left).toContain(today);
  });

  it("says in one line what to install when pg_dump is missing", () => {
    const { code, output } = run({ PG_DUMP: path.join(work, "no-such-pg_dump") });
    expect(code).not.toBe(0);
    expect(output.trim().split("\n")).toHaveLength(1);
    expect(output).toContain("brew install libpq");
  });

  it("names the Postgres version to install when pg_dump is older than the database", () => {
    const { code, output } = run({ FAKE_MODE: "mismatch" });
    expect(code).not.toBe(0);
    expect(output).toContain("brew install postgresql@18");
    expect(copies()).toHaveLength(0);
  });

  it("keeps nothing when the dump is cut off", () => {
    const { code, output } = run({ FAKE_MODE: "cut" });
    expect(code).not.toBe(0);
    expect(output).toContain("cut off");
    expect(copies()).toHaveLength(0);
  });

  it("refuses to run without the connection string", () => {
    const { code, output } = run({ NORMIE_DB_URL: undefined });
    expect(code).not.toBe(0);
    expect(output).toContain("NORMIE_DB_URL is not set");
  });
});
