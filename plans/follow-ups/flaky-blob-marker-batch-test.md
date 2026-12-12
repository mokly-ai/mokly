# Blob marker batch test fails by timing

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-12, from CI run 48905114083 of pull request #856, branch `calummoore/pr-add-new-index-export-json-files-fi1o`, an unrelated flaky test.
- **Location:** `crates/mkc-publications/src/_tests_/blob_writer_coordination_tests.rs:119-185` (the test `available_markers_are_batched_into_one_transaction`, with its two batch assertions at lines 179-183), `crates/mkc-publications/src/blob_writer.rs:192-215` (a worker puts its blob, sends a `CompletedBlob`, and waits for its confirmation), and lines 219-229 (`mark_completed`, which batches the blobs that are already queued).
- **Reason:** The test fails now and then on a commit that does not touch `mkc-publications`, so one fix in its own branch reaches every open branch.

- **Terms:**
  - **Blob writer:** `ParallelBlobWriter` in `crates/mkc-publications/src/blob_writer.rs`. Its workers upload the blobs of one publication in parallel. One marker loop then writes the durability marker of each uploaded blob, as `docs/protocol/cloud/publication-blob-durability.md` defines it.
  - **Queued blob:** a `CompletedBlob` that a worker has sent on the marker channel and that the marker loop has not read yet. The test name calls these "available markers".
- **Background:**
  - A worker puts its blob, then sends a `CompletedBlob` on a channel, then waits for its own confirmation. So each worker holds at most one blob at a time.
  - The marker loop in `mark_completed` blocks on `completed.recv()` for one blob. It adds every blob that is already queued with `completed.try_iter()`, and it marks that batch in one transaction through `mark_batch`.
  - The test uploads 16 blobs with 16 workers. A `Barrier` in the mocked `put` releases all 16 workers at once. It then asserts that at least one transaction marked more than one blob (line 179) and that there were fewer transactions than blobs (line 183).
  - The test runs in the `cloud-rust` suite, which runs `CI=1 cargo nextest run --locked -p mkc-*` (`xtask/src/check/cloud_commands.rs:28`). Every boundary is a mock, so the test needs no Postgres. One way to run it alone: `cargo nextest run -p mkc-publications -E 'test(=tests::blob_writer_coordination_tests::available_markers_are_batched_into_one_transaction)'`.
- **Problem:**
  - The barrier only makes the workers send at about the same time. No mock runs between `put` and the send, so the test cannot hold the marker loop until all blobs are queued. The loop can wake on the first blob and call `try_iter()` before any other worker sends. If this happens for every blob, each transaction holds one blob and both batch assertions fail.
  - On 2026-12-12, attempt 1 of the job "Workspace checks (Rust)" of CI run https://github.com/mokly-ai/mokly/actions/runs/48905114083 failed this test, as test 1,173 of 1,610. nextest then cancelled the 434 tests that had not run. Attempt 2 of the same job on the same commit, `2e9a1fb0a`, passed. That commit changes no file under `crates/mkc-publications`, and the `cloud-rust` suite passed locally on it.
  - The failure text:

    ```text
    panicked at crates/mkc-publications/src/_tests_/blob_writer_coordination_tests.rs:179:5:
    at least one transaction must drain multiple available keys
    ```

- **Impact if no action:** The test fails the CI Rust job now and then, and each failure costs a rerun of that job.
- **Root question:** How does a test prove that the marker loop batches the blobs that are already queued, without depending on thread timing?
- **Options:**
  - **A.** Test `mark_completed` directly in the child test module `crates/mkc-publications/src/_tests_/blob_writer_order_tests.rs`, which already builds `CompletedBlob` values and calls the private `mark_batch`. Send several `CompletedBlob` values on a channel, drop the sender, call `mark_completed`, and assert one transaction for all of them. Move the two batch assertions of the writer test to this test, so no assertion is lost. The writer test keeps its check that every blob is written and marked. Cost: the writer test no longer shows batching under real worker timing. Effort: Small.
  - **B.** Add a test seam after the send in the worker, for example a hook that the test sets to wait until all 16 blobs are queued, so the writer test keeps every assertion. Cost: product code gains a hook for a test, and `blob_writer.rs` has 300 lines, the most that `cargo xtask rust-file-length-lint` allows, so the seam needs a split of the file. Effort: Medium.
  - **C.** Retry the test, or drop the batch assertions. This hides the flake or loses the batching check, and the flaky-test rule of the `testing` skill forbids it. Effort: Small.
- **Left out:** More workers or more blobs, because the race stays.
- **Wider fix:** A, because a test with a fixed input cannot race.
- **Previous examples:** `plans/follow-ups/flaky-app-member-share-stays-open.md`, another test that depends on the order of concurrent events.
- **Related:** `plans/follow-ups/transaction-callbacks-can-hide-store-failures.md`: the same file and seam, `mark_batch` at `blob_writer.rs:266`. Its option B changes the `QueryWork` type that this test mocks. Neither item waits for the other.
- **Recommendation:** A. It tests the batching rule with a fixed input and keeps every assertion, and it needs no product code change.
- **Action:** fix after merge, apply A, because the test is outside this branch, and one fix in its own branch reaches every open branch.
