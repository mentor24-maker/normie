## 2026-12-26 — Show every Normie admin result in one message strip (round 5)

The last review found six small gaps where a failure could still go quiet or
a message could be wrong. All six are closed:

- The Polls repair check now says so when it cannot run, instead of showing nothing.
- Two different new items (a new team invite, product, post, poll or game entry) each keep their own error; trying the same one again still clears its old error.
- Bulk reward updates for different targets keep their own errors.
- Deleting several blog topics names only the ones that failed, and reads the list again.
- The blog's "could not be loaded" note goes away once a refresh works.
- Associating many gallery files, when some fail, is shown as an error naming them, not as a passing success.

Tests cover each of these.
