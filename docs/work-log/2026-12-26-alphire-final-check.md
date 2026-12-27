## 2026-12-26 — Check every Normie admin screen against the Alphire UX rulebook

This is the last ticket of the series that moved Normie's admin screens to the
shared Alphire UX rules. It walks every rule, writes down whether each one is
met, and fixes the small things the earlier reviews left over.

What was fixed:
- Blog (topics, categories, tags) and Team invites: when a refused name or
  email is corrected and then works, the old red error no longer stays on screen.
- Blog: deleting several topics when one connection drops now names only the
  topic that failed, keeps it ticked, and reloads the list.
- Game: a refused save, delete or clone now names the item ("Could not save
  reward "Gold": ...").
- Blog: publishing a post dated in the future now says when it will show.
- The question box closes from a click on the dark area, so the keyboard's
  place returns to the button that opened it.
- Tables keep the focused control out from under the fixed heading row.
- Three Blog buttons said "Add topic", "Add category" and "Add tag"; they are
  now in Title Case.

After the review sent it back, a second round fixed what it found:
- Every button, tab, column heading, filter word, box label and icon button name
  on the admin screens is now in Title Case ("New Post", "Primary Topic",
  "Full Name", the Poll Settings labels, "Edit Poll", "Remove Option 1"...), and
  a test now reads every word, not only the first.
- Deleting polls opens the same question box as everything else, naming the poll,
  instead of a panel at the top of the page.
- Pressing Resend on one invited team member no longer wipes the red error of a
  different refused invite; a test draws the real Team screen to prove it.
- On the Polls list at 1440 wide, the fixed Actions column no longer covers the
  Quality picker.
- 60 style rules for admin-named classes that no screen uses any more were
  deleted from the older style files.

The screens were opened in a real browser this time, against the local test
database with made-up rows: every admin screen at 1440 and 1024 wide. The home
page, a poll, a blog post, the blog list, the shop and the portal were placed
side by side with the site as it was before this series and match.

`docs/ALPHIRE_UX.md` has a table of rule sections 1 to 10: met, or an exception,
and what checks it. Nothing on the public site, the portal or the page builder
changed. The unused styles that are not named for the admin are listed in the
pull request for a ticket of their own.

### Second send-back: the last Title Case words

The second review found a few more admin words still in lower case: `Copy layout >>`, `Copy all >>`, `Shadow opacity (%)`, `Copy button A value to button B`, `New password (optional)`, the red button in the delete-topics question, and several names that end in a filled-in part (`Select reward ...`, `View full image for ...`, `Prompt for question ...`). All are now in Title Case, and a few more of the same kind found by the stricter check (preview, selector and background colour names, the Gallery's linked-to-a-poll checkbox). A new test reads what the first check skipped, and it failed on every one of these before they were fixed. The rule table in `docs/ALPHIRE_UX.md` now says so, and no longer claims the first browser walk proved the rule.

### Third send-back: three small faults in the new behaviour

The third review found four faults, each now fixed and each covered by a test that draws the real screen and failed before the fix:

- **Polls:** after a refused delete, pressing Delete again on the same poll turned "Delete Player Answers and Reactions" back on, so answers meant to be kept could be deleted. The screen now remembers the choice for the same polls after a failure. A first try, or different polls, still starts ticked.
- **Team:** pressing Edit on a member and then Invite Team Member wiped the red error of a refused invite typed earlier. The old error is now cleared only when the invite is a fresh one typed in the form.
- **Blog:** if a topic was deleted but the reply was lost, the list reloaded without it yet the button still read "Delete Selected (1)". The count and the request now use only what is still in the list.
- **Blog:** the plural of category was "categorys" in the delete question and its red button; it now says "categories".

Left as they were (both optional in the review): the minimum width of the Polls Question column, and nine style lines ending in `}}`.
