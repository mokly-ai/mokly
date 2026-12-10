# The embedded viewer drops a route's instance

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from branch `calummoore/reliable-mode-selection-8jpl`, review round 3.
- **Location:** `packages/viewer/src/shell/store_host_routes.ts:29-51`.
- **Reason:** `origin/main` has the same code, and the branch did not change it.

- **Terms:**
  - **Embedded viewer:** the `@mokly/viewer` React root that a host, such as the Mokly Cloud app, renders. The host owns the selection.
  - **Used by link:** the link of one consumer row in a component page's Usage section. It names an instance to select.
- **Background:** The standalone shell installs a route's `instance` and opens Inspect with the instance selected. In an embedded root, a link becomes a selection proposal to the host, and `hostRoute` builds the route from the host's selection.
- **Problem:** `hostRoute` drops the route's `instance`, so in the embedded viewer and the cloud app a Used by link selects nothing and does not open Inspect.
- **Impact if no action:** Cloud readers lose the Used by selection that the explorer protocol promises.
- **Root question:** How does an embedded root keep the instance that a link names?
- **Options:**
  - **A.** Carry the instance beside the host's selection in the embedded store, so the route that `hostRoute` builds keeps it until the next navigation. Effort: Medium.
  - **B.** Add the instance to the public selection type, so a host can hold and restore it. It changes the host API. Effort: Medium.
- **Left out:** Ignore instances in embedded roots: it breaks the explorer contract. Only two approaches are real: keep it inside the viewer, or give it to the host.
- **Wider fix:** None, because one place builds every embedded route.
- **Previous examples:** None found.
- **Recommendation:** A. It needs no host API change.
- **Action:** decide after merge, because B changes the public host API.
