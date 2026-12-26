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

## 2026-12-26 — Show every Normie admin result in one message strip (fourth round)

The review found the same fault a third time, so this round replaces the way the strip works instead of patching it again.

- Before, each screen kept one shared "what just happened" note and the strip guessed from how it changed. Two saves finishing close together, or a change of screen, made it file a result under the wrong name or lose it.
- Now a screen reports each result once, as its own event that carries its own action, thing and words. Nothing is guessed, so a refused save on poll 31 cannot be filed under poll 32.
- An error stays until its × or until the same action on the same thing is tried again. If the screen it belongs to is no longer on the page, it is written again just under the strip rather than dropped.
- A "working" line such as "Uploading…" now ends only when its own step ends. A result arriving meanwhile no longer removes it.
- Typing in the gallery's Create-poll panel is no longer wiped when a green message closes itself.
- The blog's image-picker trouble no longer makes the posts and topics lists say they failed.
- The legacy reminders import report stays in the page; it is no longer a passing message.
- Gallery files, bulk actions and refused polls and posts now name what they were about.
- The tests now draw the real strip and the real screens' reporter, instead of calling the rule with made-up values.

## 2026-12-26 — Show every Normie admin result in one message strip (sixth round)

Dane approved one more round for five faults the review found in the fifth.

- A new post, product, poll, user or Game item now keeps one name for its messages from the moment its form opens until it is saved or a different form opens. Before, the name came from what was typed, so fixing a title made the page say "saved" while the old red "refused" line stayed.
- Removing topics, categories and tags: each refused item keeps its own error, so trying one of them again clears exactly that one, and the success line no longer sits beside a contradicting error.
- Gallery bulk edit and bulk delete now read which files the server refused, name only those, reload the list, and keep only those selected. Bulk associate does the same, and no longer says "Could not associate 3 files" while also saying two were associated.
- The tests now draw the real Shop and topic screens and check that nothing red is left after a refusal followed by a correction or retry.
