## 2026-12-11 — Every pull request fails its check: DOMPurify has a new security warning (#68)

Every change waiting to go live was stuck: the automatic check that runs on
each pull request includes a scan for known security problems in the
building blocks Normie uses, and that scan had started flagging DOMPurify,
the tool that cleans up formatted text (rich text) before it is shown on a
page. A new version, 3.5.1, fixes the problem.

Normie already allowed newer versions of DOMPurify; it was just still
pinned to the old one in the list of exact versions it installs
(`package-lock.json`). This change moves that one entry to 3.5.1. Nothing
about how text is cleaned changed, the text-cleaning tests all pass, and
the security scan is green again, so pull requests can pass their check and
merge.
