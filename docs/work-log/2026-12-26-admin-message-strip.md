## 2026-12-26 — Show every Normie admin result in one message strip

Before, every admin screen drew its own "saved" and "something went wrong"
boxes, some of them far from the button that was pressed. Now there is one
strip under the top bar, and every admin screen reports into it.

- A failure stays until its × is pressed. A success closes by itself after four
  seconds; a save shows as a small card that fades after three.
- The strip sticks to the top of the window, so a failed save on a long list is
  seen without scrolling and the page never jumps.
- An error goes only on its × or when that same action is tried again. Each
  message is tied to the action and the thing it is about (a poll's quality,
  one reward, one product), so saving another row, pressing another button or
  closing and reopening a form never wipes an unread failure. If another
  message takes the strip, the error is written again in red beside its form.
- The blog post editor now shows its failures too (it showed nothing before),
  a reward save no longer says the same thing twice, and a list that could not
  load says so in its table instead of "none yet".
- "Uploading…", "Saving…" and similar lines stay until their step ends.
- A list that cannot load says so next to itself, not in the strip.
- A CSV import's report stays in the page.
- Messages now name the poll, post, product or person they are about, and an
  empty list says what it would hold.

A test fails if an admin screen goes back to drawing its own result.

Also fixed from the last round of review: the Gallery's "Category" label is no
longer cut, its filter row stays inside its rounded panel on a phone, a stray
space in the Polls category filter no longer hides every poll, and the filter
panels are drawn above the page cards.
