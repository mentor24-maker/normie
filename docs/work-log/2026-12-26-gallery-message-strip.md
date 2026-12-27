## 2026-12-26 — Show the Normie Gallery's results in the shared message strip

The Gallery was the last admin screen drawing its own green and red notices. It now
reports through the same message strip as every other admin screen.

What changed for the person using it:

- **Edit, Delete and Associate on several files** now say what happened to each file.
  Files that worked are named as done; each file the server refused gets its own red
  message naming only that file, and stays ticked so it can be tried again.
- **Trying again clears the old error** for each chosen file, so a second try that
  works leaves no red line behind.
- **Associate** names the files that had no poll left, keeps them ticked, closes the
  popup after a full or part success (it stays open if every file was refused), and
  locks the ticks while it runs. The category is now set only on files that really
  were associated.
- Uploads report one error per refused file instead of one joined sentence.
- A failed list load is said beside the list, never in the strip.

The test that stops a screen drawing its own notice no longer excepts the Gallery, and
new tests draw the real Gallery screen with made-up files and walk each group action
through a partial refusal and a second try that works.

Send-back fixes after review:

- Trying Associate again no longer takes a poll away from a file that already got it:
  polls given out earlier in the same selection are skipped.
- When every chosen file is refused, the server now lists all of them (not just the
  first), and each is shown on its own. An earlier file's error is no longer wiped by
  a later action on a different file.
- Associate on one file closes its popup for good (it used to open again from the
  filter bar), and locks the ticks while it runs.
- Files ticked with Check All that are not on the page yet are kept ticked if they
  were not associated, instead of being dropped silently.
- A failed category update no longer leaves a red line after a try that works.
- An older list answer can no longer replace a newer one after a group action.
