# Alphire UX in Normie's Admin

Normie's admin screens follow the Alphire UX rulebook, the one set of rules for
how every Alphire app looks and reads. It is kept in the private alphire-ux
repository (on the Mini: `/Users/daneofearth/WebApps/alphire-ux/docs/RULEBOOK.md`).
Cite a rule as "Alphire UX 8.7". Reel Spinner's `docs/ALPHIRE_UX.md` and
`test/alphire*.test.js` are the worked examples.

This repository is public, so the rulebook's text and files stay out of it.
Only the base values (the stylesheet below) are copied.

## What it covers, and what it does not

| Follows Alphire UX | Keeps its own rules |
|---|---|
| The admin frame: the slim bar and the screens under it (Home, Polls, Gallery, Shop, Game, Blog, Crypto, Users, Team, Sign In) | The public site, the player portal, the page builder (`/admin/builder`) and anything that previews a public page or poll |

Normie has its own brand, so the public side keeps `.cursorrules` (Style Guide)
as it is. The builder sits inside the admin frame but is left out of the
frame's type rules (`.alphire-admin-builder`); only the bar above it is new.

## Where the values live

`app/styles/14-alphire-admin.css`, imported last by `app/globals.css`. Its
first part is alphire-ux's `css/tokens.css` between two marker comments, with
one change: the selector is `.alphire-admin` (the class on the admin frame in
`app/admin/(protected)/layout.tsx`) instead of `:root`. The rest of the file is
the frame's own rules. Every rule starts with `.alphire-admin`, so nothing
reaches a page outside the admin. Never put a value in `:root`, on a bare tag,
or on a shared class by itself.

Rules in that file use `var(--name)` and write no colour, font size, corner or
gap of their own (Alphire UX 2.1).

`lib/alphire-ux.test.ts`, part of `npm run verify`, fails when:

- any value differs from the recorded one (the failure names it);
- the copy differs from the recorded alphire-ux commit and SHA-256 fingerprint;
- a rule in the file does not start with `.alphire-admin`, or sits in `:root`;
- the file writes a colour or size of its own;
- an admin screen loses its `<h1>` title row, or the frame loses its class.

GitHub's check cannot read the private alphire-ux repository, so the test holds
the commit and fingerprint instead of reading it.

## Taking newer values

1. On the Mini, from the repository folder:

   ```bash
   UX=/Users/daneofearth/WebApps/alphire-ux
   git -C $UX fetch origin
   git -C $UX log -1 --format=%H origin/main -- css/tokens.css
   git -C $UX show origin/main:css/tokens.css | shasum -a 256
   git -C $UX show origin/main:css/tokens.css | sed 's/^:root {/.alphire-admin {/'
   ```

2. Replace everything between the two marker comments in
   `app/styles/14-alphire-admin.css` with that last output.
3. Put the commit (second command) and fingerprint (third) in `COPIED_FROM`,
   and the new values in `EXPECTED_TOKENS`, at the top of
   `lib/alphire-ux.test.ts`.
4. Run `npm run verify`, then look at the admin screens.

A value that is wrong for every app is changed in alphire-ux first, then copied
here.

## Where Normie's admin stands

This first step covers rulebook sections 2 and 4 and the slim bar. Buttons,
forms, messages, dialogs and tables follow in later tickets; until each lands,
those parts keep the classes they have and new work follows the rulebook.

| Rule | Where it stands |
|---|---|
| 2.1 to 2.3 Base values by name | Met in `14-alphire-admin.css`; the older style files keep their literals until their section is adopted |
| 2.5 The system font, black on white | Met on every admin screen except the builder |
| 4.1 One title row, an `<h1>` per screen | Met: Home, Polls (and its create, edit and settings screens), Builder, Gallery, Shop, Game, Blog (and its post editor), Crypto, Users, Team, Sign In |
| 4.2 to 4.3 Plain title, at most one line under it | Met |
| 4.4 to 4.5 Heading levels, no spaced capitals | Met for the page title; the older `panel-label` lines above some inner sections stay until forms and tables are adopted |
| 10.9 A page of links is a compact grid of tiles | Met on Home |
| 1.1 Title Case for buttons and headings | Met for the new bar, titles and tiles |

## Exceptions

- **Root font size.** Normie's `html` is 20px, not 16px, so every size written
  in `rem` draws 25% larger than the rulebook's pixel figures. Changing it would
  change the public site; it stays until the site and admin are separated.
- **The builder.** Its look is Normie's own and stays inside the frame.
- **Older style files.** `01-base.css` to `13-admin.css` keep their literals;
  they shrink as later tickets adopt each section.
