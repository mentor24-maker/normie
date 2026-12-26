## 2026-12-26 — Admin message strip, part 1: everything but the Gallery

Dane chose to split this ticket. Every admin screen except the Gallery now shows its results in the one strip under the header, as already built. Two changes finish that part:

- On Users and Shop, if creating a player or product is refused and you then start another new one, the first error stays on the page. Before, starting the next new item gave it the same internal name, so a later result could wipe the unread error.
- The Gallery goes back to the notices it has on main, so it is not half-changed. Its remaining faults (several files at once) move to a second ticket, NO-24.

The notes in the Alphire UX document that described the old way of reporting are corrected. A test that stops a screen drawing its own result now names the Gallery as its one exception until NO-24.
