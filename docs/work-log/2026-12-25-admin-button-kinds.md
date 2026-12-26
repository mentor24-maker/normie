## 2026-12-25 — Draw Normie's admin buttons in the four Alphire kinds

Normie's admin used about twenty different button styles. They are now four, the same four every Alphire app uses: white for most things, green for Save and "go ahead", red for Delete, and one blue main action per screen (Create Poll, New Post, New Product, Upload Media, Sign In). There are two sizes, and the colours, font and rounded corners are still Normie's own.

The little buttons at the end of each table row are now thin line icons (pencil, bin, eye and so on) instead of text symbols and emoji, each with a hidden name for screen readers. Delete used to appear only when you pointed at the row; now it is always there.

Nothing outside the admin changed. The page builder, the player portal and the public pages still use their old buttons, because the new look only applies inside the admin and never inside the builder. A new test stops an admin button from being added without one of the four kinds, and lists the few controls (sort buttons, tiles, colour swatches) that are allowed to draw themselves.

### Fixes after review

- The two buttons in the page builder's "Reminders On This Page" panel went back to Normie's builder look; that panel only appears inside the builder, so it was never part of this change.
- Buttons now size to their text, so a button sitting directly in a grid (such as Save Settings in the Blog) no longer stretches across the whole panel.
- The Gallery's pop-ups (file details, create poll, and the poll picker) got the new buttons. The poll picker is also used by the builder's gallery pop-up, so it keeps its old look classes alongside the new ones.
- The "+" buttons under each Game list are back on the right edge.

Review round three: the "Select polls to relate" pop-up in the poll editor still had the old large buttons, so Cancel and Apply Selection now use the new button kinds and the file is in the test's list. Remove Question in the survey editor is now red like Remove Option beside it.

Follow-up after review: New Player (and New Team Member) is now the blue main button on its screen, and the Polls rows show "Edit" and "Delete" labels when you point at their icons, as they did before.
