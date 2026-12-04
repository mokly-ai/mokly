# Static bundle cache fails after a stylesheet revert

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from branch `calummoore/agents-panel-m30-v1-rewrite-lfvc`, reported by the ui implementor of Milestone 30 of the agents panel plan.
- **Location:** `crates/mokly-static/src/error.rs`, `crates/mokly-cli/src/static_errors.rs`, the bundle cache under `~/.cache/mokly/{project}/bundles`.
- **Reason:** The defect is in the MIT static build, which the agents panel branch does not change.

- **Terms:**
  - **Bundle cache:** the folder `~/.cache/mokly/{project}/bundles`, where `mokly build` keeps the bundles of earlier builds.
- **Background:** `mokly build` refuses a build with "Inputs changed during the build" when an input changes while it runs. The cloud mockup catalogue under `docs/mockups` builds with the workspace `mokly`. The README of the catalogue says that the bundle cache is safe to delete.
- **Problem:** After a stylesheet that a drawing imports was changed to a file of the same size and then reverted, every later build of the catalogue failed with "Inputs changed during the build", although no input changed during the build. Deleting the bundle cache fixed it each time. It happened several times during the mockup work of 2026-12-04.
- **Impact if no action:** A developer who edits a stylesheet can get builds that fail until they find and delete the cache.
- **Root question:** How does the static build tell a changed input from a stale cache entry?
- **Options:**
  - **A.** Reproduce the failure with a same-size change and a revert, find the stale key, and key the cache entry on the content hash of each input. Effort: Medium.
  - **B.** When the input check fails, drop the cache entries of that build and build once more before the refusal. Effort: Small.
- **Left out:** A note in the README to delete the cache, because it leaves the defect.
- **Wider fix:** A, because a content key removes the class of stale entries.
- **Previous examples:** None found.
- **Recommendation:** A. It removes the cause, and B can hide a real change during a build.
- **Action:** fix after merge, apply A, because the defect is in another crate and needs a reproduction first.
