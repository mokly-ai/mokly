# Database reset test times out on slow disks

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the fix round of branch `calummoore/mokly-connect-217-d-connect-smoke-checks-im9h`, an unrelated flaky test in a run of the infrastructure contracts.
- **Location:** `infra/tests/test_database_reset.py:38-44` (`initdb` with `timeout=30`) and `:45-49` (the `postgres` server of the test).
- **Reason:** The branch that found it does not touch the reset test, its chart template or its database helpers.

- **Terms:**
  - **Infrastructure contracts:** the Python tests under `infra/tests/` that `python3 infra/scripts/run-infrastructure-tests.py contracts` runs, as part of the `cloud-infrastructure` suite.
  - **Disk sync:** the wait of a program until its writes reach the disk. `initdb` and a default `postgres` server wait for it.
- **Background:**
  - `DatabaseResetTests.test_api_reset_and_hooks_erase_rows_then_restore_role_contracts` in `infra/tests/test_database_reset.py` makes a throwaway Postgres cluster in a temporary folder. It runs `initdb -D DATA --auth=trust --username=postgres` with a local timeout of 30 seconds, at `:38-44`. It then starts `postgres` on that folder with no option that turns the disk sync off, at `:45-49`.
  - Postgres 16 offers `initdb --no-sync` (`-N`), which does not wait for the disk sync, and the server option `-F`, which turns `fsync` off. Both suit a cluster that the test deletes.
  - The `deterministic-tests` reference of the shared `testing` skill keeps a test-runner timeout at least three times the typical duration of the test. The `testing` skill lets an agent raise a time limit only with the user's approval.
- **Problem:** On 2026-12-08, a workspace machine whose disk syncs slowly failed the test once with "Command '['initdb', ...]' timed out after 30 seconds". On that machine, `initdb` alone took 18 of its 30 seconds, and 50 synchronous 8 KiB writes took 5.29 seconds. `infra/scripts/run-infrastructure-tests.py` sets no test timeout, so the 30 seconds of `initdb` are the only limit that failed, and the test passed in the next run of all contracts.
- **Impact if no action:** A local run of the infrastructure contracts fails at random on a machine with a slow disk, and the failure names a timeout, not a defect. No CI failure is known.
- **Root question:** How does the reset test stay independent of the disk speed of the machine that runs it?
- **Options:**
  - **A.** Raise the `initdb` timeout, for example to 120 seconds. The test still waits for the slow disk, and a raised time limit needs the user's approval under the `testing` skill. Effort: Small.
  - **B.** Run `initdb` with `--no-sync`, and start `postgres` with `-F`. The test then no longer waits for the disk sync, and the timeout of 30 seconds stays a hang guard. The cluster is temporary, so a crash cannot lose data that matters. Effort: Small.
  - **C.** Change nothing. Risk: local runs on a slow disk keep failing at random, and a developer can take the timeout for a defect of the change under test. Effort: Small.
- **Left out:** A shared Postgres of the machine in place of the throwaway cluster: the test checks the role contracts of a new cluster, so a shared server fails the goal.
- **Wider fix:** B. It removes the cause, the disk sync, instead of a larger allowance for it.
- **Previous examples:** On 2026-12-08 the same slow disk made the API smoke migrations take 22 to 26 seconds. The smoke exceeded its 15-second start wait. It passed 10 of 10 runs with a private Postgres cluster that disabled disk sync. [API smoke start wait record](https://github.com/mokly-ai/mokly/blob/db185bc341744f56131a120904aaf064ff59484f/plans/follow-ups/preview-plan-smoke-start-wait-too-short.md?plain=1#L41)
- **Related:**
  - `plans/follow-ups/catalogue-role-writes-lack-a-grant-test.md`: a weak link, the same harness of `test_database_reset.py`, which its option B could extend. Neither answer depends on the other.
- **Recommendation:** B. It keeps the timeout as a hang guard and makes the test fast on every disk.
- **Action:** fix after merge, apply B, because the test is outside the scope of the branch that found it, and its fix needs no other change.
