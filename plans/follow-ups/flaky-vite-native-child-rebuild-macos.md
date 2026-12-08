# Stabilize the Vite native child rebuild test

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-27, from the CI of pull request #605, a plan-only change
  that could not cause the failure.
- **Location:** `crates/mokly-cli/tests/serve_js/watch_tests.rs:106`, the test
  `vite_rebuild_evaluates_an_edited_native_child_behind_an_unchanged_entry`,
  with its wait at line 102, which calls `ready` at
  `crates/mokly-cli/tests/serve_js/support.rs:184`.
- **Reason:** Each branch that met the failure left the test and the Serve
  watch of native children unchanged, so the fix lies outside its scope.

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
    document holds `</h1>`.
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
  - On 2026-12-04 the test failed once in the macOS native job of
    [CI run 47385451091](https://github.com/mokly-ai/mokly/actions/runs/47385451091),
    [job 145224543453](https://github.com/mokly-ai/mokly/actions/runs/47385451091/job/145224543453),
    at commit `4aadc5d2c` of pull request #720. It gave the same panic at
    `watch_tests.rs:106:5`, with `>Before</h1>` in the document. It was the
    only failed test of the job. Nobody reran the job. The commit changes
    neither the test nor the Serve watch of native children. At commit
    `49416ef48`, line 106 holds the same assertion.
  - On 2026-12-04 the native suite failed with the same panic and
    `>Before</h1>` on Linux, in a local run of
    `cargo xtask check --suite native` on the branch
    `calummoore/element-inspection-core-answers-m25-g9kh` at `99f90c41c`. That
    branch changes element maps and the nested `noscript` serializer, not this
    test or the Serve watch of native children. Three isolated reruns passed.
  - On 2026-12-04 the test failed again in the job
    `Native (macos-26, shard 3/5)` of
    [CI run 47390174123](https://github.com/mokly-ai/mokly/actions/runs/47390174123),
    at commit `30a00287d` of the same branch, with the same panic and
    `>Before</h1>`. One rerun of the failed jobs passed.
  - On 2026-12-08 the test failed again in the job
    `Native (macos-26, shard 3/5)` of
    [CI run 48005250526](https://github.com/mokly-ai/mokly/actions/runs/48005250526),
    at commit `6b4d7ae85` of pull request #766, with the same panic at
    `watch_tests.rs:106:5` and `>Before</h1>`. That commit changes only a
    line break in `packages/viewer/src/shell/layers_links.ts`, and the same
    job passed on its parent `2c7f10954`. One rerun of the failed jobs
    passed.
  - Suspected source: the wait accepts the first new revision that holds any
    `</h1>`. A revision that starts before the edit reaches the native child
    can render the old label. Nobody confirmed it.
- **Impact if no action:** The native and repository suites can fail at random on a
  correct change. A real stale native child after a rebuild can hide behind a
  flake label.
- **Root question:** How does the test wait for the rebuild that the edit of
  the native child causes, and not for an earlier revision?
- **Options:**
  - **A.** Reproduce the failure on macOS by repeating the test. Then wait on
    an explicit signal: the revision whose inputs include the edited child,
    or the document text `>After</h1>`. Keep every assertion. Effort: Small.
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
    item keeps it as the regression of the worker replacement for a changed
    native dependency, and each of its fixes must keep the assertion that the
    edited child renders `After`. A here keeps that assertion too. Neither
    item waits for the other.
- **Recommendation:** A. The wait condition matches the old document too, so
  a readiness fix is likely, and the reproduction confirms the source first.
- **Action:** fix after merge, apply A, because each branch that met the
  failure left the test and the Serve watch of native children unchanged.
- **Work:**
  - Repeat the test on macOS or Linux until it fails, and record the pass counts under
    `.context/`.
  - Name the source, then apply A or C.
  - Delete this item in the branch that fixes the test.
