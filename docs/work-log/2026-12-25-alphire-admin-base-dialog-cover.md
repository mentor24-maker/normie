## 2026-12-25 — Give Normie's admin screens the Alphire UX base values without changing the public site or the builder (dialog cover fix)

Review found one flaw: when a window (such as Related Polls on a poll) was open on an admin screen, the new menu bar stayed bright and clickable above the dimmed page. A click there left the screen, and unsaved changes went with it. On the live site the window covers the whole page, menu included.

The cause was a soft-blur effect on the admin page box. A box with that effect holds any pop-up window inside its own edges, so the window could not reach over the menu. The admin now switches that blur off, in the admin-only style file, so pop-up windows cover the whole page again. The public site and the builder are untouched.
