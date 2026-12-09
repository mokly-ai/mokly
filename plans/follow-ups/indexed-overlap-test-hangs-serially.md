# Indexed overlap test hangs on a lost override

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, the fresh check of its
  follow-up items.
- **Location:** `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs:11-33`.
- **Reason:** The test came to `origin/main` in `86b7d5765` (#296), and the
  branch that found the hang does not change its file.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Indexed tasks:** `RenderWorkers::comparison_tasks` in
    `crates/mokly-graph/src/workers.rs`. It runs a `ComparisonTask` once for
    each index and returns when every index is done.
  - **Override:** the body of `comparison_tasks` that `ThreadWorkers` writes.
    It runs the indexes on its worker pool. Without it, the trait default runs
    every index on the calling thread, one after the other.
- **Background:** `indexed_tasks_overlap_once_on_the_existing_pool` proves that
  two indexes run at the same time on two worker threads of
  `ThreadWorkers::new(2)`. Each index records its thread, then waits on one
  two-party `std::sync::Barrier`, so no index ends before both started. After
  `comparison_tasks` returns, the test asserts both indexes, two different
  threads, and no run on the calling thread.
- **Problem:** When the override is lost, the default runs index 0 on the
  calling thread. Its barrier wait never ends, because index 1 starts only
  after index 0 returns. No thread ends and no sender drops, so nothing can
  break the wait. nextest stops the test after 300 s (`.config/nextest.toml:21`)
  with no cause, and a plain `cargo test` waits without end. An override that
  runs both indexes one after the other on one worker thread hangs the same
  way.
- **Impact if no action:** The regression that the test exists to catch costs
  300 s in the gate and gives no failure text.
- **Root question:** How does the test fail with a cause, well before the
  runner limit, when the two indexes do not run at the same time?
- **Options:**
  - **A.** Before the barrier wait, assert that the index does not run on the
    calling thread, with a message. A lost override then panics at once on the
    calling thread. Cost: an override that runs both indexes in series on one
    worker thread still hangs. Effort: Small.
  - **B.** Replace the barrier with a wait of at least 10 s for the other index
    to start: a `Mutex` count of started indexes and a `Condvar` with
    `wait_timeout_while`. The index fails with a message such as "index 0
    waited 10 s, and the other index did not start". The "Allowed clock uses"
    of the shared `testing` skill permit polling deadlines of at least 10 s.
    Cost: a lost override fails after 10 s, not at once. Effort: Small.
  - **C.** Do A and B. A lost override fails at once, and every other series
    run fails after 10 s. Cost: two checks for one property. Effort: Small.
- **Left out:** A channel handshake in place of the barrier, because the test
  thread waits inside `comparison_tasks` and cannot answer, and no thread ends
  when the indexes run in series. Checks of the thread ids without a wait,
  because two short indexes can run one after the other on one worker, so the
  test would fail now and then.
- **Wider fix:** None here. The class, threaded test waits that hang without a
  cause, has its own item with a rule in the shared `testing` skill as its
  wider fix: `plans/follow-ups/threaded-test-waits-without-exit.md`.
- **Previous examples:** `b343edfbc` (#543) gave two render writer waits a
  sender that the writer thread owns. The static projection overlap test came
  to end its held wait through thread-owned senders on 2026-12-02.
- **Related:**
  - `plans/follow-ups/threaded-test-waits-without-exit.md`: the class of this
    item. Its option C asks for the deadline of option B here when no thread
    end can break a wait.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: its option
    B removes the default body of `comparison_tasks`, so a lost override can
    no longer compile. An override that runs the indexes in series still
    hangs this test.
  - `plans/follow-ups/indexed-results-helper.md`: its option C adds the overlap
    test of a new helper beside this file. That test can use the same
    deadline.
  - `plans/follow-ups/stream-forwarders-untested.md`: it names this test as the
    one that covers the `ThreadWorkers` link of the indexed tasks. A lost
    wrapper forward and a lost override have the same cause: the trait default
    runs every index on the calling thread.
  - [cargo-test-commands-have-no-hang-limit.md](./cargo-test-commands-have-no-hang-limit.md): the same gap. Its answer decides whether a plain `cargo test` run of this test has a limit.
- **Recommendation:** B. One deadline makes every series run fail with a
  cause, and the testing rules allow it.
- **Action:** fix after merge, apply B, because the test predates the branch
  that found the hang and lies outside its files.
