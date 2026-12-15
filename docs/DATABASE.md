# Normie's Database

## Backups

Since 2026-12-14 Normie's hosted Supabase project sits in a **free**
Supabase organization. The free plan keeps **no automatic backups** and
offers no backup downloads (https://supabase.com/pricing), so Normie takes
its own: every night at **2:30 AM Mountain time** the Mac Mini copies the
hosted database to a file and keeps the newest **14** (two weeks).

### Where they are

On the Mini, in `~/normie-backups/`:

```
normie-2026-12-15.sql.gz
normie-2026-12-16.sql.gz
...
```

Each file is a gzipped plain SQL script (only the Mini's own user can read
it) holding:

1. the players' accounts: the rows of `auth.users` and `auth.identities`;
2. everything in the `public` schema: every Normie table and its rows.

Not in it: uploaded images in Supabase Storage, sign-in sessions (players
sign in again after a restore), and nothing ever leaves the Mini.

Both parts are read from **one moment** of the database: the script opens
a read-only transaction, shares its snapshot (`pg_export_snapshot()`), and
both `pg_dump` calls read through it (`--snapshot`). So a player who signs up
or deletes their account while the copy runs is either wholly in it or
wholly out of it, and the copy always loads back. (Without that, a profile
could land in the copy without its account, and the restore would refuse
the whole file.)

A copy is only kept when it is whole: the script checks the file is a
readable gzip, is not empty, and that both parts end with `pg_dump`'s
closing line. A run that fails keeps nothing and leaves the earlier copies
alone.

### The pieces

| What | Where |
| --- | --- |
| The backup itself | `scripts/db_backup.sh` (run as `npm run db:backup`) |
| The nightly schedule | `scripts/install_db_backup.sh` (launchd job `com.normie.db-backup`) |
| The restore check | `scripts/db_restore_local.sh` |
| The log | `~/loop-logs/normie-db-backup.log` (lines start `db backup OK` or `db backup FAILED`) |
| The alarm | `scripts/db_backup_check.mjs` (run by the relay; see "The alarm" below) |

### Setting it up on the Mini (once)

These three steps are for Dane, or for a Claude session he starts by hand on
the Mini. A loop lane never does them.

1. **Install `pg_dump` and `psql`** (the standard Postgres copy tool and
   its command line; one package holds both):

   ```bash
   brew install libpq
   ```

   The script finds it where Homebrew puts it, and when several are
   installed it uses the newest. If the hosted database is ever a newer
   Postgres than this `pg_dump`, the script stops with one line naming the
   version to install (e.g. `brew install postgresql@18`).

2. **Add the connection string to Doppler.** It holds the database password,
   so it is a real secret value and Dane's step. In the Supabase dashboard,
   open Normie's project, then **Connect** (or Project Settings, Database),
   and copy the **Session pooler** connection string, with the password
   filled in. (Not the Transaction pooler: the shared snapshot needs one
   connection that stays the same for the whole copy.) Then in Terminal on the Mini:

   ```bash
   doppler secrets set NORMIE_DB_URL --project normie --config dev
   ```

   Paste the string when it asks. It lives only in Doppler: the script reads
   it each time it runs, hands the password to `pg_dump` through the
   environment, and never writes it to a file, the launch file or a log.

3. **Install the nightly job and take a first copy:**

   ```bash
   cd ~/WebApps/normie && ./scripts/install_db_backup.sh && npm run db:backup
   ```

   The last line should start `db backup OK`.

### Checking on it

```bash
cd ~/WebApps/normie && ./scripts/install_db_backup.sh --status
```

It shows whether the job is installed and loaded, how many copies there are,
the newest one, and the last run's line from the log. From the MacBook:

```bash
ssh -t mac-mini.local 'zsh -lc "cd ~/WebApps/normie && ./scripts/install_db_backup.sh --status && ls -lh ~/normie-backups | tail -3"'
```

`--print-plist` shows the launch file without installing anything;
`--uninstall` removes the job and leaves the copies.

### The alarm

You should not have to remember to check. `scripts/db_backup_check.mjs`
looks at the newest copy in `~/normie-backups/` and prints one line:

- `db backup check OK: newest copy normie-2026-12-15.sql.gz (1.2 MB, taken 2026-12-15 02:31 MST), 6 hours ago.`
  when the newest copy is fine (exit 0);
- `db backup check FAILED: ...` (exit 1) when there is **no copy** (or no
  folder), the newest copy is **more than 36 hours old** (a night was
  missed), or it is **less than half the size** of the copy before it (it
  has probably lost tables).

It only reads the folder: it never opens, changes or sends a copy.

It is listed in `spirality.project.json` under `applicationChecks`
(`db-backup-fresh`, every 60 minutes, `alarm: true`). Spirality's relay runs
the checks that are due and posts what changed to Normie's bus, the standing
**Team chat** ticket in Normie's queue (status Live; `busProject` in the same
file). A failure is posted starting `ALARM:`, which also texts Dane; a quiet
Team chat means the copies are fine.

Run it by hand any time:

```bash
cd ~/WebApps/normie && node scripts/db_backup_check.mjs
```

Note: the relay only runs these checks when Normie's relay job runs
Spirality's relay (`~/WebApps/spirality/scripts/run_relay.sh --tick` with
`SPIRALITY_PROJECT` set to this checkout, as Reel Spinner's does). Until
Normie's job is moved over, the check is only run by hand.

#### When the alarm fires

1. Run the check by hand (above) to see the line again.
2. Look at the job and its last run:
   `./scripts/install_db_backup.sh --status`. The log line starting
   `db backup FAILED:` says why (no `pg_dump`, no `NORMIE_DB_URL` in
   Doppler, the database could not be reached, a copy that was not whole).
3. **No copy / stale:** fix what the log names, then take a copy now with
   `npm run db:backup` and run the check again. If the hosted project is
   paused (see "The free plan's pause" below), restore it from the
   Supabase dashboard first.
4. **Shrank:** do not delete anything. Load the small copy into the local
   stack (`./scripts/db_restore_local.sh <file>`, below) and see what is
   missing. If tables really were lost in the hosted database, the copy
   before it is the one to restore from, and that is Dane's decision.

### Restoring a copy into the local stack (to check it)

This loads a copy into the **local** Supabase stack on the Mini, replacing
the local `public` schema and local accounts. It only talks to the local
stack's database container, so it cannot touch the hosted database.

```bash
cd ~/WebApps/normie
supabase start
./scripts/db_restore_local.sh ~/normie-backups/normie-2026-12-15.sql.gz
```

It should end with `restore OK: every table in supabase/schema.sql is in the
copy.` Afterwards, put the local stack back to its usual state with
`supabase db reset`.

Restoring into the **hosted** project after a real loss is a deliberate,
by-hand job: load the file with `psql` against the hosted connection string
into an emptied `public` schema, the same way `db_restore_local.sh` does it
locally. Do it only with Dane's word.

### The free plan's pause

Supabase pauses a free project after about a week without activity
(https://supabase.com/docs/guides/platform/free-project-pausing). The data is
kept while paused and the project can be restored from the dashboard. The
nightly copy connects to the database and reads every Normie table each
night, which counts as activity against that pause. Even so, if the site is
ever found paused, restore it from the dashboard.

The free plan also caps the database at 500 MB.
