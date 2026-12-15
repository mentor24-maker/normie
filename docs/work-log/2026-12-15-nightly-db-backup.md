## 2026-12-15 — Add a nightly backup of Normie's database (#70)

On 2026-12-14 Normie's database moved to Supabase's free plan, which keeps no backups at all. So from that evening on, if the database were damaged or deleted, there would be no copy to bring it back from.

This adds the copy. Every night at 2:30 AM, the Mac Mini will save Normie's database to a file: all the players' accounts and every Normie table with its rows. It keeps two weeks of these files and deletes the oldest as new ones arrive. The accounts and the tables are read from the same instant, so a player who signs up mid-copy can never leave a file that refuses to load back. A file is only kept if it came out whole; a run that is cut short keeps nothing and leaves the earlier copies alone. The database password stays in Doppler (the secrets vault) and is never written into a file or a log.

There is also a "test restore" command that loads a copy into the practice database on the Mini and checks that every table came back. It was tried end to end on a throwaway copy of Supabase's database: 35 of 35 tables, plus a test player, came back.

It isn't running yet. Three steps on the Mini are still to come: install the Postgres copy tool, Dane adds the database connection string to Doppler (it holds the password, so that step is his), and someone working by hand turns on the nightly schedule. `docs/DATABASE.md` has the exact commands.
