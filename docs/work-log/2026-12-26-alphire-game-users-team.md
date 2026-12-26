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

### Send-back: filter bars on one row

Review found that every list's search-and-filter strip wrapped onto two or
three rows. Now each one stays on a single row at any window width: Search
takes the room that is left (never less than 16 characters), the pickers
narrow, and when that still is not enough a "Filters (2)" button opens the
rest in a small panel, with Clear always at the end of the row. The Gallery's
bulk buttons fold into one "Actions" button the same way. Users, Team and
Game's four lists gained the Clear button they were missing. The Reward editor
now gives its boxes room (nothing cut off), short values such as Size and
Border Color get short boxes, and the Create Poll Order box sits beside its
label on wide windows. I opened every changed screen in a real browser on the
local database with made-up data and measured the bars at 1440, 1024 and 390
pixels wide: one row each.

### Second send-back: in-between widths

Review swept every bar across window widths and found a few that ran past the right edge between the sizes we had checked. The points where a filter row folds into a "Filters" panel are now higher, and every bar was re-swept from 360 to 1900 pixels wide: each is one row and none runs off the page. The Gallery's Clear button now stays on when files are ticked or a NOT box is on, its Filters and Actions panels no longer open on top of each other, and its full row shows on a wide screen. The player "Tester" tick box no longer pushes its word out of the field.

### Third send-back: room in the Search box

Review found the Gallery's full row had a gap after the Poll tick box that squeezed every list, and that Search had room for fewer than 16 characters on most bars because its minimum was worked out from smaller text than the box really draws. The Poll box now takes only its own width, Sort has more room, and Search's minimum comes from the box's real text size and padding. The fold points moved up a little (780 and 1320) so no list is cut off, and the narrowest Gallery row with a filter in use fits. Every bar was swept every 10 pixels from 360 to 1900 wide, empty and with a search and a filter in use: one row, nothing past the edge, no cut-off labels, 16 characters of room in Search.
