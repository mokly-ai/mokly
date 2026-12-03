# Browser cleanup can run while setup still runs

- **Severity:** Medium. **Effort:** Large. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 53. It is the wider fix C of the finding check, which the branch
  split off its direct fix. It also holds the problems that the check found
  outside the scope. On 2026-11-29 review round 2 of the same branch added
  finding 81. It brought the options C and D of its finding check and the
  problems that the check found outside the scope.
- **Location:**
  - `packages/viewer/tests/browser_cleanup.ts:4`, `ownBrowserCleanup`, and
    `:8`, `drainBrowserFixtures`, the cleanup registry.
  - `tests/browser/browser_test.ts:55`, where the worker fixture
    `fixtureCleanup` drains the registry.
  - The 19 callers of `ownBrowserCleanup`:
    - `tests/browser/static_activations_fixture.ts:18`
    - `tests/browser/static_deployment.spec.ts:51`
    - `tests/browser/static_deployment_flow.spec.ts:96`
    - `tests/browser/comparison_deployment_fixture.ts:25`
    - `tests/browser/component_fragment_fixture.ts:38`
    - `packages/viewer/tests/standalone_fixture.ts:57`
    - `tests/browser/catalogue_fixture.ts:37`
    - `tests/browser/static_comparison_malformed.spec.ts:38`
    - `tests/browser/review_snapshot_fixture.ts:22`
    - `tests/browser/static_embedded_fixture.ts:22`
    - `tests/browser/storybook_links_fixture.ts:38`, `storybookLinksFixture`
    - `tests/browser/changes_tab_test.ts:69`
    - `tests/browser/branch_point_test.ts:21`
    - `tests/browser/additions_copy_test.ts:30`
    - `tests/browser/catalogue_origin_previous_version.spec.ts:86`
    - `tests/browser/serve_branch_point_comparison_ui.spec.ts:27`
    - `tests/browser/branch_viewer_test.ts:23`
    - `tests/browser/serve_comparison_fixture.ts:89`
    - `tests/browser/serve_changes_fixture.ts:37`
  - `tests/browser/copied_host.ts:8`, `copiedHost`, and its callers
    `startChangesTabHost` at `tests/browser/changes_tab_test.ts:31` and
    `startComparisonStaticHost` at `tests/browser/comparison_static_setup.ts:15`.
  - `tests/helpers/build_site.ts:13`, `buildStaticCatalogue`.
  - `scripts/verification/process.mjs:26`, `startOwned`, and its `spawn` at
    line 29. `:98`, where `completion` throws "verification process and
    ownership cleanup failed", and `:109`, `childOutcome`.
  - `scripts/verification/serve-process.mjs:13`, `commandProcess`, and
    `tests/helpers/static_publication.ts:125`, `registeredCommand`, which
    register the process group before the command runs. `:113`,
    `CommandDrainError`, the error of a failed drain.
  - `tests/browser/hosts.ts:39`, `serveHost`, which throws "Example startup
    and cleanup failed" at line 78. `tests/browser/serve_comparison_fixture.ts:85`
    and `tests/browser/serve_changes_fixture.ts:33` discard that error.
  - `docs/protocol/ci-suite-evidence.md`, section "Fixture Lifetime And
    Cleanup".
- **Reason:** The fix moves 19 callers of the cleanup registry and changes the
  shared launcher, beyond the one fixture that the branch changed.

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
  - **Launcher:** `runCaptured` and `runInherited` in
    `scripts/verification/process.mjs`, which run one command for a
    verification script or a test helper.
- **Background:**
  - The section "Fixture Lifetime And Cleanup" of
    `docs/protocol/ci-suite-evidence.md` gives the rules:
    - Setup failure triggers the same cleanup as normal teardown.
    - Cleanup drains the complete process group before it removes owned
      directories.
    - If termination cannot be confirmed, teardown fails and keeps the owned
      directories for diagnosis.
    - A fixture drains its live resources in reverse registration order
      before it deletes its directory. Every registered cleanup runs even if
      another fails, and a failure keeps the directory for diagnosis.
    - Every process group that a test helper creates joins its owner before
      its command runs.
  - Playwright can end a hook or a fixture on its timeout while the setup
    promise still runs. Nothing cancels that promise.
  - `ownBrowserCleanup` takes a close function only. It has no handle on the
    setup work. `drainBrowserFixtures` runs when the worker fixture
    `fixtureCleanup` of `tests/browser/browser_test.ts` ends.
  - A close function that throws fails the teardown with "Browser fixture
    teardown failed". The drain of a verification owner waits until each
    registered group has stopped.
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
  - The two Serve fixtures also drop a cleanup failure. When the start of
    Serve fails, `serveHost` stops Serve. When that stop fails too, it throws
    an `AggregateError` with the message "Example startup and cleanup
    failed". The close functions catch every rejection of the start with
    `.catch(() => undefined)`, at `serve_comparison_fixture.ts:85` and
    `serve_changes_fixture.ts:33`. Then they remove the directory.
  - `buildStaticCatalogue` already takes an `AbortSignal`, and it passes the
    signal to `runCaptured`.
  - Twenty other source files use the launcher: 13 under
    `scripts/verification` and 7 under `tests`. Examples are `playwright.mjs`,
    `run-browser.mjs`, `typecheck-runner.mjs`, `testbox-suite.mjs`, and
    `tests/helpers/build_site.ts`.
  - The launcher cannot tell when its command has stopped:
    - `startOwned` makes a child owner for each command and starts the
      command in its own process group, at line 29. It writes no process
      record for that group, so a drain of the parent registry cannot find
      the group of a build that `buildStaticCatalogue` started.
    - `startOwned` gives the abort signal to `spawn`. On abort, the child
      emits its `error` event, and `childOutcome` rejects at that event,
      before the child closes.
    - `completion` then kills the process group and disposes the owner, and
      it does not wait for the child to close. So the promise of the build
      can settle while processes of the build still run.
  - `commandProcess` in `scripts/verification/serve-process.mjs` writes a
    process record for its group before the command runs.
    `registeredCommand` at `tests/helpers/static_publication.ts:125` uses it,
    and its result settles only after the drain of the owner.
  - On 2026-11-28 the branch changed `tests/browser/storybook_links_fixture.ts`.
    Its setup passed an abort signal to the build and the copy. Its cleanup
    aborted, waited for the setup promise, closed the host, and then removed
    the directory. That wait did not cover the build processes, because the
    launcher settles before they stop.
  - On 2026-11-29 the branch ran the build of that fixture through
    `registeredCommand`, and it maps the abort to the `signal` method of the
    command. A failed drain now rejects with `CommandDrainError`, at
    `tests/helpers/static_publication.ts:113`. So does a failed registration
    whose cleanup also failed.
  - The cleanup of the fixture rethrows that error and keeps the directory.
    After an ordinary build failure whose processes stopped, it still removes
    the directory. The other 18 callers stay as they were.
- **Problem:** The cleanup registry holds a close function, not the setup work.
  So a cleanup can close hosts and remove a directory while an abandoned setup
  still writes there, starts a host, or runs a build. A close function also
  drops the error of a failed setup and removes the directory, also when a
  process can still run.
- **Impact if no action:** A setup timeout can race writes into a removed
  directory, or leave a host or a build process after the worker. A later test
  can then fail with the wrong cause, while the error and the directory that
  explain it are gone.
- **Root question:** How does teardown confirm that abandoned setup work and
  its processes have ended, and keep the error and the directory when it
  cannot?
- **Options:** The letters follow the options of the first finding check on
  the source branch. The branch applied A to one fixture. A is under **Left
  out**. C holds the options C and D of the second finding check.
  - **B.** Share one worker fixture for isolated static catalogues, which
    reuses `copiedHost` for the copy and the host. Cost: it covers the static
    catalogue fixtures only, not the Serve fixtures or the specs with their
    own setup. Effort: Medium.
  - **C.** Make the cleanup registry own the setup work, and make the launcher
    prove that its command stopped. Effort: Large.
    - One call starts the setup with an abort signal and registers its
      cleanup at once.
    - The cleanup aborts the signal, waits until the setup settles, closes
      what the setup started, and then removes the directory.
    - When a close or a drain fails, the cleanup fails the teardown with that
      error and keeps the directory. An ordinary setup failure whose
      processes stopped still removes the directory.
    - Move all 19 callers to that call. A worker fixture then registers
      before it awaits its setup. The two Serve fixtures then keep the error
      of `serveHost`.
    - Make the launcher prove that its command stopped. `startOwned` writes a
      process record for the group before the command runs, as
      `commandProcess` does. The launcher handles the abort itself, by a
      signal to the group, and it does not pass the signal to `spawn`. It
      settles only after the child closed and the owner drained.
    - Prove the order once for each pattern. Give the setup hook a timeout
      that is shorter than its build, for example with `test.setTimeout`, and
      log each step of the cleanup. Keep the output under `.context/`.
    - Cost: the change of the launcher reaches its 20 other source files,
      also the verification scripts, so their abort and their end change too.
      Run their tests and the complete gate.
- **Left out:**
  - A, the local fix in each fixture. It leaves each other fixture to repeat
    the same order by hand.
  - A distinct error type for a failed process cleanup, which each fixture
    rethrows before it removes its directory. The branch did this for the
    Storybook links fixture on 2026-11-29. It also repeats the rule in each
    fixture.
  - A separate completion promise for the process cleanup of each fixture.
    It repeats the order in each fixture too.
  - Keep the directory after each failed setup. It also keeps the directory
    after an ordinary build failure whose processes stopped.
  - A longer timeout. The race stays.
  - One global build for every spec. It adds setup work to unrelated specs.
  - A lint that requires a setup handle for each registration. C makes the
    wrong case impossible through its API, so a lint adds nothing.
- **Wider fix:** C. The registry then holds each setup from its start, and the
  launcher confirms each stop. So no fixture can release its files before its
  setup and its processes end, or lose the error when they do not.
- **Previous examples:**
  - Commit `d3d3e4cea` of 2026-09-22 drained fixtures before their removal.
  - Commit `ae79b95cd` of 2026-11-18 kept the nested errors of a failed
    browser host in setup and cleanup.
  - `serveComparisonCatalogue` already aborts and waits for its Serve start
    in its close function.
  - The direct fixes of 2026-11-28 and 2026-11-29 in
    `tests/browser/storybook_links_fixture.ts`.
- **Related:**
  - `plans/follow-ups/serve-fixtures-share-readiness-wait.md`: the same
    fixture functions, `serveComparisonCatalogue` and `serveChanges`. That
    item shares their readiness wait. C changes their cleanup. The two
    changes touch different parts and do not conflict.
  - `plans/follow-ups/inspect-long-words-overflow.md`: the same fixture,
    `tests/browser/storybook_links_fixture.ts`, when its browser case uses
    it. That item adds sources, and C changes the cleanup. They do not
    conflict.
  - `plans/follow-ups/flaky-example-serve-stop-git-revision.md`: the same
    `serveHost` of `tests/browser/hosts.ts`. That item is about a Serve that
    does not stop cleanly. When such a stop fails during setup, the Serve
    fixtures drop its error today, and C keeps it.
  - `plans/follow-ups/flaky-serve-binary-kill-sigint.md`: the same
    `serveHost` of `tests/browser/hosts.ts` and the same
    `scripts/verification/serve-process.mjs`. That item is about a stop whose
    SIGINT ends a Node worker that already exits. Its option A adds a field
    to `serveHost`, and its option C changes `stop`. Both must keep the
    errors and the directories that C keeps. Neither item waits for the
    other.
- **Recommendation:** C. One API owns each setup from its start, and the
  launcher proves each stop. So all 19 callers get the order and the evidence
  that the CI suite evidence page requires.
- **Action:** fix after merge, apply C, because C moves 19 fixtures and changes
  the shared launcher, outside the diff of the branch that found it.
