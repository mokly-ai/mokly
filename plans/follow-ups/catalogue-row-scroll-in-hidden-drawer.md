# The catalogue scrolls its row while hidden

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from review round 1 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: a new problem that
  the check of finding 1 found, outside the scope of that branch.
- **Location:** `packages/viewer/src/shell/nav_scroll.ts:37-50`, the layout
  effect of `useNavigationScroll` that scrolls the current row into view once
  for each route installation (`scrolledRoute` at lines 47-48, the scroll at
  line 49); and `packages/ui/src/catalogue-navigation/catalogue-navigation.css:142-159`,
  where the column is a drawer with `display: none` below the layout
  breakpoint until the drawer opens.
- **Reason:** The code is older than the branch that found it, which changed
  no catalogue file.

- **Terms:**
  - **Catalogue:** the column of the viewer shell that lists the
    catalogue's entries as a tree. Its current row is the entry that the
    route shows.
  - **Drawer:** below the layout breakpoint of 56.25rem, the catalogue's
    column as a drawer under the top bar, which the shell hides until the
    reader opens it.
  - **Used by link:** a link in the Usage section of Inspect that opens the
    entry that uses the component.
  - **Route installation:** a counter of the shell store that each new route
    raises.
- **Background:**
  - The rule: `docs/protocol/mokly-shell-design-navigation.md` says that
    catalogue-link navigation opens the active section and every folder on
    the active row's path and scrolls that row into view. The page's status
    line links this item.
  - `useNavigationScroll` scrolls the current row into view with
    `scrollIntoView({ block: "nearest" })` when the route installation
    changes, and then stores that installation in `scrolledRoute`, so the
    same route does not scroll again.
  - Below the breakpoint the column has `display: none` until the drawer
    opens. A route change from the canvas or the panel, such as a Used by
    link or a frame's link, installs a new route while the drawer is closed.
    The scroll then runs on an element with no box, and it moves nothing,
    but the installation is stored.
- **Problem:** After a route change on a phone, the drawer opens at its old
  offset, and the current row can stand out of view. Found by a read of the
  code, not run.
- **Impact if no action:** A phone reader who opens the catalogue after a
  link does not see the current entry, and must scroll to find it.
- **Root question:** How does the catalogue bring its current row into view
  when the reader can see the catalogue?
- **Options:**
  - **A.** Serve the scroll through the shared reveal helper of
    `plans/follow-ups/hidden-scroller-loses-reveal.md`, which holds the request
    until the column has a box. Effort: Small, after that helper exists.
  - **B.** Store the installation only when the column has a box, and run the
    scroll again when the drawer opens, such as in a `ResizeObserver` of the
    column. Effort: Small.
- **Left out:**
  - A scroll at each opening of the drawer, because it moves the column where
    the reader scrolled it for the same route.
  - Change nothing, because the current row stays out of view, which fails
    the root question.
- **Wider fix:** A. One helper then serves each scroll request to a hidden
  scroller in the shell.
- **Previous examples:** The review of the same branch found that the Layers
  tree's marked row missed its scroll while its region had no height.
- **Related:**
  - `plans/follow-ups/hidden-scroller-loses-reveal.md`: the same class, with
    the shared helper that A uses. Do this item with or after that one.
  - `plans/follow-ups/nav-summary-refs-outlive-folders.md`: a weak link. It changes the folder reveal of the same hook, `useNavigationScroll`. Neither item waits for the other.
- **Recommendation:** A. It reuses the helper, so the catalogue needs no rule
  of its own.
- **Action:** fix after merge, apply A, because the bug is older than the
  branch that found it and needs the helper of the related item.
- **Done when:** the drawer opens with the current row in view after a route
  change made while it was closed, a test checks it, and the status line of
  `docs/protocol/mokly-shell-design-navigation.md` is gone.
