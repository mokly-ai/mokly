# Stabilize the Vite native child rebuild test

- **Severity:** Medium. **Effort:** Small. **Confidence:** High, because six
  recorded failures show the problem. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-27, from the CI of pull request #605, a plan-only change
  that could not cause the failure.
- **Location:** `crates/mokly-cli/tests/serve_js/watch_tests.rs:106`, the test
  `vite_rebuild_evaluates_an_edited_native_child_behind_an_unchanged_entry`,
  and its wait `Serve::ready` at
  `crates/mokly-cli/tests/serve_js/support.rs:184-230`.
- **Reason:** Each recorded failure came on a branch that does not change this
  test, so the fix needs its own branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Native child:** a module that Node loads outside Vite, behind an entry
    module that does not change.
  - **macOS native job:** the job `Native (macos-26, shard 3/5)` of
    `.github/workflows/ci.yml`, where the first failure happened.
- **Background:**
  - The test starts Serve under the Vite adapter, edits `child.mjs` from
    `Before` to `After`, presses `r`, and waits for a new revision whose
    document holds `</h1>`. The wait is `Serve::ready` at
    `crates/mokly-cli/tests/serve_js/support.rs:184-230`, which the test
    calls at `watch_tests.rs:102`.
  - It then asserts that the document holds `>After</h1>`.
  - `plans/follow-ups/installed-module-watch-paths.md` names this test, but
    not its flakiness.
- **Problem:**
  - Failure: the test failed once in the macOS native job of
    [CI run 46049698026](https://github.com/mokly-ai/mokly/actions/runs/46049698026),
    [job 140677731144](https://github.com/mokly-ai/mokly/actions/runs/46049698026/job/140677731144),
    at commit `7e220ad49e6b8189e2cf4aa962422d538f9cbe44`.
  - Failure text: a panic at `watch_tests.rs:106:5`. The panic message was the
    rendered Home document, so the new revision did not hold `>After</h1>`.
  - Rerun outcome: one rerun of the failed jobs passed.
  - Second failure: on 2026-12-01 the test failed once on Linux, in a local
    run of `cargo xtask check --suite repository` on the branch
    `calummoore/storybook-track-h-storybook-setup-on-mc34` at `33cd4cec3`,
    with the same panic at `watch_tests.rs:106:5` and `>Before</h1>` in the
    document. The branch does not change the test or the Serve watch of
    native children. The test then passed 10 of 10 runs alone and in the next
    repository suite run. So the flake is not limited to macOS.
  - On 2026-12-03 the repository suite failed with the same panic and
    `>Before</h1>` on Linux during the Storybook branch's merge of
    `1a86f5182`. The test and native-child watch code match the Storybook
    parent `3e77c1a47`. The isolated rerun and the repository suite rerun
    passed.
  - On 2026-12-04 the repository suite failed with the same panic and
    `>Before</h1>` on Linux, in a local run of `cargo xtask check` on the
    branch `calummoore/mokly-connect-m9-replicas-and-kubernetes-4mgx` at
    `edf331ba4`. The own commits of that branch change neither `mokly-cli`
    nor the Serve watch. Its base branch
    `calummoore/agents-panel-mokly-connect-plan-o4ll` moves `notify` to
    the 9.0.0 release in `crates/mokly-watch`, in commit `d06eb3fd3`, while
    `origin/main` keeps 9.0.0-rc.7. That base branch also changes 79 files
    under `crates/mokly-cli` for `mokly connect`, but no Serve test. The
    earlier failures at `7e220ad49`, `33cd4cec3` and `1a86f5182` do not
    contain `d06eb3fd3`, so the flake happened before that change too. The
    test then passed 10 of 10 runs alone.
  - On 2026-12-06 the test failed twice in the macOS native job of pull
    request #742, branch `calummoore/mokly-connect-201-d-connect-routes-o7bs`
    at `d2d2b1423`, in
    [CI run 47624431637](https://github.com/mokly-ai/mokly/actions/runs/47624431637),
    with the same panic at `watch_tests.rs:106:5` and `>Before</h1>` in the
    document. The second failure was the one rerun of the failed job, so
    this time the rerun did not pass. That branch changes no file under
    `crates/mokly-cli` or `crates/mokly-watch`, and no Cargo file. The
    same test passed in the macOS native job of pull requests #733, #736
    and #739 into the same base branch.
  - Suspected source: the wait accepts the first new revision that holds any
    `</h1>`. A revision that starts before the edit reaches the native child
    can render the old label. Nobody confirmed it.
- **Impact if no action:** The native and repository suites can fail at random on a
  correct change. A real stale native child after a rebuild can hide behind a
  flake label.
- **Root question:** How does the test wait for the rebuild that the edit of
  the native child causes, and not for an earlier revision?
- **Options:**
  - **A.** Reproduce the failure on Linux or macOS by repeating the test.
    Then wait on an explicit signal: the revision whose inputs include the
    edited child, or the document text `>After</h1>`. Keep every assertion.
    Effort: Small.
  - **B.** Change nothing until the test fails again. Effort: Small.
  - **C.** If the reproduction shows that a rebuild after the edit keeps the
    old child, add a failing test first, and fix the rebuild. Effort: Medium.
- **Left out:** A longer wait, a retry, or a sleep, because the `testing`
  skill forbids them.
- **Wider fix:** None. The `testing` skill already requires an explicit
  readiness signal.
- **Previous examples:** `plans/follow-ups/flaky-postcss-context-release.md`.
- **Related:**
  - `plans/follow-ups/installed-module-watch-paths.md`: the same test. That
    item requires its fix to keep the assertion that the edited child
    renders `After` from a fresh worker, so a fix here keeps it too.
  - `plans/follow-ups/serve-ignored-file-test-rebuild-wait.md`: the same
    class and the same helper file. Its Serve test misses its manual rebuild
    under load, and its wait `wait_line` is at `support.rs:154`, beside
    `Serve::ready`. Both fixes need an explicit readiness signal.
- **Recommendation:** A. The wait condition matches the old document too, so
  a readiness fix is likely, and the reproduction confirms the source first.
- **Action:** fix after merge, apply A, because the failure is outside the
  scope of #605 and it passed on rerun.
- **Work:**
  - Repeat the test on macOS or Linux until it fails, and record the pass counts under
    `.context/`.
  - Name the source, then apply A or C.
  - Delete this item in the branch that fixes the test.
