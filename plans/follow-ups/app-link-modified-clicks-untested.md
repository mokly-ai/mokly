# No test covers modified clicks on in-app links

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from `calummoore/switcher-key-footer-and-no-search-focus-em5e` (#707), a problem outside the scope that the finding check of review finding 9 found.
- **Location:** the click handler `press` of `AppLink` in `packages/app/src/components/app-link.tsx:29-49`, whose check of the press starts at line 31, and the app's tests under `packages/app/src/_tests_/`.
- **Reason:** The switcher keys change does not change `AppLink`, whose click rule is on `origin/main`.

- **Terms:**
  - **`AppLink`:** the app's in-app link: a real anchor with a real `href`, whose plain click goes to Expo Router instead of a page load. Panel rows reach it through `RowContent` in `packages/app/src/components/controls.tsx`.
- **Background:**
  - `press` leaves a click to the browser in three cases. Its default is already prevented, a modifier is held, or the button is not the primary one. The modifiers are Meta, Control, Shift and Alt.
  - The browser then opens a new tab, a new window or a download, as for any link.
  - Every other click prevents the default and pushes the route, or calls the link's `onPress`.
  - Eleven other modules use `AppLink`, among them the panel rows, the brand mark, the page parts, the account screens and the settings surface.
  - No test under `packages/app/src/_tests_/` presses a link with a modifier or a non-primary button. A search for `modifiers`, `metaKey`, `ctrlKey` and a middle button finds none outside the switcher's key tests.
  - The app has a DOM harness for logic tests: `packages/app/src/_tests_/dom.ts` sets up happy-dom and Testing Library.
  - `packages/app/src/_tests_/press-doubles.ts` replaces Expo Router's `useRouter` and records each pushed route in `seen.pushed`. `packages/app/src/_tests_/screens/account/connect-desktop-screen.test.ts` uses both.
- **Problem:** No test fails if `AppLink` starts to take a modified or middle click into the router. The reader would then lose a new tab on every in-app link.
- **Impact if no action:** A refactor of `AppLink`, such as a move to a shared modifier rule, can break new tabs for every in-app link, and no test fails.
- **Root question:** How does a test show that an in-app link leaves a modified or non-primary click to the browser?
- **Options:**
  - **A.** A logic test of `AppLink` with the DOM harness and the router double. Render the link, then fire a plain click, a click with each modifier and a click with a non-primary button. A plain click is default-prevented and pushes the route. Every other click is neither. Effort: Small.
  - **B.** A browser step on a real row link. A Control-click and a middle click each open a new page with the link's address, and the first page keeps its address. It uses a browser for logic that a Node test can check. Effort: Small.
- **Left out:** A test that the browser opens the new tab, because it tests the browser, not the app. The app's part is to leave the event alone. Only these two levels can see the click, so only two approaches are real.
- **Wider fix:** None here. `plans/follow-ups/one-modifier-rule-for-links-and-keys.md` holds the structural fix, one shared modifier rule, and the test table of that rule covers this rule too.
- **Previous examples:** None found.
- **Related:** `plans/follow-ups/one-modifier-rule-for-links-and-keys.md`: the same code and a shared fix. When `AppLink` calls that item's rule, the rule's test table covers this item. A branch that does both writes one table and closes both items.
- **Recommendation:** A. It tests the real component at the lowest level that fails, and it does not wait for the shared rule.
- **Action:** fix after merge, apply A, because the switcher keys change does not change `AppLink`.
