# Example Serve is killed at browser suite teardown

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from the branch `calummoore/determining-mock-path-mfid`, during its local gate after it merged `origin/main` at `8066064e9`.
- **Location:** `tests/browser/hosts.ts:45-51` (`serveHost` close), `scripts/verification/serve-process.mjs:137-158` (`stop`, SIGINT then SIGKILL after 10 seconds), and `tests/browser/setup.ts:42-63` (teardown of the shared hosts).
- **Reason:** The branch that found it changes no path that the browser suite runs, so the fix belongs to its own branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Example Serve:** the `mokly serve` process of the example catalogue under `examples/basic`, which the browser suite starts once per worker and shares across specs.
  - **Browser suite:** `cargo xtask check --suite browser`, the Playwright checks of the served example and the viewer hosts.
- **Background:**
  - At teardown, `serveHost` stops Example Serve through `stop` in `serve-process.mjs`. `stop` sends SIGINT, waits 10 seconds, then sends SIGKILL to the process group. `serveHost` throws when the exit code is not 0.
  - On a Linux cloud computer with 4 to 6 GB of free disk, the browser suite ran twice on commit `17c489e54`. Each time all 1016 tests passed, then teardown failed with:

    ```text
    AggregateError: Browser host cleanup failed
    Error: Example Serve worker 1 (http://127.0.0.1:38747) cleanup failed
    [cause]: Error: Example Serve did not stop cleanly, exit code null, signal SIGKILL:
    Mokly listening at http://127.0.0.1:38747
    [mokly/git-failed] Git exited with status 128: fatal: Needed a single revision
    ```

  - The same suite passed twice on that computer at commits `641d52739` and `f038aed20`, before the merge brought 350 changed files under `crates/mokly-*` from `origin/main`, among them element inspection (`f3dadbacb`) and the Serve stdin lifeline (`fd1eb9a3d`).
  - At `17c489e54`, every path that the browser suite runs is identical to `origin/main` `8066064e9`: `crates/mokly-*`, `packages/mokly`, `packages/viewer`, `packages/ui`, `packages/model`, `packages/frame`, `tests/`, `examples/`, `scripts/` and `xtask/`.
  - CI on `main` passes at `37ad6166f`. One spec alone, `tests/browser/preview_retry.spec.ts`, passed locally with a clean teardown.
  - `git rev-parse --verify --end-of-options` in `crates/mokly-git/src/history.rs:21` prints "Needed a single revision" for a reference that does not resolve. The run did not show which reference.
- **Problem:** After a full browser suite run on that computer, Example Serve does not exit within 10 seconds of SIGINT, so the suite fails at teardown although every test passed. The `mokly/git-failed` line suggests a base comparison read that fails, which may hold up the shutdown.
- **Impact if no action:** A local complete gate on such a computer fails the browser suite on `main`'s code, and the author must reason around a red suite.
- **Root question:** Why does Example Serve not exit within 10 seconds of SIGINT after a full browser suite, and which reference does its failing git read resolve?
- **Options:**
  - **A.** Reproduce on `origin/main` on a computer with little free disk: run the browser suite, keep the Serve log, and find the reference of the failing `rev-parse` and what Serve waits for after SIGINT. Fix the shutdown path that it shows, with a regression test. Effort: Medium.
  - **B.** Do A, and make `serve-process.mjs` print the process tree and the last Serve output before it escalates to SIGKILL, so the next failure names its cause. Effort: Medium.
- **Left out:** A longer escalation time, because a test fix must not raise a time limit. Ignore the teardown error, because it hides a Serve that does not stop.
- **Wider fix:** B. The escalation then always reports what Serve was doing.
- **Previous examples:** `a062f18bd` and `47a563ea0` changed the same host cleanup.
- **Related:**
  - `plans/follow-ups/renderer-links-serve-test-times-out-on-slow-runners.md`: a weak link. Its option F gives the `serve` test helper the same bounded stop of `scripts/verification/serve-process.mjs`, SIGINT and then SIGKILL after 10 seconds. A Serve that does not exit within 10 seconds of SIGINT, as here, would then fail a Node test too. Neither item waits for the other.
- **Recommendation:** B. It finds this cause and makes the next one visible.
- **Action:** fix after merge, apply B, because the failure is in code that this branch does not change.
