## 2026-12-29 — Replace light grey borders on Normie's admin screens with dark ones

The admin screens drew their boxes, tables, dialogs, cards and plain buttons in a
pale blue-grey that was hard to see. They now use Normie's own dark slate
(`#415265`, the same as its secondary text colour), so every outline can be told
apart from its background. The old "light border" colour is gone: everything that
used it now uses the one border colour. A disabled plain button keeps the same
dark outline, and a plain button's hover outline turns black so hovering still
shows. Normie also takes the newest shared Alphire UX values (only their order
changed, no value did). A new check in `npm run verify` fails if a border is ever
paler than 4.5 to 1 against its background, or if the old colour comes back. The
public site, the player portal and the page builder look exactly as before.

Review found that a lot of older admin cards, panels and toolbars (the big page
card, the sign-in card, the poll, game, blog, gallery and shop pieces) still drew
their own pale lines from older style files. They now use the same dark border,
only inside the admin frame, so the builder, the portal and the public pages are
untouched. A second check fails if any of those pieces loses its dark border.
Measured in a real browser on every main admin screen, the only lines still
under 4.5 to 1 are the coloured Quality boxes, which are status colours.

A second review found more pale lines in states you reach by clicking: the New
Product and track editors, the Gallery cards and empty message, a Gallery
association option under the mouse, and the import notes in the poll upload box.
These are now dark too, inside the admin frame only. The page builder keeps its
own look (its page card, Reminder card and blue reward editors are left alone),
and the shared crash page stays pale because it is drawn outside the admin
frame. The green "editing many files" border in Gallery and the dark outline on
the selected Gallery option are back, and the Game reward editor is joined to its
row again. Before and after pictures of a form, a table and a dialog are in
`docs/work-log/images/no-29/`.

Third send-back: the line under the disc picture in the Game reward editor boxes was still pale. It now uses the same dark border as the rest, and the rulebook row notes that the image picker opened from Blog's New Post screen is the builder's own window and keeps the builder's look.
