## 2026-12-22 — Update the packages that fail the dependency security audit (NO-15)

Every pull request was failing its check because the security audit found new
warnings in four packages: Next.js, PapaParse (CSV reading), parse5 and semver.
I ran `npm audit fix` so the lockfile now points at the patched versions
(Next.js 16.5.3, PapaParse 5.7.2, parse5 8.1.1, semver 7.8.6). No app code
changed. The audit step of `npm run verify` now reports 0 problems, and tests
and the production build still pass. This unblocks NO-14.
