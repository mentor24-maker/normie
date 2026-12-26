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

After review, three fixes. The new box styles now apply only to the Polls, Blog,
Gallery and Shop screens, so Users, Game, Team, Crypto and sign-in look as they
did. Blog Settings' small number and list boxes keep their size instead of
shrinking. The Gallery lists that bulk edit will change keep their blue border,
and the help line under the blog post Status list sits on its own line under it.
Comparing each changed component with `main`, the only differences in what a
form does are the new Clear buttons, which just empty the screen's own filters.

Second review, three more fixes, each opened in a browser at 1440, 1000 and 375
pixels wide with made-up data. The poll Quality lists are green, amber and red
again. In the blog post editor's side column the boxes keep a readable width
(the Publish date shows in full at 1000 pixels). On narrow windows a label goes
above its box, and Poll Settings no longer scrolls sideways on a phone.

### Review round 4 (2026-12-25)

Poll Settings: the labels beside a box now share one width, so the boxes start in one column; colour swatches keep their size, so the colour code boxes can be read on a phone, and the code boxes are a short width instead of stretching. Colour fields keep the label above, now listed as an exception in the Alphire UX notes. Looked at on the local database with made-up data at 1440, 1000 and 375px wide: no sideways scroll, boxes aligned at 1440px, code boxes 73px at 375px.
