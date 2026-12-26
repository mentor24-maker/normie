## 2026-12-25 — Keep the admin title row's buttons beside the title

On narrower laptop screens (about 1100px wide) the Team screen's three buttons
dropped to a second line below the title, where the old admin kept them beside
it. The title's reserved minimum width was larger than it needed to be, so the
row decided it was full too early. The minimum is now smaller, and the button
group can shrink and stay right-aligned. No new media query was needed.
