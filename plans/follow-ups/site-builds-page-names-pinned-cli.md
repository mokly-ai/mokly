# Site builds page names a pinned CLI

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/build-logs-progress-m2em`: a problem that the check of finding 109 of review round 2 found outside the branch.
- **Location:** `apps/site/src/content/docs/cloud/builds.md:44` and `docs/protocol/cloud/cloud-build-runner.md:136` to `:145`.
- **Reason:** The branch that found it does not change the public site page.
- **Category:** Docs or spec.

- **Terms:**
  - **Runner:** the Mokly Cloud code that runs each build: checkout, install, and `mokly publish`.
- **Background:**
  - The public Builds page of the Mokly Cloud site has a table of build steps. Its Publish row says: "Your installed `mokly`, or the version Mokly Cloud pins when the repository installs none".
  - The runner protocol says that a repository without its own CLI publishes with the newest npm release, `npm exec --yes --package=@mokly/mokly@latest -- mokly publish`, and that a fixed release pin was rejected for this fallback.
- **Problem:** The public page names a pinned version that does not exist.
- **Screenshot:** None, because the Background quotes the wrong text.
- **Impact if no action:** A reader expects a fixed CLI version for a repository without its own CLI and gets the newest release.
- **Root question:** What should the public page say about the CLI of a repository that installs none?
- **Options:**
  - **A.** Change the Publish row to "Your installed `mokly`, or the newest Mokly release when the repository installs none". Check it against `docs/protocol/cloud/product-copy.md`. Effort: Small.
- **Left out:** Pinning a CLI version in the runner, because the runner protocol rejects a fixed pin for this fallback. Only one approach is real, because the runner protocol settles the behaviour.
- **Wider fix:** None. The `documentation` skill already requires docs to match the behaviour.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/site-pages-still-marked-ahead.md`: its go-live pass rewords the same page, which still has `status: "ahead"`. Apply A first, or with it.
- **Recommendation:** A. It states the behaviour that the runner protocol defines.
- **Action:** fix after merge, apply A, because the page is outside the branch that found it.
