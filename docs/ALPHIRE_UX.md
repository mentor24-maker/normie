# Alphire UX in Normie's Admin

Normie's admin screens follow the Alphire UX rulebook, the one set of rules for
how every Alphire app looks and reads. It is kept in the private alphire-ux
repository (on the Mini: `/Users/daneofearth/WebApps/alphire-ux/docs/RULEBOOK.md`).
Cite a rule as "Alphire UX 8.7". Reel Spinner's `docs/ALPHIRE_UX.md` and
`test/alphire*.test.js` are the worked examples.

This repository is public, so the rulebook's text and files stay out of it.
Only the shared base values (the stylesheet below) are copied.

**Shared rules, Normie's own colours (Dane, 2026-12-25).** How a screen works,
its sizes and its spacing follow the rulebook. Its colours, font and corners
are Normie's, set under the shared names. No Alphire colour is brought in.

## What it covers, and what it does not

| Follows Alphire UX | Keeps its own rules |
|---|---|
| The admin frame: the slim bar and the screens under it (Home, Polls, Gallery, Shop, Game, Blog, Crypto, Users, Team, Sign In) | The public site, the player portal, the page builder (`/admin/builder`) and anything that previews a public page or poll |

Normie has its own brand, so the public side keeps `.cursorrules` (Style Guide)
as it is. The builder sits inside the admin frame but is left out of the
frame's type rules (`.alphire-admin-builder`); only the bar above it is new.

## Where the values live

`app/styles/14-alphire-admin.css`, imported last by `app/globals.css`. Its
first part sets every base-value name under `.alphire-admin` (the class on the
admin frame in `app/admin/(protected)/layout.tsx`), never in `:root`, in two
groups:

- **Shared:** text sizes, line heights, spacing, control and field sizes, and
  the code font. The same as alphire-ux's `css/tokens.css`.
- **Look:** every colour, `--font-sans` and the `--radius-*` corners. Normie's
  own, from `app/styles/01-base.css` and what the admin showed before:
  Arial, ink `#091018`, blues from `#0e6880` to `#0a8fc4`, greens, and rounded
  pill buttons.

The rest of the file is the frame's own rules. Every rule starts with
`.alphire-admin`, so nothing reaches a page outside the admin. Rules use
`var(--name)` and write no colour, font size, corner or gap of their own
(Alphire UX 2.1).

`lib/alphire-ux.test.ts`, part of `npm run verify`, fails when:

- a shared value differs from the recorded one (the failure names it), or the
  shared values differ from the recorded alphire-ux commit's SHA-256
  fingerprint;
- a look name has no value, or a name is in neither group;
- text on its background falls below 4.5 to 1 (inks on every surface, white on
  each button colour and hover, status, table heading and filter pairs).
  Changing a look value to another readable colour does not fail it;
- a rule in the file does not start with `.alphire-admin`, or sits in `:root`;
- an admin screen loses its `<h1>` title row, or the frame loses its class.

GitHub's check cannot read the private alphire-ux repository, so the test holds
the commit and fingerprint instead of reading it.

## Taking newer shared values

1. On the Mini, from the repository folder:

   ```bash
   UX=/Users/daneofearth/WebApps/alphire-ux
   git -C $UX fetch origin
   git -C $UX log -1 --format=%H origin/main -- css/tokens.css
   git -C $UX show origin/main:css/tokens.css
   ```

2. Copy each new value for a shared name into the shared group of
   `app/styles/14-alphire-admin.css` and into `SHARED_TOKENS` in
   `lib/alphire-ux.test.ts`. Leave the look group alone.
3. Put the commit (second command) in `COPIED_FROM`, with the new fingerprint:
   the SHA-256 of the shared lines, each written `--name: value;` plus a
   newline, sorted by name. The test prints the fingerprint it computed when
   they differ.
4. Run `npm run verify`, then look at the admin screens.

A value that is wrong for every app is changed in alphire-ux first, then copied
here.

## Colours darker than the brand's

White on Normie's light blue `#17b7ee` is 2.32 to 1, on `#0a8fc4` 3.66, and on
the green `#22a06b` 3.33; all fail 4.5. So buttons, the table heading and the
selected tab use darker shades of the same hues:

| Use | Normie brand colour | Admin shade (white text) |
|---|---|---|
| Main action, table heading, selected tab, links | `#17b7ee` / `#0a8fc4` | `#0e6880` (6.34), hover `#0a4d66` |
| Save | `#22a06b` | `#1a7a4c` (5.34), hover `#13613c` |
| Delete | `#9f2d2d` (`--error`) | `#9f2d2d` (7.27), hover `#7d2222` |

The brand colours stay on the public site, the portal and the builder. Save is
still green and Delete still red, so their meaning holds.

## Where Normie's admin stands

This covers rulebook sections 1 to 4, 6 to 9 and the parts of 10 that apply, the slim bar, and forms (6), on every admin screen except the builder. The final check (NO-23) is the table under "Rule by rule, sections 1 to 10" below; the rows here say how each part was built.

| Rule | Where it stands |
|---|---|
| 2.1 to 2.3 Base values by name | Met in `14-alphire-admin.css`; the older style files keep their literals until their section is adopted |
| 2.5 One font, dark text on white | Met on every admin screen except the builder, in Normie's own font (Arial) and ink |
| 4.1 One title row, an `<h1>` per screen | Met: Home, Polls (and its create, edit and settings screens), Builder, Gallery, Shop, Game, Blog (and its post editor), Crypto, Users, Team, Sign In |
| 4.2 to 4.3 Plain title, at most one line under it | Met |
| 4.4 to 4.5 Heading levels, no spaced capitals | Met for the page title; the older `panel-label` lines above some inner sections stay until forms and tables are adopted |
| 10.9 A page of links is a compact grid of tiles | Met on Home |
| 3.1 to 3.6 Four kinds, two sizes | Met on every admin screen: `btn` (white), `btn btn-primary` (blue), `btn btn-save` (green), `btn btn-danger` (red), and `btn-sm`, in Normie's own colours and corners. The older `secondary-button`, `submit-button`, `danger-button` and `polls-icon-button` stay for the builder, the portal and the public pages. The Reminders import panel (shown only in the builder) keeps them too; the Gallery's poll menu, shared with the builder's gallery pop-up, carries both |
| 3.7 One main action, in the title row | Met: Create Poll, New Post, New Product, New Player, New Team Member, Upload Media, Sign In. The Game screen shows one section at a time and each has its own New button; Level Up has three lists, so none of them is blue |
| 3.8, 3.10 Icon buttons, row actions as icons | Met: Lucide icons at stroke width 1 (`components/admin-icons.tsx`), each button with an `aria-label` |
| 8.5 Delete always visible | Met on every admin row |
| 8.1 to 8.4 One table look | Met by the tables block of `14-alphire-admin.css`, on the screens that carry `alphire-admin-forms` (so never the builder): bold heading row in `--table-head-bg`, every heading left-aligned, the shared cell padding, and a `.table-shell` wrap with a 1px border that scrolls inside itself (at most `max(20rem, 100vh - 10rem)` tall) with its heading row fixed. No table has a pixel `min-width`; the boxes around a table set `min-width: 0`, so no admin page scrolls sideways at 1024 wide |
| 8.5 Actions last, always visible | Met: the Actions column is last, left-aligned, in one row of icons, sticky at the right when the wrap scrolls. A cell wraps between words and is at most 36 characters wide, so a 40-character word breaks inside its cell and never pushes the page sideways (10.3) |
| 8.7 Sort is a button in the heading, with `aria-sort` | Met on every list that can grow: Polls, Blog, Shop, Users, Team, Crypto holders and the Game screen's Levels, Scoring, Level Up (three lists), Redemptions and Interstitials. `AdminSortableHeading` (`components/admin-game/table-sort-button.tsx`) puts the button in the cell and `aria-sort` on the cell; the cell has no hover colour and the button shows the focus ring. Sorting keeps the button in place, so the keyboard's place does not move. A list opens in the order it was read; the first press sorts ascending, the next flips it (`lib/admin-table-sort.ts`) |
| 6.1 Every box has a permanent label | Met on every admin screen except the builder; `lib/alphire-ux.test.ts` fails for a box with no `<label>`, `aria-label` or `id` |
| 6.2 to 6.5 Label place, left alignment, box width and style | Met by the forms block of `14-alphire-admin.css`: numbers, lists and dates keep the label beside; text boxes keep it above; widths are `--field-w-number`, `--field-w-short`, `--field-w-long`, never wider than the container |
| 6.7 Checkbox left of its label, one per line | Met on the poll filters; the poll table's row boxes and the Gallery cards carry an `aria-label` |
| 6.9 Every filter can be cleared | Met: every filter bar (Polls, Blog, Shop, Gallery, Users, Team and Game's four lists) has a `Clear` at the end of its row |
| 8.10 A filter bar is one row | Met by `components/admin-filter-bar.tsx` and the filter-bar block of `14-alphire-admin.css`: Search takes the room left (never under 16 characters), pickers narrow, then smaller text and less space; when that is not enough, `Filters (n)` opens a panel and the Gallery's bulk actions become one `Actions` button. The panel folds at 780, 1320 and (Gallery) 1350 pixels of row width, so the full Gallery row shows when the page is at its widest (1360). Search's minimum is worked out from the box's own text size and padding, so 16 characters really fit. No label is cut: the Gallery's Category field takes the room its label and NOT box need (109 px), and the full row uses a 6 px gap. Inside the Gallery's bordered panel the bar may use only the panel's own padding on a narrow row, so it never crosses the rounded border. The Gallery frame sits above the page content (`z-index`), so its open panels are never drawn under a card. A lone space in the Polls category filter is ignored, so it can no longer hide every poll while Clear is off. Re-swept every 10 pixels from 360 to 1900 wide on Gallery, Polls, Blog, Shop, Users and Team in Chrome: no cut label, no overhang, no wrap. On a narrow row (440 wide or less) the bar also uses part of the page margin. Swept every 10 pixels from 360 to 1900 wide, once with the filters empty and once with a search and a filter in use: no bar wraps, runs past the edge, cuts a label or leaves Search under 16 characters. The Gallery's Filters and Actions panels never open together; its Clear stays on for a file selection or a NOT box |
| 7.1 One message, in one strip | Met: `components/admin-message-strip.tsx` holds the strip under the bar and `lib/admin-messages.ts` the rule for showing and clearing. Every admin screen, the Gallery included, reports through `useAdminReporter(scope)`, with `reporter.begin`, `.success`, `.fail` and `.work` for each result and `<AdminResult reporter />` where its own red copy shows; `lib/admin-messages.test.ts` fails for a screen that draws its own `notice` or any class with that word. On the Gallery, a group action (edit, delete, associate) says one result per file: files that worked are named as done, each refused file has its own error naming only it and stays ticked, and trying the action again clears each chosen file's old error. An error stays until its ×; success closes after four seconds. The strip sticks to the top of the window while the page scrolls, so a result is visible from anywhere on a long page |
| 7.1 An error is never lost | Each message belongs to an action on a thing (`scope` and `action`, such as `polls` and `quality:<poll id>`). An error goes only on its × or when that same action is tried again (the screen empties its words, or its working line starts); another row, another button or another form never removes it. If a newer message takes the strip, the error is written again in red beside its own form. Closing a message (× or by itself) tells its form to forget the words (`onClose`), so the same words can be said again. `lib/admin-messages.test.ts` drives the real rule through two failing rows, a failed save then another button, and a form closed and opened again |
| 7.1 A working line | "Uploading…", "Saving…" and the like stay in the strip until their step ends, however it ends; a message from another form never removes one |
| 7.1 Trouble loading a list | Said beside the list in a bordered note (`AdminInlineNote`), never in the strip. A page that cannot be drawn says so in place of the page |
| 7.2 After a Save | A small card (fades after three seconds, nothing to close). It does not scroll the page: see the exception below |
| 7.3 Each message names its thing | Met for saves and deletes of polls, posts, topics, categories, tags, products, people and the Game screen's items |
| 7.4 An empty list says what it would hold and why it is empty | Met on the Polls, Blog, Gallery, Shop, Users, Team, Crypto holders and Game lists. A list that failed to load says "The list could not be loaded, so it is not shown" in its table, never "none yet"; the Game screen draws no section at all when its load failed |
| 9.1 to 9.3 Dialogs | Met: every question on the admin screens is `components/admin-confirm-dialog.tsx` (`useAdminConfirm`), never the browser's own box; `lib/admin-dialogs.test.ts` fails for a `confirm(`, `alert(` or `prompt(` in an admin file (the builder's and the rich text editor's are out of scope). It names the thing and says what goes with it, is as wide as its content (never over 75% of the screen, text no wider than 56 characters), sits on the surface colour, closes with the corner × and Escape, keeps Tab inside, starts on Cancel and gives focus back to the button that opened it. Delete is red, Publish green, any other choice blue (3.9). The Gallery's file window, the poll picker and the product picture take the same box and scroll up and down inside it, never sideways |
| 1.1 Title Case for buttons and headings | Met for the new bar, titles and tiles; for every other label see the rule table below |

## Rule by rule, sections 1 to 10

The last check of the series (NO-23): each rule, met or an exception, and what
checks it. "Test" names a file in `lib/` that `npm run verify` runs; "Read" means
checked by reading the code and the styles, with no test behind it.

| Rule | State | What checks it |
|---|---|---|
| 1.1 to 1.3 Title Case for buttons, headings, tabs, column headings, labels | Met. Every button, tab, column heading, filter word, box label and icon button name on the admin screens is written in Title Case, short words (`a`, `the`, `of`, `to`, `from`, `with`, and the like) lower case unless first or last. The first walk found `Add topic`, `Add category` and `Add tag`; the first review found `New post`, `Primary topic`, `Full name`, the Poll Settings labels, the icon button names (`Edit poll`, `Delete post`, `Remove option 1`) and the Blog's tab words; the second review found `Copy layout >>`, `Copy all >>`, `Shadow opacity (%)`, `Copy button A value to button B`, `New password (optional)`, the delete question's red button (`Delete topics`) and names with a filled-in part (`Select reward ...`, `View full image for ...`, `Prompt for question ...`); all are fixed. Words a person typed (a poll question, a name) and running text are not labels | `admin-tables.test.ts` ("writes every word of every admin table heading in Title Case" and "writes every label, button, filter word and icon name on the admin screens in Title Case"): both read every word and every static label in the admin and Gallery files. A third test ("also catches the words the first Title Case check skips") reads what the first skipped: arrows, percent signs, labels over six words, either side of a `? :` choice, backtick names and every `confirmLabel`; it failed on the words above before they were fixed. Placeholder hints and one status sentence are on a short named list in that test. The first browser walk used the same word filter as the first test and so missed the same words: it is not evidence for this rule |
| 1.4 A check that counts labels fails when it finds far too few | Met | `alphire-ux.test.ts` ("finds the admin's buttons", "finds the boxes on the content screens") |
| 2.1 No literal colour or size in a rule | Met in `14-alphire-admin.css`; the older files keep literals (exception below) | `alphire-ux.test.ts` ("writes no colour, font size, corner or gap of its own outside the values") |
| 2.2, 2.3 Same names, same shared values | Met | `alphire-ux.test.ts` (recorded values and fingerprint; every look name has a value) |
| 2.4 Text readable on its background | Met | `alphire-ux.test.ts` ("keeps text readable on its background") |
| 2.7 Borders dark enough to see | Met on the admin screens: every ordinary border and dividing line (fields, dialogs, cards, table wraps and row lines, tabs, plain buttons, disabled ones too) uses `--border-strong`, `#415265` in Normie's own palette; `--border-light` is removed. The older admin classes that draw their own borders (`admin-shell`, the poll, game, blog, gallery and shop cards) are overridden under `.alphire-admin` at the end of `14-alphire-admin.css`. Exceptions: status colours (the coloured Quality boxes, the disabled red button, the green bulk-edit border) are not grey lines; the shared crash card (`app/error.tsx`) is drawn outside the admin frame and keeps its pale line; the image picker that Blog > New Post opens is the builder's own window (`builder-gallery-modal.tsx`), drawn outside the admin frame, so it keeps the builder's look; the builder screen (its page card, the Reminder module card, the reward and level event editors) and the portal and public pages keep their look | `alphire-ux.test.ts` ("draws every border dark enough to see", "gives the older admin classes a dark border under the frame") |
| 2.5 One font, dark text on white | Met, in Normie's own font and ink | Read; the look group is Normie's by Dane's choice |
| 2.6 An app's own tokens in a separate group | Met | `alphire-ux.test.ts` ("gives every look name a value") |
| 3.1 to 3.6 Four kinds, two heights, shape, disabled, focus | Met | `alphire-ux.test.ts` ("gives every admin button a kind", "uses no kind other than the four") |
| 3.7 One main action, in the title row | Met | Read (see the row above); no test counts blue buttons |
| 3.8, 3.10 Icon buttons named, row actions are icons | Met | `alphire-ux.test.ts` ("names every icon-only button") |
| 3.9 A choice in a dialog is blue, Save and Publish green, Delete red | Met | `admin-dialogs.test.ts` |
| 3.11 A control that draws itself is listed with its reason | Met | `alphire-ux.test.ts` |
| 4.1 One title row, one `<h1>` per screen | Met | `alphire-ux.test.ts` ("gives every admin screen a title row with its own h1") |
| 4.2 to 4.5 Plain title, one line under it, three heading levels | Met for the page title and the line under it. The older `panel-label` lines above some inner sections stay (exception below) | Read |
| 4.6 A toolbar under the title is one row | Met: the filter bars are | `alphire-ux.test.ts` (8.10 row) |
| 5.1 to 5.3 Tabs | Not adopted: the Blog's views, the poll pod tabs and the Login/Register switch are `btn` with `is-active`; the Gallery's switch is untouched. Listed for a ticket of its own (section 5 was never part of this series) | Read |
| 6.1 A permanent label on every box | Met | `alphire-ux.test.ts` ("gives every box a permanent label") |
| 6.2 to 6.5 Label place, alignment, box width, box style | Met | `alphire-ux.test.ts` ("turns the form rules on for every admin screen except the builder") |
| 6.6 Nothing overlaps or is pushed out | Met at 1440 and 1024: every screen was opened in Chrome (see "Walked in a browser" below); none scrolls sideways and none has two titles. One thing seen and fixed: on Polls at 1440 the fixed Actions column covered part of each Quality box, because one very long question word forced the table wider than its frame; the Question column now breaks inside a long word, and the Quality column keeps the room its longest choice needs. At 1024 the Polls table is wider than its frame and scrolls inside its wrap, so at the start of the scroll the fixed Actions column covers the Status and Quality columns until the wrap is scrolled; that is the rule's own sticky Actions column (8.5) and it stays | Read; the sweeps in the 8.10 row |
| 6.7 Checkbox left of its label, one per line | Met | Read |
| 6.8 A label wraps one simple control | Exception: the Gallery's NOT box (below) | Read |
| 6.9 Every filter can be cleared | Met | `alphire-ux.test.ts` ("lets every filter be cleared") |
| 6.10 Label wrapping setting | Not built anywhere yet (the rulebook says so) | None |
| 7.1 One message in one strip; an error stays until its × | Met. Fixed in this ticket: pressing Resend on one invited team member no longer wipes the red error of a different, refused invite typed in the form (only an invite typed in the form, with no member selected, clears the earlier typed-invite errors: Resend and inviting while a member is selected leave them); retrying a refused poll delete keeps the player-records choice made; the Blog's delete count and request use only the topics, categories or tags still in the list | `admin-messages.test.ts`, `admin-message-screens.test.ts` (including "Team: Resend on one member leaves another person's refused invite on the page", "Team: inviting while another member is selected keeps a refused invite's error" and "removing topics after a lost reply", which draw the real screens), `admin-polls-delete-screen.test.ts` (draws the real Polls screen and reads what the second delete request sends) |
| 7.1 The strip pushes the content down while it shows | Known difference: it sits in normal flow as the rule says, so a message at the very top of a page moves what is under it by the strip's height (about 52 px, seen in Chrome only). Floating it over the page would break 7.1, so it stays | Read |
| 7.2 After a Save, a small card that fades | Met, with the exception below about scrolling | `admin-messages.test.ts` |
| 7.3 An error names its thing | Met for saves and deletes on every admin screen. The Game screen's refusals now read `Could not save reward "Gold": <why>` (they did not before; the older row said met) | `admin-message-screens.test.ts` for Blog and Team; Read for Game |
| 7.4 An empty list says what it holds and why | Met | `admin-gallery-screen.test.ts`; Read for the rest |
| 7.5 One action that can mean two things asks | Met where it came up (the Gallery's group actions say which files) | Read |
| 7.6 Words short and never cut through | Met for table cells and labels | Read |
| 7.7, 7.8 Say it once; no stale screens | Met | Read |
| 7.x Publishing a post dated in the future says when it will show | Met (`Publish "…"?` and its result say the date, in Mountain time) | Read |
| 8.1 to 8.4 One table look, in a wrap, no sideways page | Met | `admin-tables.test.ts` ("draws one table look") |
| 8.4 Focus never lands behind the fixed heading | Met: `.table-shell` has `scroll-padding-top` (the heading row's height, from the table tokens, about 70 px). A reviewer found 12 of 40 backwards Tab stops hidden on Polls before it; none after. Forward Tab was not tried in a browser | Read |
| 8.5 Actions last, always visible, in icons | Met | `admin-tables.test.ts`, `alphire-ux.test.ts` |
| 8.6, 8.7 Search, filters and sort; sort is a button with `aria-sort` | Met | `admin-tables.test.ts` ("sorts from a heading button") |
| 8.8 A new list takes the shape of the one beside it | Met | Read |
| 8.9 No `style=""` on a table | Met | `admin-tables.test.ts` ("writes no style attribute on a table") |
| 8.10 A filter bar is one row | Met | `alphire-ux.test.ts` ("keeps every filter bar on one row") |
| 9.1 to 9.3 Dialogs | Met. Clicking the dark area now closes on a full click that began there (it closed on the press before, so the keyboard's place went to the page); a press that begins inside the box and ends outside no longer closes it. Deleting polls on the Polls screen was a panel at the top of the page, with no dialog role and no ×; it is now the shared dialog, naming the poll (`Delete poll "…"?`, or `Delete 3 Polls?`), with its "delete player answers and reactions" choice inside it | `admin-dialogs.test.ts`; Read for the Polls dialog |
| 10.1 One icon family, stroke width 1 | Met | Read (`components/admin-icons.tsx`) |
| 10.2 `!important` is a smell | Met in `14-alphire-admin.css`; the older files keep theirs (`.cursorrules` records why) | Read |
| 10.3 A 40-character word survives | Met in table cells (a word wraps at the cell's edge; the Polls Question column breaks anywhere so a pasted link cannot widen the table). Seen in Chrome with a 120-character question word on Polls at 1440 and 1024 | Read; no test writes a 40-character word |
| 10.4 Layout never lives only in a breakpoint | Met | Read |
| 10.5 to 10.8 Open and close, real buttons, container styles, marked focus | Met | Read; `alphire-ux.test.ts` for the buttons |
| 10.9 A page of links is a grid of tiles | Met on Home | Read |
| 10.10 Phones | Not decided in the rulebook; nothing new added | None |

**Left for tickets of their own:**

- The Blog's tabs are `btn`, not the section 5 tab (5.2). Their words are now Title Case.
- Styles that no code uses and that are not named `admin-…` (the public site, portal and builder parts of the older style files). The admin-named ones were deleted in this ticket (see "Unused styles" below); the rest are listed by name in the pull request, for a ticket of their own that checks them page by page.
- The older style files `01-base.css` to `13-admin.css` still hold literals (see Exceptions).

## Walked in a browser

Done in this ticket, against Normie's local Supabase stack (the `supabase start` stack `CLAUDE.md` describes) with made-up rows only, never the live database, using headless Chrome driven by a script.

- **Screens:** Home, Polls, Poll Settings, Builder, Gallery, Shop, Game, Blog, Crypto, Users and Team, signed in as the local admin, at 1440 and 1024 wide. Each has one `<h1>` and no sideways page scroll, and no button, heading, label or icon name is left in sentence case.
- **Dialogs, errors and empty lists:** the refused-invite, refused-topic and Resend cases are drawn by the real screens in `admin-message-screens.test.ts`; the empty lists and the dialogs were opened in Chrome by the review of this ticket.
- **The public site, portal and builder against `main` from before this series** (commit `6171d5c`, run side by side on the same local data). The local database was given made-up Home, Portal and Shop builder pages, and the public pages were read with a stand-in that can read the tables. For each of Home (with a poll), a poll opened by id, a blog post, the blog list, the Shop, the Portal, About, Contact, Privacy and Terms, at both widths, the computed style of every element (colour, size, spacing, corners, display, width and height) was compared. They match, except where the page itself changed between two loads (the Home page picks a random poll, so a load that drew the poll and a load that had not yet drawn it differ in the nodes they hold; the same two states appeared on both builds and each state matched its twin). The Builder screen opens with the made-up pages listed.

## Unused styles

A class counts as unused when no file under `app`, `components`, `lib` or `src` mentions its name (a name built in pieces was checked for). Every rule whose selectors named such an `admin-…` class (or a `polls-filter-…` one only the Polls bar used) was deleted from the older style files, 60 rules in all, after checking that the builder, the portal and the public pages do not use it. `admin-save-button` stays: `.cursorrules` names it as the canonical alias. Classes with other names (`site-shell-…`, `blog-related-…`, `builder-…`, `player-…`, `poll-deep-dive-…`) were not touched here.

## Buttons that draw themselves (3.11)

`lib/alphire-ux.test.ts` fails for an admin `<button>` with no kind. These keep
a look of their own, listed there by class with the reason: the table
heading's sort button, the Game screen's section tiles, the blog taxonomy name
that opens its row, the blog paint swatches, a gallery file name, a product
picture and the × on a message. Tabs (the Blog's views, the poll pod tabs, the Login/Register switch)
are `btn` with `is-active` until section 5 covers them; the Gallery's
Gallery/List switch (`gallery-view-toggle.tsx`) is not touched yet.

Pieces the public site or the builder also shows (`csv-import-form`,
`personality-csv-import-form`, the gallery's filter bar, the import
diagnostics) keep their older classes and add `btn` kinds; the rules apply to
them only inside the admin and never inside the builder.

## Exceptions

- **A row's save does not move the reader's place (7.2).** The rulebook scrolls the page to the top after a Save. On a long list that would throw the reader away from the row they just saved, so the strip sticks to the top of the window instead and the page stays where it is.
- **A CSV import's report stays in the page.** Rows added, and the diagnostics that say which were skipped and why, are a result to read, so they sit under the import form (`admin-import-report`, `AdminImportDiagnostics`) and not in the strip, which only carries an import's error.
- **Not in the strip.** The page builder's own messages, the sign-in screen's, the portal's and the public site's keep what they draw today.
- **Nested label (6.8).** The Gallery filter bar, shared with the builder's gallery pop-up, wraps its NOT checkbox label inside the field's label. It stays until that bar is split from the builder's.
- **Poll colour boxes (6.2).** A colour swatch and its code box sit together inside `.admin-poll-color-inputs`, so the label stays above them, as on `main`.
- **A filter row sits directly above the wrap (8.2).** The rulebook puts it inside the wrap, scrolling away while the heading row stays. Each filter bar is built to the width of the box above the table (8.10), so it stays above the wrap, in one row with its Clear, instead of scrolling sideways with the table.
- **A repair preview does not sort.** The poll repair panel shows the first 12 polls it would fix, a sample that cannot grow, so it takes the table look and no sort button.
- **The Gallery's List view** is shared with the builder's gallery pop-up and keeps its own table until that list is split from the builder's.
- **Label wrapping setting (6.10).** Not built yet; the rulebook says it comes with sections 6 and 8 in each app.

- **Root font size.** Normie's `html` is 20px, not 16px, so every size written
  in `rem` draws 25% larger than the rulebook's pixel figures. Changing it would
  change the public site; it stays until the site and admin are separated.
- **Colours, font and corners.** Normie's own, under the shared names (see above).
- **The builder.** Its look is Normie's own and stays inside the frame.
- **Older style files.** `01-base.css` to `13-admin.css` keep their literals;
  they shrink as later tickets adopt each section.
