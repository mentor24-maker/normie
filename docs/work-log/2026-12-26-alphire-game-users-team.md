## 2026-12-26 — Restyle the forms on Normie's Game, Users, Team and sign-in screens to Alphire UX

The last admin screens now draw their boxes the same way as Polls, Blog, Gallery
and Shop. A short setting (a number, a list, a date) keeps its label beside it;
a text box takes its label above; boxes of one kind share one width, so the
Game editors line up with each other. The sign-in form follows the same rules.

Every box on these screens now has a permanent label a screen reader can find.
The Game editors draw their labels as plain text next to the box, so each of
those boxes now also carries the same words as an `aria-label`. What each form
sends and who may open it are unchanged; the page builder, the player portal and
the public site are untouched. The label test now covers every admin screen.
