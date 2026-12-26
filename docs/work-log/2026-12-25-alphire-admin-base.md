## 2026-12-25 — Give Normie's admin screens the Alphire UX base values without changing the public site or the builder

Normie's admin now looks and reads like the other Alphire apps. The big "Normie
Control Room" banner is gone, replaced by one slim bar with the logo, the ten
screen links (the open one marked) and Log Out. Every admin screen starts with
one plain title (Polls, Gallery, Shop, Game, Blog, Crypto, Users, Team, Home),
with a single line under it and its main buttons at the right. Home is now a
compact grid of tiles that link to each screen.

The shared type sizes, line heights and spacing live in one new style file that
only applies inside the admin frame, so the public site, the player portal and
the page builder are untouched. The colours, the font and the rounded corners
in that same file are Normie's own (Arial, its blues and greens), set under the
same names; where a brand colour was too pale for white text, the admin uses a
darker shade of it. A new test fails, naming the value, if anyone changes a
shared value, and checks that every colour pair stays readable.
`docs/ALPHIRE_UX.md` says where they live and how to take newer ones. Buttons, forms, messages, dialogs and tables
follow in later tickets.

### Review fixes

The reviewer found four places where the admin styling leaked out or broke. The preview page's title kept its old size (we had removed a style it still uses, so it is back). Headings inside the blog editor no longer pick up the admin sizes, so what you write matches the published post. The title row on Team and Poll Settings lets the text shrink, so the main button stays at the right. The sign-in titles no longer break onto two lines.

### Normie's own colours

Dane asked that the apps share the rules but keep their own colours. The admin
now uses Normie's font, blues, greens and rounded corners instead of Alphire's,
with buttons in darker shades where white text needed more contrast. The test
now pins only the shared sizes and spacing. Also fixed: Create Poll no longer
shows "Edit Poll" while it loads.
