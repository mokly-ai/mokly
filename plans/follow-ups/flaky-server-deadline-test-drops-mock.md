# Server deadline test can drop its mock early

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: an unrelated flaky test in one of its local runs of `cargo xtask check --suite repository`.
- **Location:** `crates/mokly-server/src/_tests_/work/timeout_tests.rs:13-37`, `crates/mokly-server/src/_tests_/work/support.rs:31-86`, `crates/mokly-server/src/work_page.rs:112-123` and `:140-146`, and `crates/mokly-server/src/work.rs:200-213`.
- **Reason:** The branch that saw the failure changed no file under `crates/mokly-server`, so a separate branch fixes the test or the code.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Unimock:** the mocking crate of the Rust tests, version 0.6.8. A `Unimock` value and its clones share one record of calls, and the original value checks that record when it drops.
  - **Fake time:** a Tokio test with `start_paused = true`. Its clock moves only when the test calls `tokio::time::advance`, or when every task waits on a timer.
  - **Worker permit:** one permit of the semaphore `Workers::workers`, which a preview render holds while it runs.
- **Background:**
  - The test `work::work_tests::timeout_tests::ten_second_deadline_uses_fake_time_and_active_work_drains` of `mokly-server`, at `crates/mokly-server/src/_tests_/work/timeout_tests.rs:13-37`, runs under fake time. It starts one preview whose render blocks, advances the clock to the 10-second deadline, and expects `Rejection::RenderFailed`. It then opens the render with `release(&gate)`, calls `work.stop().await`, and expects a later preview to fail with `Rejection::Capacity`.
  - `blocked_with` in `crates/mokly-server/src/_tests_/work/support.rs:31-86` makes the documents double: a `Unimock` whose `preview` answer waits on a `Condvar` until `release` opens the gate. The test keeps the original value as `_mock`. The job reaches the renderer through an `Arc<dyn Documents>` that holds one clone of it.
  - `preview_delivery` in `crates/mokly-server/src/work_page.rs` runs the render in `tokio::task::spawn_blocking`, at lines 112 to 123. The closure takes the worker permit, the page permit, and the `documents` handle. Its inner closure drops the two permits when it returns. The outer closure drops `documents` after that, when the closure itself ends.
  - The deadline, at lines 140 to 146, drops the job future after 10 seconds. The blocking closure keeps running until the gate opens, because a started `spawn_blocking` task cannot stop.
  - `stop()`, at `crates/mokly-server/src/work.rs:200-213`, closes admission and waits until it holds every worker permit. So it returns as soon as the timed-out render drops its worker permit, which can be before that render drops its `documents` handle.
  - When the test then drops `_mock` while the render thread still holds its handle, Unimock panics, because a clone is still alive. The check is at `src/teardown.rs:58-59` of unimock 0.6.8.
  - A test that awaits the result of its own render is safe, because a `spawn_blocking` task resolves only after its closure has dropped everything that it holds. Two more tests of the same file end after a render that they no longer await: `only_the_latest_queued_edit_of_a_page_reaches_the_renderer`, at lines 39 to 67, and `a_timed_out_job_keeps_its_page_gate_until_the_renderer_stops`, at lines 69 to 102.
  - `crates/mokly-server/README.md:32` says that "the HTTP worker pool drains" the provider requests at shutdown. The doc comment of `Work::stop`, at `work.rs:94`, says "Stop admission and wait for active blocking graph calls." The shutdown order of `docs/protocol/mokly-runtime.md:218-219` asks to cancel outstanding render work, and to drain only comparison generation work.
  - The failure:
    - On 2026-12-02 one local run of `cargo xtask check --suite repository` on a Conductive cloud workspace failed this test once. The suite runs the Rust tests with `cargo nextest run --locked -p "mokly-*" -p xtask`. The run used `CARGO_INCREMENTAL=0` and `CARGO_PROFILE_DEV_DEBUG=line-tables-only`, because the disk was nearly full. The branch changed no file under `crates/mokly-server`.
    - The failure text:

      ```text
      thread 'work::work_tests::timeout_tests::ten_second_deadline_uses_fake_time_and_active_work_drains' (1641505) panicked at /home/user/.cargo/registry/src/index.crates.io-1949cf8c6b5b557f/unimock-0.6.8/src/lib.rs:992:13: Unimock cannot verify calls, because the original instance got dropped while there are clones still alive.
      ```

    - Rerun outcome: the test passed in the three other suite runs that reached it that day. It passed 10 of 10 reruns alone with `cargo nextest run -p mokly-server -E 'test(ten_second_deadline_uses_fake_time_and_active_work_drains)'`, each in 5 to 21 ms.
    - Suspected source, not confirmed by a reproduction: the window on the blocking thread between the drop of the worker permit and the drop of the `documents` handle. A loaded machine can pause the blocking thread in that window, while the test thread finishes `stop()` and drops `_mock`.
- **Problem:** The test can drop its `Unimock` while the timed-out render still holds a clone. `stop()` returns when that render drops its worker permit, which can come before it drops its `documents` handle. One run of 2026-12-02 failed with the panic that this window gives.
- **Impact if no action:** The Rust tests of the gate fail now and then for a reason that no change caused, and a rerun hides the cause.
- **Root question:** How does a test of `Workers` end only after every render that it started has dropped what it holds?
- **Options:**
  - **A.** Wait for an explicit signal in the tests. In `support.rs`, wrap the clone that the job gets in a small `Documents` type that signals when it drops. After `work.stop().await`, the three tests that end after a render that they no longer await drop their own handles and wait for that signal, before `_mock` drops. Only test code changes, and every assertion stays. Effort: Small.
  - **B.** Release the worker permit last in the render closure of `work_page.rs:112-123`: drop `documents` and `previews` before the two permits. In the inner closure, bind them to locals that come after the permits, or drop them before it returns. A capture of the inner closure alone does not do it, because the captures of a closure drop after the locals of its body. `stop()` then returns only after each render that it waits for has dropped its handles, so the pool drains its requests as the README says. Add a regression test that uses event order: a `Documents` double whose drop blocks until the test opens it, and `stop()` stays pending until then. Cost: a product change for a window that only a test double shows today. Effort: Small.
- **Left out:**
  - Turn off the check of the documents double when it drops, as `job()` in `support.rs` already does for its clock with `no_verify_in_drop()`. It loosens the test, because it hides a handle that outlives `stop()`, and the `testing` skill keeps a loosened assertion for the user.
  - A sleep, a retry, or a longer wait before the test ends. The `deterministic-tests` reference of the `testing` skill forbids each of them.
  - `stop()` awaits each blocking render task, also a timed-out one, through the task handle that the deadline drops today. B gives the same result with a smaller change.
- **Wider fix:** B. It removes the window for every caller of `stop()`, so that no test of `Workers` needs a wait of its own.
- **Previous examples:** `plans/follow-ups/flaky-postcss-context-release.md` records a test whose check ran before an asynchronous release had ended, on a busy runner, and that did not fail again in 100 repetitions.
- **Related:** `plans/follow-ups/serve-file-delivery-shutdown.md`, the same code: both depend on what `Workers::stop` waits for. Its option D stops the wait for abandoned file work, and option B here makes the permit wait cover every handle of a render. Design the two together.
- **Recommendation:** B. It makes the wait of `stop()` cover every handle of a render, and it turns the race into a regression test that fails every time without the fix.
- **Action:** ask the user, because the failure did not reproduce in 10 reruns and its source is a reading of the code, so no option is clearly best until a reproduction confirms the source.
