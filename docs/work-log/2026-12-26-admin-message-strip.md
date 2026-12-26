## 2026-12-26 — Show every Normie admin result in one message strip

Before, every admin screen drew its own "saved" and "something went wrong"
boxes, some of them far from the button that was pressed. Now there is one
strip under the top bar, and every admin screen reports into it.

- A failure stays until its × is pressed. A success closes by itself after four
  seconds; a save shows as a small card that fades after three.
- The strip sticks to the top of the window, so a failed save on a long list is
  seen without scrolling and the page never jumps.
- If another message takes the strip while an error is still unread, the error
  is written again in red beside the form it came from.
- "Uploading…", "Saving…" and similar lines stay until their step ends.
- A list that cannot load says so next to itself, not in the strip.
- A CSV import's report stays in the page.
- Messages now name the poll, post, product or person they are about, and an
  empty list says what it would hold.

A test fails if an admin screen goes back to drawing its own result.
