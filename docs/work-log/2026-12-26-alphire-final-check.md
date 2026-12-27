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

`docs/ALPHIRE_UX.md` has a table of rule sections 1 to 10: met, or an exception,
and what checks it. Nothing on the public site, the portal or the page builder
changed. The old styles were not deleted: telling which are dead needs a
page-by-page check of the builder, portal and public pages, so it is left for
its own ticket. The screens were not re-opened in a browser here, and the
document says so.
