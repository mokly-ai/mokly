# Serve binary kill test races the stop signal

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from pull request #668, branch `calummoore/drain-cloud-builds-on-api-rollout-3t5z`, CI run 46923886217, job `Viewer (Node 22.15.0, shard 1/3)`, attempt 1.
- **Location:** `tests/browser_host_parent_death.test.ts:58-63`, `tests/browser/hosts.ts:45-50`, `scripts/verification/serve-process.mjs:137-159`.
- **Reason:** The branch that found it changes no Mokly code and no test, and the test passed on the rerun, so it is an unrelated flaky test.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Serve process chain:** the Node worker, its `mokly` shim, and the shim's native Serve binary, started through `scripts/verification/serve-process-worker.mjs`.
  - **Browser host:** the wrapper in `tests/browser/hosts.ts` whose `close()` stops the chain and throws "Example Serve did not stop cleanly" with the exit code and the signal when the exit code is not 0.
- **Background:** The test "killing the Serve binary leaves no sidecar of its browser host" starts Serve with one sidecar, sends `SIGKILL` to the native binary, and waits until the sidecar has exited. Then it calls `host.close()` and expects it to reject with `exit code 1, signal null`, because the shim should exit 1 after its binary died. `stop` in `scripts/verification/serve-process.mjs` sends `SIGINT` when the child has not exited yet, and then waits.
- **Problem:** On attempt 1 the close rejected with `exit code null, signal SIGINT` instead. The test waits for the sidecar to exit, not for the shim, so `close()` can send `SIGINT` before the shim has seen its binary die and exited 1. The failure text:

  ```text
  ✖ killing the Serve binary leaves no sidecar of its browser host
  Expected values to be strictly deep-equal:
  + actual - expected
    Comparison {
  +   message: 'Example Serve did not stop cleanly, exit code null, signal SIGINT:\n' +
  +     'Mokly listening at http://127.0.0.1:40691\n' +
  +     'Mokly cache: /home/runner/.cache/mokly/{cache key}\n' +
  +     '[mokly/git-failed] Git exited with status 128: fatal: not a git repository (or any of the parent directories): .git\n'
  -   message: /^Example Serve did not stop cleanly, exit code 1, signal null:\n/
    }
      at async TestContext.<anonymous> (tests/browser_host_parent_death.test.ts:58:11)
  ```

  The shard ran 1,041 tests with 1 failure. Attempt 2 of the same run passed.

- **Impact if no action:** The viewer shard fails now and then on unrelated pull requests, and each failure costs a CI rerun.
- **Root question:** How does the test observe the shim's own exit after the binary dies, without racing the stop signal of `close()`?
- **Options:**
  - **A.** Before `host.close()`, wait until the shim process has exited, with the same 10-second hang guard and a process-state check, so that `close()` only drains. Effort: Small.
  - **B.** Accept either `exit code 1` or `signal SIGINT` in the rejection, because both mean the chain stopped after the binary died. Weakens the check of the shim's exit code. Effort: Small.
- **Left out:** A longer wait before `close()`: it only makes the race rarer and adds time.
- **Wider fix:** None. `plans/follow-ups/flaky-example-serve-stop-git-revision.md` tracks a related Serve stop failure in the browser shards.
- **Previous examples:** `plans/follow-ups/flaky-example-serve-stop-git-revision.md`.
- **Related:**
  - `plans/follow-ups/flaky-example-serve-stop-git-revision.md`: another Serve stop failure with the same "did not stop cleanly" text, from the global browser teardown. The causes differ.
  - `plans/follow-ups/test-exit-checks-count-reaped-process-as-live.md`: the same test. Its exit check at `tests/browser_host_parent_death.test.ts:50-54` counts a process in the dead state `X` as running, so it can fail in the moment while a reaper collects a sidecar. Option A here adds a process-state check, which needs the exit rule of that item.
- **Recommendation:** A. The test then checks the shim's real exit code with no race.
- **Action:** fix after merge, apply A, because the test is outside this branch, as the `testing` skill says for unrelated flaky tests.
