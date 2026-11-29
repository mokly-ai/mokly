# Browser cleanup can run while setup still runs

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 53. It is the wider fix C of the finding check, which the branch
  split off its direct fix. It also holds the problems that the check found
  outside the scope.
- **Location:**
  - `packages/viewer/tests/browser_cleanup.ts:4`, `ownBrowserCleanup`, and
    `:8`, `drainBrowserFixtures`, the cleanup registry.
  - `tests/browser/browser_test.ts:55`, where the worker fixture
    `fixtureCleanup` drains the registry.
  - The 19 callers of `ownBrowserCleanup`:
    `tests/browser/static_activations_fixture.ts:18`,
    `tests/browser/static_deployment.spec.ts:51`,
    `tests/browser/static_deployment_flow.spec.ts:96`,
    `tests/browser/comparison_deployment_fixture.ts:25`,
    `tests/browser/component_fragment_fixture.ts:38`,
    `packages/viewer/tests/standalone_fixture.ts:57`,
    `tests/browser/catalogue_fixture.ts:37`,
    `tests/browser/static_comparison_malformed.spec.ts:37`,
    `tests/browser/review_snapshot_fixture.ts:22`,
    `tests/browser/static_embedded_fixture.ts:22`,
    `tests/browser/storybook_links_fixture.ts:32`,
    `tests/browser/changes_tab_test.ts:69`,
    `tests/browser/branch_point_test.ts:21`,
    `tests/browser/additions_copy_test.ts:30`,
    `tests/browser/catalogue_origin_previous_version.spec.ts:86`,
    `tests/browser/serve_branch_point_comparison_ui.spec.ts:27`,
    `tests/browser/branch_viewer_test.ts:23`,
    `tests/browser/serve_comparison_fixture.ts:89`, and
    `tests/browser/serve_changes_fixture.ts:37`.
  - `tests/browser/copied_host.ts:8`, `copiedHost`, and its callers
    `startChangesTabHost` at `tests/browser/changes_tab_test.ts:31` and
    `startComparisonStaticHost` at `tests/browser/comparison_static_setup.ts:15`.
  - `tests/helpers/build_site.ts:13`, `buildStaticCatalogue`.
  - `scripts/verification/process.mjs:26`, `startOwned`, and its `spawn` at
    line 29.
  - `docs/protocol/ci-suite-evidence.md`, section "Fixture Lifetime And
    Cleanup".
- **Reason:** The fix moves all 19 callers of the cleanup registry, and the
  branch that found it changed one of them.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Cleanup registry:** `ownBrowserCleanup` and `drainBrowserFixtures` in
    `packages/viewer/tests/browser_cleanup.ts`. A fixture registers a close
    function, and the worker runs each one in reverse order at its end.
  - **Setup work:** The steps of a fixture before it returns its host, such
    as source writes, a build, a copy, and a server start.
  - **Verification owner:** A registry of the process groups that a test
    helper starts, from `createVerificationProcessOwner` in
    `scripts/verification/process-owner.mjs`. A nested owner joins the
    registry of its parent.
  - **Process record:** A `process-{id}.json` file in the registry of a
    verification owner. It names a process group, so that cancellation and
    drainage can find the group.
- **Background:**
  - The section "Fixture Lifetime And Cleanup" of
    `docs/protocol/ci-suite-evidence.md` gives the rules:
    - Setup failure triggers the same cleanup as normal teardown.
    - Cleanup drains the complete process group before it removes owned
      directories.
    - A fixture drains its live resources in reverse registration order
      before it deletes its directory.
    - Every process group that a test helper creates joins its owner before
      its command runs.
  - Playwright can end a hook or a fixture on its timeout while the setup
    promise still runs. Nothing cancels that promise.
  - `ownBrowserCleanup` takes a close function only. It has no handle on the
    setup work. `drainBrowserFixtures` runs when the worker fixture
    `fixtureCleanup` of `tests/browser/browser_test.ts` ends.
  - A read of the code shows three patterns among the other 18 callers:
    - Ten fixtures register a close function first and then run their setup.
      The close function closes the hosts that have started and removes the
      directory. It does not wait for the setup. These are the first ten
      callers of the Location, from `static_activations_fixture.ts` to
      `static_embedded_fixture.ts`.
    - Six worker fixtures await their setup and only then register their
      close function. A setup that Playwright abandons registers nothing.
      These are `changes_tab_test.ts`, `branch_point_test.ts`,
      `additions_copy_test.ts`, `catalogue_origin_previous_version.spec.ts`,
      `serve_branch_point_comparison_ui.spec.ts`, and
      `branch_viewer_test.ts`.
    - Of those six, the first four start their setup through
      `startChangesTabHost` or `startComparisonStaticHost`, with
      `AbortSignal.timeout`. Both helpers pass the signal to `copiedHost`,
      which checks it between its steps.
    - `serveComparisonCatalogue` in
      `tests/browser/serve_comparison_fixture.ts` aborts and waits for its
      Serve start in its close function at line 82. It does not wait for
      `createComparisonCatalogue`, which runs before that start.
      `serveChanges` in `tests/browser/serve_changes_fixture.ts` has the same
      close function.
  - `buildStaticCatalogue` already takes an `AbortSignal`, and it passes the
    signal to `runCaptured`.
  - `startOwned` in `scripts/verification/process.mjs` makes a child owner
    for each command of `runCaptured` and `runInherited`. It starts the
    command in its own process group at line 29, and it writes no process
    record for that group. `commandProcess` in
    `scripts/verification/serve-process.mjs` writes one. So a drain of the
    parent registry cannot find the group of a build that
    `buildStaticCatalogue` started.
  - On 2026-11-28 the branch fixed `tests/browser/storybook_links_fixture.ts`.
    Its setup passes an abort signal to the build and the copy. Its cleanup
    aborts, waits for the whole setup, closes the host, and then removes the
    directory. The other 18 callers stay as they were.
- **Problem:** The cleanup registry holds a close function, not the setup
  work. So a cleanup can close hosts and remove a directory while an
  abandoned setup still writes there, starts a host, or runs a build.
- **Impact if no action:** A setup timeout can race writes into a removed
  directory, leave a host open, or leave a build process after the worker. A
  later test can then fail with a text that names the wrong cause.
- **Root question:** How does teardown make sure that abandoned setup work
  has ended before it closes the hosts and removes the fixture directory?
- **Options:** The letters follow the options of the finding check on the
  source branch. The branch applied A to one fixture. A is under **Left
  out**.
  - **B.** Share one worker fixture for isolated static catalogues, which
    reuses `copiedHost` for the copy and the host. Cost: it covers the static
    catalogue fixtures only, not the Serve fixtures or the specs with their
    own setup. Effort: Medium.
  - **C.** Make the cleanup registry own the setup work. Effort: Medium.
    - One call starts the setup with an abort signal and registers its
      cleanup at once.
    - The cleanup aborts the signal, waits until the setup settles, closes
      what the setup started, and then removes the directory.
    - Move all 19 callers to that call. A worker fixture then registers
      before it awaits its setup.
    - Make `startOwned` write a process record for the process group of each
      command, as `commandProcess` does.
    - Prove the order once for each pattern. Give the setup hook a timeout
      that is shorter than its build, for example with `test.setTimeout`, and
      log each step of the cleanup. Keep the output under `.context/`.
- **Left out:**
  - A, the local fix in each fixture. It leaves each other fixture to repeat
    the same order by hand.
  - A longer timeout. The race stays.
  - One global build for every spec. It adds setup work to unrelated specs.
  - A lint that requires a setup handle for each registration. C makes the
    wrong case impossible through its API, so a lint adds nothing.
- **Wider fix:** C. The registry then holds each setup from its start, so no
  fixture can release its files before its setup ends.
- **Previous examples:**
  - Commit `d3d3e4cea` of 2026-09-22 drained fixtures before their removal.
  - `serveComparisonCatalogue` already aborts and waits for its Serve start
    in its close function.
  - The direct fix of 2026-11-28 in `tests/browser/storybook_links_fixture.ts`.
- **Related:** `plans/follow-ups/serve-fixtures-share-readiness-wait.md`: the
  same fixture functions, `serveComparisonCatalogue` and `serveChanges`.
  That item shares their readiness wait. C changes their cleanup. The two
  changes touch different parts and do not conflict.
- **Recommendation:** C. One API owns each setup from its start, so all 19
  callers get the order that the CI suite evidence page requires.
- **Action:** fix after merge, apply C, because C moves 19 fixtures outside
  the diff of the branch that found it.
