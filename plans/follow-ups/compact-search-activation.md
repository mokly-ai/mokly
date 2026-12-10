# Close compact search after row activation

- **Severity:** Low. **Likelihood:** Common. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan:
  a problem outside the scope of the F9b re-review of 2026-10-20.
- **Location:** `packages/ui/src/top-bar/top-bar.tsx:63-71`, `:107`, and
  `:120`, its container `packages/viewer/src/shell/top_bar.tsx`,
  `packages/viewer/src/viewer/styles.ts:33-47`, and
  `packages/viewer/src/shell/store_filters.ts:27-64`.
- **Reason:** The review found the problem outside its change, and the
  viewer contract does not say what an activation does to an open search.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Embedded viewer:** the `@mokly/viewer` React component that a host
    application renders inside its own page.
  - **Compact search:** the search control of the embedded viewer when its
    top row is 560px wide or less. Activating it opens a search surface over
    the whole row.
  - **Row activation:** a click or Enter on a catalogue row, which opens
    that entry as a new route.
- **Background:**
  - `docs/protocol/mokly-viewer.md:182-190`, in Rendered Features And Slots, defines the compact search. The
    open surface covers the row, focuses the input, and keeps both host
    top-bar slots mounted. Close or Escape restores the control and its
    focus. The page says nothing about a row activation.
  - The package component `TopBar` keeps the open state in local React
    state, at `packages/ui/src/top-bar/top-bar.tsx:63`. Only Escape, at line
    107, and Close, at line 120, set it to closed. PR #249 moved this state
    there on 2026-10-30 from `packages/viewer/src/shell/top_bar.tsx:22`,
    which is now a container that reads the store and renders `TopBar`.
  - `styles.ts:39-42` places the open surface over the row and hides every
    other top bar child, so the menu button is hidden.
  - On each new route, `withRoute` in `store_filters.ts` closes the
    navigation drawer at line 57 and the tag picker at line 62. It cannot
    close the compact search, because the store does not hold that state.
  - Typing in the search calls `setSearch` at `packages/viewer/src/shell/store_actions.ts:206-209`, which calls `updateSelection` at `:48-63`. In an embedded viewer, `updateSelection` proposes the selection to the host, at `:52-55`. The reader then activates a row of the catalogue.
- **Problem:** After the user opens an entry from a search result, the
  search surface stays open over the top row. The menu button and the host
  slots stay covered until the user presses Close or Escape.
- **Impact if no action:** On a narrow host, a user who opens a result
  cannot reach the navigation menu or the host's top-bar controls without
  an extra step.
- **Root question:** What should the compact search show after the user
  opens an entry from it?
- **Options:**
  - **A.** Close the compact search when the route changes, and keep the
    query. Do not move focus to the search control, which the effect at
    `packages/ui/src/top-bar/top-bar.tsx:66-71` does after Close or Escape.
    Effort: Small.
  - **B.** Keep the search open, but keep the menu button visible on the
    open surface. Effort: Small.
  - **C.** Change nothing. State in `docs/protocol/mokly-viewer.md` that the
    search stays open until Close or Escape. Effort: Small.
  - **D.** Move the open state into the shell store, so that `withRoute`
    resets it with the drawer and the tag picker. Effort: Large.
    - Since PR #249 the state lives in the package component `TopBar`. So D
      changes seven code files in
      two packages: `packages/ui/src/top-bar/top-bar.tsx`, its container
      `packages/viewer/src/shell/top_bar.tsx`, and `store_state.ts`,
      `store_initial.ts`, `store_host_routes.ts`, `store_actions.ts`, and
      `store_filters.ts` in `packages/viewer/src/shell`.
    - Grade the whole change, including the package props, store state, focus behaviour, tests, and mockup review. Before PR #249 moved the state, this item estimated D as Medium.
- **Left out:** Close the search on every query change. It closes the
  surface while the user types.
- **Wider fix:** D. One store reset then closes every temporary top bar
  surface on a route change, also later ones.
- **Previous examples:** `withRoute` already closes the drawer and the tag
  picker on a route change, at `store_filters.ts:57` and line 62.
- **Related:** The 390px and 320px cases of
  `tests/browser/viewer_layout.spec.ts` test the compact search in a browser.
  They check that both host top-bar slots stay mounted while the search is
  open. They also check that Close or Escape shows the search control again.
  A package test in `packages/ui/tests/top-bar.test.tsx` already covers the
  state and the focus return after Close and Escape. The browser test can
  also cover the option that the user chooses here.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md):
    it records older text problems of this item, in lines that the branch of
    its **Added** line did not change. Neither item waits for the other.
- **Recommendation:** D. It matches the drawer and the tag
  picker, and it covers every route change, not only one row type.
- **Action:** decide after merge, because D adds compact search behaviour that the viewer contract of `docs/protocol/mokly-viewer.md:182-190` does not state, and only the user adds a requirement.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L4900).
