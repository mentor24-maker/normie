## 2026-12-11 — Add manifestVersion 2 to spirality.project.json so Spirality can run this project's lanes (#69)

Spirality's installer runs a project's loops only when the project's settings file says which format it uses. Normie's file didn't say, so Normie couldn't move onto a Spirality release, and that release is the one with the fix for loops sticking after the Mini restarts. This adds the line.

Normie's copy of the ticket tools was too old to accept that line, so the copy was refreshed from Spirality in the same change. One copied test can't pass in Normie's folder layout, so it is skipped, with the reason written down.

A surprise along the way: the new copied tests make little practice git repositories. When they ran inside Normie's "check before every commit" step, they wrote into Normie's real repository instead. On the Mini that moved the local main branch and switched off its working files. Nothing reached GitHub, and everything was put back by hand. The commit check now clears the settings that caused it before it runs anything.
