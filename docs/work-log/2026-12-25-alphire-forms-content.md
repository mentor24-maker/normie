## 2026-12-25 — Restyle the forms on Normie's Polls, Blog, Gallery and Shop screens to Alphire UX

The boxes on the admin screens that manage content (Polls, Poll Settings, Blog,
Gallery and Shop) now share one look. Text boxes, lists, numbers, dates and
colour pickers have the same border, corners, padding and focus ring, and each
is as wide as what goes in it: a number box is narrow, a list is medium, a text
box is long, and none is ever wider than the space around it. A short setting
(a number, a list, a date) keeps its label on its left; a text box takes its
label above it. Checkboxes sit to the left of their words.

Every box now has a name a screen reader can read. The poll table's row
checkboxes, the survey questions, the blog's image boxes, the gallery's upload
button and its filter boxes had none. The Polls, Blog and Shop filters gained a
Clear button, as the Gallery's already had.

A test now fails for any box on these screens with no label, and for a filter
screen with no Clear button. `.cursorrules` records that the admin screens
replace the "label always on the left" rule, while the page builder, the
player portal and the public forms keep it.

What each form sends has not changed, and the public site, the portal and the
builder are untouched. Poll Settings has no live picture of a public poll in
the current code, so there was none to preserve.
