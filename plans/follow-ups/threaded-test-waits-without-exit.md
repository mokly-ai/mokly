# Threaded test waits can hang without a cause

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from branch
  `calummoore/conductive-page-writes-at-full-cpu-998a`, the wider fix of a test
  finding of its second review round.
- **Location:**
  - `skills/testing/references/deterministic-tests.md:42` and `:68` in the
    shared skills repository `Firna-AI/skills`, checked at commit `7e6c9c8`.
  - The render writer waits at
    `crates/mokly-compare/src/_tests_/render_writer_tests.rs:88`,
    `crates/mokly-compare/src/_tests_/render_writer_startup_tests.rs:98`,
    `:101`, and `:118`, and
    `crates/mokly-compare/src/_tests_/render_writer_state_tests.rs:114`,
    `:124`, `:132`, and `:134`.
  - `Closes` at `crates/mokly-static/src/_tests_/comparison_details_bases.rs:49`.
  - The barrier wait at
    `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs:20`.
- **Reason:** The wider fix changes a rule of the shared `testing` skill, and
  no recorded user decision covers that change.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Readiness signal:** a channel message, a barrier, or a similar handshake
    that a test thread waits for before it goes on. The `testing` skill names
    it as a deterministic method instead of a sleep.
  - **Signalling thread:** the thread that must send the readiness signal,
    such as a writer thread or a scoped thread that the test starts.
- **Background:**
  - Some tests wait for a readiness signal from another thread. When the
    signal can never come, the wait never ends.
  - A signal can never come when its sender lives longer than the signalling
    thread, for example inside a test double that the code under test keeps.
  - It can also never come when the signalling party never runs on a thread of
    its own, as with a barrier whose two parties run on one thread.
  - nextest then stops the test after 300 s (`.config/nextest.toml:21`, since
    `bfb41cfe8`) with no cause. A plain `cargo test` waits without end.
  - `skills/testing/references/deterministic-tests.md` names "an explicit
    readiness signal" at line 68. Its "Allowed clock uses" at line 42 allow
    runner timeouts and polling deadlines of at least 10 s. It says nothing
    about a signal that can never come.
  - Recorded case: the eight render writer waits of
    `plans/follow-ups/render-writer-test-waits-without-exit.md`. Each sender
    lives in a double that the store keeps. The wait at
    `render_writer_state_tests.rs:132` waits for a contention thread that the
    test starts. When a regression makes its offer block on a lock, no thread
    ends, so nothing breaks the wait. Commit `b343edfbc` (#543) moved the
    first-offer wait of two of those tests to `IdleWriter`
    (`crates/mokly-compare/src/_tests_/idle_writer.rs`), whose writer thread
    owns its sender.
  - Recorded case: the overlap case of
    `a_failed_path_stops_every_projection_of_a_later_path_that_has_not_started`
    in `crates/mokly-static/src/_tests_/comparison_details_tests.rs`. On
    2026-12-02 its held thread came to own the start sender through the
    `Closes` guard of
    `crates/mokly-static/src/_tests_/comparison_details_bases.rs:49`, and the
    test came to own the release sender. A forced skip of the held read then
    failed in 0.00 s.
  - Recorded case: `indexed_tasks_overlap_once_on_the_existing_pool` in
    `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs:11`. Its
    two-party `Barrier` never opens when both indexes run on one thread, so a
    lost `ThreadWorkers::comparison_tasks` override shows only as a 300 s
    timeout. `plans/follow-ups/indexed-overlap-test-hangs-serially.md` fixes
    it.
- **Problem:** No rule tells a test author how to make such a wait end with a
  cause. So each new handshake can repeat the hang.
- **Impact if no action:** A regression in a threaded test costs 300 s for
  each waiting test in the gate and gives no failure text.
- **Root question:** How does every threaded test fail with a cause, well
  before the runner limit, when the signal that it waits for can never come?
- **Options:**
  - **A.** Fix each wait when a review finds it, as the render writer item, the
    projection fixture, and the barrier item do. Cost: each new test can repeat
    the hang. Effort: Small for each wait.
  - **B.** Add a rule to `skills/testing/references/deterministic-tests.md`:
    give each cross-thread wait in a test a deadline of at least 10 s and a
    failure message, as its "Allowed clock uses" permit. Cost: each hang fails
    only after the deadline. The rule is guidance in another repository, and
    it changes no existing test. Effort: Small.
  - **C.** Add a rule next to "an explicit readiness signal" in the same file:
    - Tie each readiness sender to the thread that signals, so that the wait
      ends when that thread returns, panics, or cannot start. When product
      code starts the thread, pass the sender through a parameter or a double
      that only that thread holds. `DocumentWriter::start` takes its `idle`
      sender as such a parameter
      (`crates/mokly-compare/src/render_writer_control.rs:68-78`).
    - Release a held thread through an owner that drops during unwinding.
    - Give a wait that no thread end can break, such as a barrier party that
      never runs or a thread that can block, a deadline of at least 10 s and a
      failure message.

    Cost: a longer rule. The rule is guidance in another repository, and it
    changes no existing test. Effort: Small.

  - **D.** Add a held-call helper to `crates/mokly-test-support`. The
    controller runs the held work on a scoped thread that owns the readiness
    sender, and dropping the controller releases the held call. Cost: a new
    shared test API. It does not reach waits that product code signals, and it
    does not reach barrier waits. Effort: Medium.
- **Left out:** An ast-grep rule, because a pattern cannot see whether a
  sender outlives the thread that signals.
- **Wider fix:** C, because it reaches every kind of recorded wait: the waits
  that a test thread signals, the waits that product code signals, and the
  waits that no thread end can break. B reaches them too, but every hang then
  waits for the deadline. D reaches only the first kind.
- **Previous examples:** `b343edfbc` (#543) for the first-offer waits of two
  render writer tests, and the projection overlap test of 2026-12-02.
- **Related:**
  - `plans/follow-ups/render-writer-test-waits-without-exit.md`: eight
    recorded waits of this class. Its recommended option ties each sender to
    the thread that signals and gives the one wait that a blocked offer can
    hold a deadline, as option C here says. If the user chooses option B here,
    that item applies its deadline option to every wait instead.
  - `plans/follow-ups/indexed-overlap-test-hangs-serially.md`: the recorded
    barrier wait. Its option B is the deadline that option C here gives a wait
    that no thread end can break.
  - The shared `testing` skill gained its rule for tests of waits that a
    signal opens in `Firna-AI/skills` pull request #116 (2026-12-04). A skill
    change for this item extends that rule.
  - `plans/follow-ups/order-tests-skip-step-swaps.md`: a weak link. It also
    asks the user for a change to the shared `testing` skill, a new break in
    the section "Prove that each test can fail" of `skills/testing/SKILL.md`.
    It shares no file and no cause with this item. One skills branch can carry
    both answers.
  - `plans/follow-ups/indexed-results-helper.md`: its option C moves the
    projection overlap test, a recorded case here, to a new shared helper. The
    moved test must keep the start sender that its held thread owns and the
    release sender that the test owns.
  - `plans/follow-ups/detached-node-child-pid-wait-flaky-macos.md`: a shared
    wider fix. The wait of `read_pid` at
    `crates/mokly-compare/tests/script_session_tests.rs:119` is a wait for a
    thread that can block. It has the 10-second deadline of option C here,
    but no failure message. If the user chooses option C here, options B and
    F of that item fit it. If the user chooses option B here, a failure
    message on its present deadline is enough.
  - `plans/follow-ups/macos-plain-group-test-timeout.md`: a shared wider fix.
    The two 10-second waits of
    `crates/mokly-platform/tests/plain_group_tests.rs` wait for a reader thread
    that can block. They have the deadline of option C here, but no failure
    message. Option A of that item gives them one.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: a weak
    link, the same test file and one shared cause. The trait default of
    `RenderWorkers::comparison_tasks` runs every index on the calling thread,
    so a lost `ThreadWorkers` override hangs the recorded barrier wait at
    `crates/mokly-graph/src/_tests_/indexed_workers_tests.rs:20`. Option B of
    that item removes that default, so the loss cannot compile. The rule here
    still covers every other wait. Neither item waits for the other.
  - [cargo-test-commands-have-no-hang-limit.md](./cargo-test-commands-have-no-hang-limit.md): the same gap. Its answer decides whether a plain `cargo test` run of these tests has a limit.
  - `plans/follow-ups/flaky-timeout-items-omit-the-bounded-waits.md`: a weak link, the same file `skills/testing/references/deterministic-tests.md`. Its options C and E change the section "Unrelated flaky tests" there, and B here adds a deadline rule to the same file. One pull request to the skills repository can carry both. Neither item waits for the other.
- **Recommendation:** C. It makes most waits fail at once and bounds the rest,
  at the lowest cost.
- **Action:** ask the user, because C changes the shared `testing` skill, a
  rule in force, and no recorded user decision covers that change.
