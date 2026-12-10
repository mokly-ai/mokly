# Serve binary kill test flakes on SIGINT

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, pull request #626, after a local failure on 2026-11-30. Updated on 2026-12-02 from the branch `calummoore/comparison-copies-by-reference-nvrk`, which met the same failure on 2026-12-01.
- **Location:** `tests/browser_host_parent_death.test.ts:55-61`: the close and its assertion, which failed at line 58. `tests/browser/hosts.ts:39-86`: `serveHost`, with its `close` at lines 45-51. `scripts/verification/serve-process.mjs:137-159`: `stop`, which sends the SIGINT at lines 140-141. `scripts/verification/serve-process-worker.mjs:4-20`: the Node worker.
- **Reason:** The branches that met the failure do not change the test or the stop path, so one fix in its own branch reaches every open branch.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Node worker:** the Node process of `scripts/verification/serve-process-worker.mjs`. It starts the shim, forwards SIGINT to it, and exits with its exit code.
  - **Shim:** the `mokly` command in `packages/mokly/bin/mokly.mjs`. It starts the native Serve binary and forwards SIGINT to it.
  - **Native Serve binary:** the Rust `mokly` program that serves the catalogue and starts the sidecars.
  - **Sidecar:** a render process that the native Serve binary starts. Parent-death protection stops it when the binary dies.
  - **`stop`:** the stop function of `startServe` in `scripts/verification/serve-process.mjs:137-159`. It sends SIGINT to the Node worker and waits for its exit. When the worker still runs after 10 seconds, it sends SIGKILL to the process group.
- **Background:**
  - The test `killing the Serve binary leaves no sidecar of its browser host`, in `tests/browser_host_parent_death.test.ts:14-68`, checks that the sidecars stop when the native Serve binary dies.
  - It starts `serveHost` from `tests/browser/hosts.ts` in a temporary consumer project. It kills the native binary with SIGKILL, then waits until the sidecars stop.
  - Then it expects `host.close()` to reject with `exit code 1, signal null`, at lines 57-61. `close` calls `stop`, and it throws when the exit code is not 0, at `tests/browser/hosts.ts:45-51`.
  - The shim exits with code 1 when its binary ends with any status other than 0, in `packages/mokly/src/execution.mjs:30-33`. The Node worker copies that code, and it gives 1 when the shim ends by a signal, in `scripts/verification/serve-process-worker.mjs:16-19`.
  - The Node worker closes its IPC channel when the shim exits, at `scripts/verification/serve-process-worker.mjs:18`, and when the shim fails to start, at line 14.
  - `startServe` returns the Node worker as `child`, at `scripts/verification/serve-process.mjs:174-175`. `serveHost` does not pass it on, so option A only needs `serveHost` to expose the worker's exit.
  - Before 2026-11-26, the test accepted each error that contained `Example Serve did not stop cleanly`. Commit `4d48e9810`, PR #552, made it require `exit code 1, signal null`. So only since then does an end by a signal fail the test.
  - Ten other test and script files call `startServe`, `spawnServe`, or `serveHost`, so they share `stop`. `tests/browser/hosts.ts` builds `serveHost` on `startServe`. `scripts/large/benchmark.ts` and `scripts/large/render_store.ts` name their own `startServe`, which uses `scripts/large/process.ts`, not this `stop`.
  - Other callers also check the outcome of a stop. `tests/serve_process.test.ts:110`, `tests/helpers/served_design.ts:110`, and `scripts/release/smoke_example.mjs:194` expect exit code 0, and the `close` of `serveHost` throws on any other code.
  - In this test, `stop` can meet a Node worker that exits by itself, because the test kills the native binary and does not wait for the worker.
  - In `tests/browser_hosts.test.ts:82-99`, the worker also exits by itself. But there `stop` runs only after `listening` has seen that exit, so `stop` sends no SIGINT.
  - The failures:
    - On 2026-11-30, a local run of the viewer suite failed the test at line 58. The run was `cargo xtask check --suite viewer` on the branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, at commit `16a85bebe`. The suite runs `npm run test:viewer:prepared` after a build.
    - The failure text:

      ```text
      message: 'Example Serve did not stop cleanly, exit code null, signal SIGINT:\n' +
        'Mokly listening at http://127.0.0.1:46779\n' +
        'Mokly cache: /home/user/.cache/mokly/{hash}\n' +
        '[mokly/git-failed] Git exited with status 128: fatal: not a git repository (or any of the parent directories): .git\n'
      expected: /^Example Serve did not stop cleanly, exit code 1, signal null:\n/
      ```

    - The `[mokly/git-failed]` line is the normal diagnostic of a consumer outside Git. Other Serve tests with the same temporary consumer expect exactly one such line, for example `tests/mokly_serve_javascript.test.ts:158`.
    - The test passed 3 of 3 runs alone, and the viewer suite passed on a rerun.
    - The branch does not change the test, `tests/browser/hosts.ts`, the scripts under `scripts/verification/`, the shim, or any signal or exit code. Its sidecar changes are in Vite, CSS, and Storybook loading.
    - On 2026-12-01, a read of the failed jobs of the 291 `ci.yml` runs since 2026-11-26 found 4 failed Browser or Viewer jobs. None of them contains `did not stop cleanly`.
    - On 2026-12-01, a local run of `cargo xtask check --suite viewer` on the branch `calummoore/comparison-copies-by-reference-nvrk`, with 2 unit test files at once, failed the same test at line 58. Of 3,732 tests, 3,731 passed. That branch changes none of the files above. The failure text:

      ```text
      ✖ killing the Serve binary leaves no sidecar of its browser host
      Error [ERR_TEST_FAILURE]: Expected values to be strictly deep-equal:
      + actual - expected

        Comparison {
      +   message: 'Example Serve did not stop cleanly, exit code null, signal SIGINT:\n' +
      +     'Mokly listening at http://127.0.0.1:37713\n' +
      +     'Mokly cache: /home/user/.cache/mokly/cb144f9bac7a8f5e8e362d7a90b7048ee17826d7b971b48153df278341b348af\n' +
      +     '[mokly/git-failed] Git exited with status 128: fatal: not a git repository (or any of the parent directories): .git\n'
      -   message: /^Example Serve did not stop cleanly, exit code 1, signal null:\n/
        }
          at async TestContext.<anonymous> (/home/user/code/mokly/tests/browser_host_parent_death.test.ts:58:11)
      ```

    - That test passed when it ran alone right after, with `npm test -- tests/browser_host_parent_death.test.ts --test-name-pattern="killing the Serve binary"`. It also passed in five later complete viewer suite runs on 2026-12-01 and 2026-12-02.
    - On 2026-12-08, CI run 48077013798 of pull request #771, branch `calummoore/element-inspection-browse-and-inspect-62jf`, at merge commit `793af9823`, failed the same test at line 58 in the job `Viewer (Node 22.15.0, shard 5/5)`, with the same `exit code null, signal SIGINT` text and one `[mokly/git-failed]` line. The CI run of the primary branch at `5f12bb2dd`, one parent of that merge, passed it, and the branch does not change the test, `tests/browser/hosts.ts`, the scripts under `scripts/verification/`, or the shim.
  - What the outcome shows:
    - `exit code null, signal SIGINT` means that a SIGINT ended the Node worker itself. A SIGINT that ended the shim instead would still give the worker exit code 1.
    - `stop` sends SIGINT to the Node worker only, not to its process group, in `scripts/verification/serve-process.mjs:31-33`. The worker leads a detached process group, so no terminal SIGINT reaches it.
    - The verification runner forwards a SIGINT only when somebody interrupts the run, in `scripts/verification/process.mjs:68-76`. So in a run that nobody interrupts, only `stop` sends a SIGINT to the worker.
    - The worker forwards SIGINT to the shim while its listener runs, in `scripts/verification/serve-process-worker.mjs:6-10`. The shim removes its own SIGINT listener when its binary exits, in `packages/mokly/src/execution.mjs:18-22` and `:30-31`.
  - The suspected source, a guess from a read of the code that nobody has checked with a trace:
    - After the binary dies, the shim and then the worker exit by themselves. The test calls `host.close()` as soon as the sidecars stop.
    - `stop` sends SIGINT when the parent has not yet seen the worker exit, in `scripts/verification/serve-process.mjs:140-141`.
    - Node closes its signal listeners while the process shuts down. A SIGINT that arrives after that takes the default action, so the worker ends by the signal.
- **Problem:** The test sometimes gets `exit code null, signal SIGINT` from `host.close()` instead of `exit code 1, signal null`. The outcome shows that a SIGINT ended the Node worker, but nobody has reproduced the failure or traced its timing.
- **Impact if no action:** The viewer suite fails now and then on branches that do not touch this test, and each failure costs a rerun.
- **Root question:** How does the test stop a host whose binary died with the same outcome on every run?
- **Options:**
  - **A.** Let `serveHost` expose the exit of its Node worker. The test waits for that exit before it calls `host.close()`, with a hang guard of at least 10 seconds. Then `stop` finds an exited worker and sends no SIGINT, and the test keeps its exact assertion. The other callers of `serveHost` need not read the new field. It fixes this test only, and another test that stops a dying host can meet the same race. Effort: Small.
  - **B.** Reproduce first with a trace, then apply A or C to the source that the trace names. Effort: Medium.
    - After `npm run build`, run the test alone 200 times with `strace -f -tt -e trace=rt_sigaction,kill,exit_group -e signal=SIGINT -o /tmp/parent-death.strace node --import tsx --test tests/browser_host_parent_death.test.ts`.
    - Run `cargo xtask check --suite viewer` in a loop beside it, for the load of the failed runs.
    - `strace -f` starts the test process, so it follows the Node worker that `scripts/verification/serve-process.mjs:16-25` spawns, with no change to the scripts.
    - The trace records the SIGINT of `stop`, each change of a SIGINT handler, each SIGINT that a process gets, and how each process ends.
    - The trace slows each process, so it can hide the race.
  - **C.** Let `stop` ask the worker to stop through its IPC channel instead of a SIGINT. A worker that already closed the channel exits by itself, so `stop` only waits for it. This removes the race for each user of `stop`, but it changes the stop of those ten files on each platform. Effort: Medium.
- **Left out:**
  - A retry, a sleep before `host.close()`, or a longer limit: the flaky-test rule of the `testing` skill forbids each.
  - An assertion that also accepts `signal SIGINT`: it loosens the check that PR #552 added, and A keeps the exact check at the same cost.
  - No change: the viewer suite keeps failing now and then.
- **Wider fix:** C. With no SIGINT from `stop`, no test can end a worker that already exits.
- **Previous examples:**
  - PR #552, commit `4d48e9810` of 2026-11-26, fixed a race of the same kind in `crates/mokly-platform`. There, the process-group signal of a stop got EPERM on macOS while the root `git` process exited.
  - Commit `a062f18bd`, PR #332 of 2026-11-18, fixed an earlier flake of this test. A short-lived child of the Serve binary, such as a Git process before its exec, carried the same command, so the test counted two Serve processes. The host then gained `binaryPid`, the native process that its own shim started. That commit deleted the item `flaky-browser-host-parent-death.md`.
- **Related:**
  - [flaky-example-serve-stop-git-revision.md](./flaky-example-serve-stop-git-revision.md): the same `stop` in `scripts/verification/serve-process.mjs` and the same Node worker. That item records failed stops in the global teardown of the browser suite, with an unknown cause. C changes `stop` for both items. Neither item waits for the other.
  - [browser-cleanup-misses-running-setup.md](./browser-cleanup-misses-running-setup.md): the same `serveHost` in `tests/browser/hosts.ts` and the same `scripts/verification/serve-process.mjs`. That item keeps the error and the directory of a Serve fixture whose setup fails. A changes `serveHost`, and C changes `stop`, so each must keep that cleanup. Neither item waits for the other.
  - [test-exit-checks-count-reaped-process-as-live.md](./test-exit-checks-count-reaped-process-as-live.md): the same test file. Its exit check at `tests/browser_host_parent_death.test.ts:50-54` can fail in the moment while a reaper collects a sidecar. A fix of either item edits that file.
- **Recommendation:** A, as before the second failure. The failure of 2026-12-01 shows the same outcome, and `startServe` already returns the worker, so A stays small. In a run that nobody interrupts, only `stop` sends a SIGINT to the worker, so A also holds if the guessed timing is wrong. C best protects the codebase, because it removes the race for each user of `stop`.
- **Action:** ask the user, because the source is a guess, and only the user can waive the reproduction that the flaky-test rule asks for before A.
