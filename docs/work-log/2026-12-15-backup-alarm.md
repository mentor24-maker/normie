## 2026-12-15 — Nobody is told when Normie's nightly database backup fails or goes stale (#71)

Normie now has a small checker that looks at the nightly database copies on
the Mac Mini and says, in one line, whether the newest one is fine. It
complains when there is no copy at all, when the newest is more than a day
and a half old (a night was missed), or when it is suddenly less than half
the size of the night before (it has probably lost tables).

Normie also got an alarm channel: a standing "Team chat" ticket in its queue
where the relay posts alarms, which also text Dane. The checker is listed as
one of Normie's health checks so the relay can run it every hour.

Two things are still to do before it is fully automatic: the nightly copy
itself (NO-10) needs its one-time set-up on the Mini, and Normie's relay job
has to move onto Spirality's relay, which is the one that runs health
checks. Until then the checker can be run by hand, and it already says
clearly that there is no copy yet.
