## 2026-12-26 — Replace the browser pop-ups on Normie's admin screens with one shared dialog

Before, deleting a product, a post, a player or a Game rule opened the
browser's own grey "OK / Cancel" box. It looked different in every browser
and gave no way to see exactly what was about to go.

Now all of those questions use one Normie dialog. It names the thing ("Delete
product "Test Mug"?"), says what goes with it, and has a red Delete button, a
green Publish button and a white Cancel. It closes with the little × in its
corner or the Escape key, only the named button goes ahead, the keyboard stays
inside it, and when it closes the cursor goes back to the button that opened it.
Fifteen questions were changed (polls, blog, gallery, shop, users and team,
and the five Game lists); the page builder's own two questions were left alone
on purpose.

The Gallery's file window, the poll picker and the product picture window now
share the dialog's look. A new test fails if a browser pop-up ever comes back
to an admin screen. The public site, the player portal and the page builder
are not touched.
