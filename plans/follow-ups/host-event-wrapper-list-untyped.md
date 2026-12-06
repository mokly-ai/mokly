# Host event wrapper list is not checked

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Ask the user.
- **Added:** 2026-12-03, from the check of finding 18 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/catalogue_boundary.tsx`,
  `hostEvents`.
- **Reason:** The wider fix adds a compile-time check, which needs the user.

- **Source:** Review.
- **Category:** Code structure.
- **Background:** `hostEvents` wraps each host callback, so that a value that
  it throws stays the host's. It lists the callbacks by hand. Finding 18 was a
  new callback, `onPanelShownChange`, that the list missed; the branch fixed it
  by delivering that callback outside the catalogue boundary.
- **Problem:** The next new host callback can miss the list in the same way.
- **Impact if no action:** A host error from a new callback can show the
  viewer's error screen.
- **Root question:** How can every host event callback keep the host's error
  handling, also callbacks added later?
- **Options:**
  - **C.** One guarded dispatcher for all host events. Effort: Large.
  - **D.** `hostEvents` loops over one table of names, typed
    `satisfies Record<keyof ViewerEvents, true>`, so a new event without an
    entry fails the typecheck. Effort: Small.
  - **E.** Wrap every host prop whose name starts with `on` at run time.
    Effort: Small.
- **Left out:** None.
- **Wider fix:** D.
- **Previous examples:** Finding 18; `c2fe4bf2a`.
- **Recommendation:** D.
- **Action:** ask the user, because D adds a compile-time check.
