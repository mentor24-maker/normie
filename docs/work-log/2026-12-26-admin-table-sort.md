## 2026-12-26 — Give Normie's admin tables sort buttons and the shared table look

Every table on Normie's admin screens now looks the same and can be sorted the
same way. Before, some tables (Polls, Crypto, the Game screen's Interstitials and
two of the three Level Up lists) could not be sorted at all, and Blog, Shop and
Users each carried their own copy of the sort button.

What changed for a person using the admin:

- **One look.** A coloured heading row that stays at the top while the rows
  scroll, headings lined up on the left, and a thin border around the table. A
  table is never taller than the window allows and scrolls inside its own box, so
  the page itself no longer scrolls sideways.
- **One sort button.** Pressing a column heading sorts that column; pressing it
  again flips the order. It works from the keyboard (Tab to the heading, Enter or
  Space), and the keyboard's place does not move when the rows reorder. Lists
  still open in the order they were read in.
- **Actions in the last column**, always showing, in one row.
- **A very long word** (40 letters with no spaces) now breaks inside its own cell
  instead of stretching the page.

Behind the scenes there is one shared sort helper with its own tests, one shared
heading cell, and a test that fails if a table loses its sort button or gets a
fixed width. The page builder's tables, the player portal and the public site are
untouched. The `.cursorrules` Actions-column rule and `docs/ALPHIRE_UX.md` now say
what the admin does.

Looked at in a real browser (Chrome, 1024 pixels wide) against the local test
database with made-up data: Polls, Blog, Shop, Users, Crypto, Game and Team.

### Review fixes

- The row being edited on Users and Team is tinted again, and darker while the mouse is over it.
- Sorting Polls by YouTube or Blog Post now puts the polls with a link first and the blank ones last, in both directions.
- "Check All" in the Rewards and Redemptions heading is white like the other headings, so it can be read.
- While a reward or level editor is open, the table's box grows to fit it instead of making you scroll a small box inside the page.
- Pressing Edit on a reward or level event far down a long list now scrolls to that row, with its editor right under it, and Cancel or Save keeps the same row on screen. Before, opening the editor made the page jump back to the top of the list. Checked in a real browser with 40 made-up rewards.
- Crypto's Email sort now puts holders with no email last, like the other tables.
- Pressing New Reward or New Event while another row was being edited no longer scrolls the page back to that old row; the new form opens where it always did.
