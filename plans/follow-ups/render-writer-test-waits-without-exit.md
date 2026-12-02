# Render writer tests wait forever on writer exit

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-26, from the branch `calummoore/ci-speed-flaky-follow-ups-a-ube3`, the finding checks of review findings 1 and 9.
- **Location:** `crates/mokly-compare/src/_tests_/render_writer_tests.rs:88`, `crates/mokly-compare/src/_tests_/render_writer_startup_tests.rs:98`, `:101`, and `:118`, and `crates/mokly-compare/src/_tests_/render_writer_state_tests.rs:114`, `:124`, `:132`, and `:134`.
- **Reason:** All eight waits were already on `origin/main`, and the branch that found them fixed only the waits that it added.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Writer thread:** the `mokly-documents` thread that `DocumentWriter::start` in `crates/mokly-compare/src/render_writer_control.rs` spawns. It saves rendered documents for reuse.
  - **Idle writer helper:** `IdleWriter` in `crates/mokly-compare/src/_tests_/idle_writer.rs`. Its writer thread owns a sender, so a test that waits on it fails at once when the thread cannot start or ends.
- **Background:**
  - Each wait below reads a channel whose sender lives in a test double that the store keeps: the backend mock, the image source mock inside the store's own `Startup`, the identity mock, or the observer mock. So the sender stays alive while the store lives, also after the thread that signals ends.
  - The waits, with the stage at which the signalling thread must end, or stop, for the wait to hang:
    - `a_full_key_queue_returns_the_render_while_disk_publication_is_blocked`, `waiting.recv()` at line 88: the thread ends after its first idle signal and before it calls `save`. A spawn failure does not reach this wait. On 2026-11-26, a forced spawn failure, an impossible stack size on the writer thread, made this test fail at once in the idle writer helper.
    - `prepared_writer_reads_while_writes_wait_for_completed_changes`, `hashing.recv()` at line 98: the thread cannot start, or ends before it calls `digest`. This test starts its writer through the idle writer helper, whose `TraceStoreObserver` takes the start warning without a panic.
    - The same test, `bootstrapped.recv()` at line 101: the thread ends after `digest` and before it calls `initialize`.
    - The same test, `written.recv()` at line 118: the thread ends after the resume and before it calls `save`.
    - `delayed_contention_records_keep_complete_idle_state_at_the_highest_sequence`, `initialization_seen.recv()` at line 114, `active_seen.recv()` at line 124, and `completion_seen.recv()` at line 134: the writer thread ends before it reaches the identity or observer call that sends on each channel.
    - The same test, `busy_seen.recv()` at line 132: the writer thread does not send this signal. The contention thread that the test starts at line 126 sends it. Its `offer` fails `try_lock` and calls `Shared::contended` (`crates/mokly-compare/src/render_writer.rs:74-75`, in `DocumentWriter::offer`, and `crates/mokly-compare/src/render_pending.rs:204-216`, `Shared::contended`), whose observer call sends on `busy`. Meanwhile the writer thread holds the pending lock and waits in its `active` callback (`render_writer.rs:177-200`, in `render_writer::run`). The wait hangs when the contention thread ends before that call. It also hangs when a regression makes `offer` block on the pending lock: the contention thread then waits for the writer thread, the writer thread waits for a release that the test sends only after this wait, and no thread ends.
    - A start failure does not reach the four waits of this test. `DocumentWriter::start` then calls `observer.warning` on the test thread (`render_writer_control.rs:194-195`, in `DocumentWriter::start`, after `Shared::disable`). The observer mock of this test answers only `state` (`render_writer_state_tests.rs:74-91`), and `StoreObserver::warning` has no default body (`crates/mokly-compare/src/render_pending.rs:30`). So Unimock panics, and the test fails at once.
  - Only the spawn failure was probed. The other stages come from a read of the code.
  - Since `bfb41cfe8` (2026-11-30), `.config/nextest.toml:21` stops each Rust test after 300 s (`slow-timeout = { period = "60s", terminate-after = 5 }`), under `docs/protocol/ci-test-timing.md`.
- **Problem:** When the signalling thread ends or stops at one of these stages, the test waits until nextest stops it after 300 s and shows no cause. A plain `cargo test` run waits without end.
- **Impact if no action:** A writer start failure costs 300 s in one test, and an early end of the writer thread costs 300 s in each test that waits on it. A blocking `offer` costs 300 s in the contention test. None of them gives failure text.
- **Root question:** How do these tests learn that the thread that must signal ended, or can no longer signal, before it sent the signal that they wait for?
- **Options:**
  - **A.** Wait with `recv_timeout` and a deadline of at least 10 s, as `crates/mokly-compare/src/_tests_/process_stop_tests.rs:62` does, and fail with a message. The "Allowed clock uses" of the shared `testing` skill permit such polling deadlines. A real hang still takes the whole deadline. Effort: Small.
  - **B.** Wait in a loop that also checks the receiver of the idle writer helper, and fail when it disconnects. `std::sync::mpsc` has no select, so the loop polls both receivers. The state test starts its writer with `DocumentWriter::prepared` (`render_writer_state_tests.rs:103`), and the helper fixes the observer to `TraceStoreObserver` (`idle_writer.rs:39`). So that test must call `DocumentWriter::start` with its own observer mock and its own idle sender. Cost: it does not reach `busy_seen.recv()` at line 132, whose signal comes from the contention thread. Effort: Small.
  - **C.** Move each sender out of the double that the store keeps, so that it drops with the thread that signals:
    - The store keeps `backend`, `observer`, and `startup` (`render_writer_control.rs:197-208`, the value that `DocumentWriter::start` returns), and the writer thread gets only `Arc` copies of them. Only `cache` and `idle` go to the writer thread alone (`render_writer_control.rs:143-189`, in `DocumentWriter::start`).
    - So each test passes a wrapper of the `RenderCache` trait (`crates/mokly-graph/src/cache.rs:63`, six methods, three with default bodies) that forwards to its real cache and holds the writer-side senders. The test keeps no handle to that wrapper. A test that reads the cache keeps a handle to the inner cache only.
    - The closure of the contention thread at `render_writer_state_tests.rs:126` holds the `busy` sender.
    - The backend, image source, identity, and observer doubles send through a `Weak` handle to those senders.
    - Each wait then fails at once when its thread ends or cannot start, `hashing.recv()` at `render_writer_startup_tests.rs:98` included.

    Cost: an `offer` that blocks on the pending lock still hangs `busy_seen.recv()` at line 132, because no thread ends. This changes how the doubles get their senders in three test files. Effort: Small.

  - **D.** Do C, and give `busy_seen.recv()` at line 132 the deadline of A. Cost: a blocking `offer` fails only after the deadline. Effort: Small.
- **Left out:** A retry or a sleep, because the testing rules forbid them.
- **Wider fix:** None here. The class, threaded test waits that hang without a cause, has its own item with a rule in the shared `testing` skill as its wider fix: `plans/follow-ups/threaded-test-waits-without-exit.md`.
- **Previous examples:** The idle writer helper fixed the same class for the first offer of two of these tests on 2026-11-26.
- **Related:**
  - `plans/follow-ups/threaded-test-waits-without-exit.md`: the class of this
    item, with a rule in the shared `testing` skill as its wider fix. Its
    recommended rule matches option D here. If the user chooses its option B,
    a deadline on every cross-thread wait, apply option A here instead.
  - `plans/follow-ups/render-store-resume-state-record.md`: its option A
    changes the resume path that
    `delayed_contention_records_keep_complete_idle_state_at_the_highest_sequence`
    drives. That item must keep every assertion of `render_writer_state_tests.rs`,
    and a wrong order there deadlocks the observer waits of the same test.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same test.
    Its option C lets `DocumentWriter::offer` wait for the pending lock in
    `build` and `publish`, and keeps `try_lock` in the Serve writer that
    `delayed_contention_records_keep_complete_idle_state_at_the_highest_sequence`
    uses. A C that also made the Serve writer wait would hang that test at
    `busy_seen.recv()`, which option D here bounds.
- **Recommendation:** D. It gives seven waits an end signal from the thread itself with no time limit, and it bounds the one wait that no thread end can break.
- **Action:** fix after merge, apply D, because all eight waits predate the branch that found them.
