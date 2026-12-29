# Normie Polls

Normie is a Next.js app on Vercel with Supabase. The public site serves personality polls and builder-driven pages. The **admin control room** (`/admin`) is protected by Supabase Auth, role-based access, and middleware — used for polls, page builder, gallery, shop, users, team, and CSV import.

## Features

- Sequential poll experience with one answer per poll per visitor session
- Previous poll results shown alongside the current question
- Visual page builder with saved modules and templates
- Protected admin area with roles: `owner`, `admin`, `editor`, `viewer`
- CSV import at `/admin/import` (admin-only)
- CI: typecheck, lint, test, dependency audit, and production build
- Supabase SQL schema and migrations included

## Tech stack

- Next.js App Router
- TypeScript
- Supabase
- Vercel

## 1. Create the local project

Use Node 22 (see `.nvmrc`):

```bash
nvm use
npm install
```

`npm install` uses `legacy-peer-deps` (see `.npmrc`) because Tiptap peer dependencies require it.

Copy the environment template:

```bash
cp .env.example .env.local
```

Fill in:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

## Security: environment secrets

- Never commit `.env`, `.env.local`, or any file containing live keys.
- Keep local secrets only in `.env.local` (already gitignored).
- Treat `SUPABASE_SERVICE_ROLE_KEY` as highly sensitive (server-only).
- If a key is ever exposed (chat screenshot, logs, pasted file, or commit), rotate it immediately.

### Secret rotation checklist (Supabase + Vercel)

1. In Supabase, rotate:
   - `anon` public key
   - `service_role` secret key
2. Update local `.env.local` with the new values.
3. Update the same env vars in Vercel project settings.
4. Redeploy and verify the site and admin flows.
5. Invalidate old keys and confirm old values no longer work.

## 2. Set up Supabase

**New project**

1. Create a new Supabase project.
2. In the SQL Editor, run `supabase/schema.sql` (canonical, idempotent).
3. Optionally run `supabase/seed.sql` for example polls.

**Existing project** (upgrading from an older Normie schema)

1. Run `supabase/migrations/000_incremental.sql`.
2. Run `supabase/migrations/001_legacy_users_split.sql` only if you still have admin accounts stored in `public.users` instead of `team_users`.

**Credentials**

1. In Supabase project settings, copy:
   - Project URL
   - `anon` public key
   - `service_role` secret key

**Auth URLs (required for team invites and Google login)**

1. Set `NEXT_PUBLIC_SITE_URL` in `.env.local` and Vercel to your **primary** domain exactly — including `www` if Vercel redirects apex to www (e.g. `https://www.normie.one`).
2. In Supabase → **Authentication** → **URL configuration**:
   - **Site URL**: same origin as `NEXT_PUBLIC_SITE_URL` (may be the site root). If invites land on `/` with `#access_token=...`, the app forwards that payload to `/admin/auth/callback` automatically.
   - Invite links put auth tokens in the URL **hash** (`#access_token=...`). A redirect from `normie.one` → `www.normie.one` drops that hash and breaks invites unless both hosts match your configured redirect target.
   - **Redirect URLs**: add  
     `https://normie.one/admin/auth/callback`,  
     `https://normie.one/admin?invite=1`,  
     and the same paths for `http://localhost:3000` when developing locally.
3. Invite emails use a Supabase verify link first; after the user clicks, they are sent to `/admin/auth/callback` on your domain.
4. **Invite email design:** copy `supabase/email-templates/invite-user.html` into Supabase → **Authentication** → **Email Templates** → **Invite user** (Message body). Logo image URL: `{{ .SiteURL }}/api/brand/normie-logo` (served from `public/brand/normie-logo.png`). Avoid `/email/*` static paths — they 404 on production Vercel.
5. **Player signup confirmation (builder email templates):**
   - In **Page Builder → Templates**, create/save an **Email** template with **Function** = `Signup Confirmation`. Use `{{ .ConfirmationURL }}` on the confirm button link.
   - Set `RESEND_API_KEY` and `AUTH_EMAIL_FROM` in Vercel / `.env.local` (see `.env.example`). Player register, resend, and forgot-password send through Resend directly from `/api/player/register`, `/api/player/resend-confirmation`, and `/api/player/password-reset` — they do **not** depend on the auth hook.
   - After deploy, open `https://www.normie.one/api/health/auth-email` in a browser (or `https://www.normie.one/api/health`) — `playerSignupEmailReady` should be `true`.
   - `supabase/email-templates/confirm-signup.html` and `supabase/email-templates/reset-password.html` are reference only when no builder template is saved.
6. **Send Email hook (admin invites, and password resets and magic links started from Supabase):** Supabase asks the site to send these by calling `/api/auth/send-email`, so they use the Normie design and the same Resend settings as the player emails. On since December 28, 2026.
   - **Set it up in this order**, so Supabase never calls a site that cannot check the request:
     1. Supabase → **Authentication** → **Auth Hooks** → **Add hook** → **Send Email** → HTTPS → `https://www.normie.one/api/auth/send-email`. Generate the secret, but do not save yet.
     2. In Vercel, set `SEND_EMAIL_HOOK_SECRET` (Production) to the whole secret, including `v1,whsec_`, and deploy again.
     3. Check that `https://www.normie.one/api/health/auth-email` shows `"hookSecretConfigured":true`.
     4. Save the hook as on in Supabase.
   - **If the secret is missing or wrong**, the site refuses Supabase's request (503 when missing, 401 when it does not match) and sends nothing.
   - **Custom SMTP** is not used while the hook is on, so it can stay enabled as a fallback for when the hook is off. Its Resend key must be allowed to send from the domain in its sender address. On December 28, 2026, before the hook was on, invites, resets and magic links all failed; Supabase's log said that key's domain was not verified in Resend.
   - **Two kinds of email are refused** (422): changing an email address, and re-checking identity. No screen on the site starts either one.
   - The hook URL only accepts **POST** from Supabase for sending; opening it in a browser shows the same settings check as the health page.
   - **Checked on December 28, 2026, with the hook on:** an admin invite, a password reset and a magic link each arrived branded, and each link opened the right page (`/admin/dashboard`, `/portal/reset` and `/admin/dashboard`). "Forgot password?" on the site, which does not use the hook, still arrived. The logo did not load in the hook's emails that day, because its address was built from the `site_url` Supabase sends, which is Supabase's own server. The site now uses its own address.

## 3. CSV format

The importer expects a header row like:

```csv
ID,Category,Question,Option_A,Option_B
001,Identity & Psychology,Would you rather be misunderstood or overlooked?,Misunderstood,Overlooked
002,Money & Success,Would you rather succeed early or succeed late?,Early,Late
```

Rules:

- `Category` and `Question` are written to `polls`
- `Option_A`, `Option_B`, and any additional `Option_*` columns are written to `poll_options`
- `ID` is ignored by the importer
- Each row needs at least 2 non-empty option values
- Imported rows are appended in order as new polls

## 4. Run locally

```bash
npm run dev
```

Open:

- Main poll site: [http://localhost:3000](http://localhost:3000)
- Admin login: [http://localhost:3000/admin](http://localhost:3000/admin)
- CSV importer (after sign-in): [http://localhost:3000/admin/import](http://localhost:3000/admin/import)

### Quality checks (local)

```bash
npm run verify        # typecheck, lint, test, audit
npm run verify:full   # verify + production build
```

Optional git hook (runs `verify` before each commit):

```bash
chmod +x .githooks/pre-commit
git config core.hooksPath .githooks
```

## 5. Push to GitHub

Create a repository on GitHub, then run:

```bash
git init
git add .
git commit -m "Initial polling site"
git branch -M main
git remote add origin YOUR_GITHUB_REPO_URL
git push -u origin main
```

## 6. Deploy to Vercel

1. Log into Vercel.
2. Click **Add New > Project**.
3. Import the GitHub repository.
4. In the Vercel project settings, add these environment variables:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
5. Deploy.

Vercel will automatically redeploy when you push updates to GitHub.

## 7. Suggested workflow for future poll uploads

1. Prepare a CSV file.
2. Visit `/admin/import`.
3. Upload the file.
4. Refresh the main poll page and test the sequence.

## Notes

- Database changes belong in `supabase/schema.sql` (new installs) or numbered files under `supabase/migrations/` (upgrades). Avoid one-off SQL files at the repo root.
- Responses are tied to a browser session cookie, so a visitor answers each poll once per browser/session identity.
- Admin APIs require a valid Supabase session and `team_users` role; public poll/contact writes use the anon key where RLS allows it.
- `/admin` and `/preview` are excluded from search indexing via `robots.ts`.

## Repository hygiene and supply chain

- **Lockfile:** Always commit `package-lock.json`. CI uses `npm ci` (never `npm install` in production pipelines).
- **Dependabot:** Weekly PRs for npm and GitHub Actions (`.github/dependabot.yml`). Tiptap packages are ignored — upgrade those manually on the pinned `3.22.5` set.
- **Audit:** `npm run audit:ci` fails on high-or-critical vulnerabilities; moderate issues in transitive deps (e.g. PostCSS via Next) are tracked separately.
- **Security reports:** See [SECURITY.md](SECURITY.md).
- **Do not commit:** `.env.local`, `gemini-code-*.txt`, duplicate `route 2.ts` files, or other local scratch artifacts (see `.gitignore`).

## Observability and incident response

### What is instrumented

- Structured JSON logs (`lib/observability/logger.ts`) with automatic redaction of emails, tokens, and secrets.
- Request correlation via `x-request-id` on every response (set in middleware).
- Public API wrappers on poll and contact routes with centralized 500 logging.
- Health probe at `GET /api/health` (returns `503` when Supabase is unreachable).
- UI error boundaries (`app/error.tsx`, `app/global-error.tsx`) that log digest references.

### Uptime monitoring

Point your monitor (Vercel, Better Stack, UptimeRobot, etc.) at:

```text
GET https://YOUR_DOMAIN/api/health
```

Expect HTTP `200` and `{ "status": "ok" }`. A `503` means the database check failed.

For deploy metadata during an incident, set `HEALTH_CHECK_TOKEN` in Vercel and call:

```bash
curl -s -H "x-health-token: $HEALTH_CHECK_TOKEN" https://YOUR_DOMAIN/api/health
```

### Triage checklist

1. Confirm `/api/health` status and Supabase project health in the dashboard.
2. Check the latest Vercel deployment and function logs; filter by `requestId` from a user report.
3. Verify env vars (`NEXT_PUBLIC_SUPABASE_*`, `SUPABASE_SERVICE_ROLE_KEY`) after any rotation.
4. If polls fail, confirm migrations (`supabase/migrations/000_incremental.sql`) ran on the target database.
5. For admin-only failures, check Supabase Auth status and `team_users` role rows.

### Log levels

Set `LOG_LEVEL` to `debug`, `info`, `warn`, or `error` in Vercel. Default is `info` in production.
