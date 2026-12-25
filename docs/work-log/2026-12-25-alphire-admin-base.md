## 2026-12-25 — Give Normie's admin screens the Alphire UX base values without changing the public site or the builder

Normie's admin now looks and reads like the other Alphire apps. The big "Normie
Control Room" banner is gone, replaced by one slim bar with the logo, the ten
screen links (the open one marked) and Log Out. Every admin screen starts with
one plain title (Polls, Gallery, Shop, Game, Blog, Crypto, Users, Team, Home),
with a single line under it and its main buttons at the right. Home is now a
compact grid of tiles that link to each screen.

The shared colours, type sizes and spacing live in one new style file that
only applies inside the admin frame, so the public site, the player portal and
the page builder are untouched. A new test fails, naming the value, if anyone
changes one of those shared values, and `docs/ALPHIRE_UX.md` says where they
live and how to take newer ones. Buttons, forms, messages, dialogs and tables
follow in later tickets.
