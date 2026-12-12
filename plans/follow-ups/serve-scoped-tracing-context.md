# Carry the tracing subscriber across Serve thread hops

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-11-17, from the options check of the render worker tracing
  decision in the parallel comparison plan on branch
  `calummoore/mokly-parallel-view-comparison-n4kr`. The check listed this
  outside the scope.
- **Location:**
  - `crates/mokly-server/src/application_evidence.rs:43`, `:103` and `:153-158`.
  - `crates/mokly-server/src/asset_response.rs:65` and `clients.rs:73`.
  - `crates/mokly-server/src/background.rs:158-162` and `:179`.
  - `crates/mokly-server/src/changes_background.rs:99-107` and `:199-206`.
  - `crates/mokly-server/src/changes_execution.rs:41-45`, `:51`, `:88-90` and
    `:207-209`.
  - `crates/mokly-server/src/changes_seed.rs:26-33`.
  - `crates/mokly-server/src/comparison_requests.rs:70-84` and `:123-128`.
  - `crates/mokly-server/src/json_delivery.rs:195-205`.
  - `crates/mokly-server/src/work.rs:222-233`.
  - `crates/mokly-server/src/work_background.rs:104-117` and `:167-168`.
  - `crates/mokly-server/src/work_delivery.rs:28-31`, `:64-72` and `:96-104`.
  - `crates/mokly-cli/src/entry_serve.rs:270-272`,
    `crates/mokly-cli/src/serve_preparation.rs:48-50` and
    `crates/mokly-cli/src/serve_rebuild.rs:130-147`.
  - `crates/mokly-graph/src/worker_context.rs`, the helper of the render pool.
- **Reason:** The hops lie outside the parallel comparison change, and the
  production timing output is not affected, so the fix waits for its own
  branch.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Subscriber:** the `tracing` collector of spans and events. Serve's
    timing layer is one, in `crates/mokly-cli/src/serve_trace.rs`.
  - **Dispatch:** the `tracing` handle of one subscriber. Each thread has a
    default dispatch.
  - **Scoped subscriber:** a subscriber that `tracing::subscriber::with_default`
    or `set_default` makes the default dispatch of one thread, for one scope.
  - **Thread hop:** a call that moves work to another thread: `tokio::spawn`,
    `tokio::task::spawn_blocking`, or a new `std` thread.
- **Background:**
  - Production installs one global subscriber. `crates/mokly-cli/src/serve_timing.rs:33-34`
    calls `serve_trace::install` when `--debug-timings` is set. That function
    calls `tracing::subscriber::set_global_default` at
    `crates/mokly-cli/src/serve_trace.rs:48`. A global default is the default
    dispatch of every thread.
  - Tests can use scoped subscribers instead. For example,
    `crates/mokly-cli/src/_tests_/serve_trace_tests.rs:111` captures records
    with `mokly_test_support::subscriber::with_default`. That helper calls
    `tracing::subscriber::with_default`, so the subscriber is the default
    dispatch of the calling thread only.
  - Every test capture in the Mokly crates uses the test-only crate
    `crates/mokly-test-support`. The first capture in a test process installs
    a global subscriber that records nothing. It makes each span ask the
    dispatch of its own thread, so parallel tests do not lose the spans of a
    scoped capture. It does not carry a dispatch across a thread hop. A test
    binary that uses the crate cannot install another global subscriber.
  - Two cloud tests capture without that crate.
    `crates/mkc-api/src/_tests_/upload/build/authorization_tests.rs:20-25`
    sets its own `fmt` subscriber with `set_default`, and
    `crates/mkc-publications/src/_tests_/build_worker/warning_tests.rs:226-227`
    uses `dispatcher::with_default`.
  - Eighteen Serve thread hops carry the caller's span, but not its dispatch.
    Seventeen are in `crates/mokly-server/src`:
    - Thirteen call `spawn_blocking` with `parent.in_scope(...)`:
      - `application_evidence.rs:153-158` and `background.rs:158-162`, for
        `completed_many`.
      - `changes_background.rs:199-206`, for `source.references`.
      - `changes_execution.rs:41-45`, `:88-90` and `:207-209`, and
        `changes_seed.rs:26-33`.
      - `comparison_requests.rs:123-128`, for the selected capture.
      - `json_delivery.rs:195-205`, for the gzip encoding.
      - `work.rs:222-233`, for a preview render.
      - `work_delivery.rs:28-31`, `:64-72` and `:96-104`.
    - Two call `spawn_blocking` with a job that enters the span that it
      carries:
      - `LookupJob` at `work_background.rs:104-117` enters it at lines 58-62.
      - `ResumeJob` at `work_background.rs:167-168` enters it at line 73.
    - Two call `tokio::spawn` with `.instrument(tracing::Span::current())`:
      `changes_background.rs:99-107` and `comparison_requests.rs:70-84`.
  - The eighteenth is in `crates/mokly-cli/src/serve_preparation.rs:48-50`.
    It runs the first Serve preparation with `parent.in_scope(...)`.
  - One more hop opens a new span after it.
    `crates/mokly-cli/src/serve_rebuild.rs:130-147` opens the `watch.action`
    span on the blocking thread, so that span also goes to the default
    dispatch of that thread.
  - Seven more hops carry no tracing context. Six are in `mokly-server`:
    `application_evidence.rs:43` and `:103`, `asset_response.rs:65`,
    `background.rs:179`, `changes_execution.rs:51`, and `clients.rs:73`. The
    seventh is `crates/mokly-cli/src/entry_serve.rs:270-272`.
  - That hop of `entry_serve.rs` starts the Serve background with
    `tokio::spawn`, with no span and no dispatch. The task runs
    `UsagePass::run` at `crates/mokly-server/src/background.rs:44-86`. It
    opens the `serve.background` span at line 90, and it runs the Changes pass
    at line 73.
  - The task of the evidence completion queue starts at
    `application_evidence.rs:43` with no span and no dispatch. So its hop at
    line 153 carries an empty span. A carrier of the dispatch at line 153 would
    also take the dispatch of the worker thread, not the caller's.
  - In `tracing`, an entered span reports to its own subscriber. A new span
    or event uses the default dispatch of the current thread.
    `tracing::Span::current()` also asks that default dispatch.
  - So after one of these hops, new spans, events, and `record` calls on
    `Span::current()` go to the global default. Under a scoped subscriber of
    the caller's thread, they do not reach that scoped subscriber.
  - The render pool of `mokly-graph` carries both values. `WorkerContext` in
    `crates/mokly-graph/src/worker_context.rs` captures `tracing::Span::current()`,
    `tracing::dispatcher::get_default(Clone::clone)` and the render scheduling
    class `RenderClass`. It runs each job in the class, under
    `tracing::dispatcher::with_default(&dispatch, || parent.in_scope(job))`.
    It is private to `mokly-graph`.
  - Two other hops carry the dispatch with their own code. The base
    preparation thread of Serve does it at
    `crates/mokly-cli/src/serve_eager_task.rs:107-111`. The stylesheet class
    map workers do it at `crates/mokly-render/src/stylesheet_class_maps.rs:88-105`.
  - A code read shows that the Changes classification runs after two hops
    that lose a scoped subscriber:
    - `ChangesPass::execute` opens the `changes.classify` span at
      `changes_execution.rs:21-22`.
    - Its hop at `:41-45` runs `prepare`, which calls `source.classify` at
      `:138`.
    - In the CLI, `Source::classify` at
      `crates/mokly-cli/src/serve_changes.rs:165-172` calls `classify_native`.
      It prepares and captures the base, or reuses the base that Serve kept
      from an earlier classification, and it compares the views.
    - `execute` itself runs inside the `tokio::spawn` hop at
      `changes_background.rs:99-107`.
    - That hop runs inside the Serve background task that `entry_serve.rs:270`
      starts with no context. So on a runtime with more than one thread, a
      scoped subscriber loses the classification at that first hop, before
      any of the 18 hops.
    - The error path records `status` on `tracing::Span::current()` inside
      the blocking hop of `changes_execution.rs:87-89`, at line 97.
  - No test or run has checked which spans, events, and status records a
    scoped subscriber loses at these hops. This effect follows from the
    `tracing` rules above. Nobody reproduced it.
  - The Serve trace test
    `spans_keep_blocking_parents_and_report_only_committed_work_as_ok` in
    `crates/mokly-server/src/_tests_/changes_trace_tests.rs` runs in
    `in_runtime` of `crates/mokly-server/src/_tests_/changes_trace_support.rs`.
    That current-thread test runtime runs spawned tasks on the calling thread,
    which uses the capture. It makes the capture the default dispatch of each
    blocking thread when the thread starts. So that test sees the work after
    the hops, and it cannot show this loss.
  - No production symptom was observed.
  - On 2026-12-09, `crates/mokly-cli/src/entry_serve.rs` has 299 lines.
    `cargo xtask rust-file-length-lint` caps each Rust file at 300 lines,
    with no override. Options A, B and D edit its line 269, so a change that
    adds lines there must first move code out of the file.
- **Problem:** Eighteen Serve thread hops carry the caller's span but not the
  caller's subscriber: 17 in `mokly-server` and 1 in `mokly-cli`. Seven more
  hops carry neither, and the Serve background starts at one of them. Under a
  scoped subscriber, the spans, events, and status records after these hops
  can miss that subscriber, the Changes classification included.
- **Impact if no action:** A test or an embedding host that captures Serve
  timing with a scoped subscriber can miss the work after these hops. This
  can include the classification and its status record. The production
  timing output stays complete, because the CLI installs a global subscriber.
- **Root question:** How should every Serve thread hop keep its work in the
  caller's subscriber, also when that subscriber is scoped to one thread?
- **Options:**
  - **A.** At each of the 18 hops, capture the dispatch with the span. Wrap
    each blocking closure in `tracing::dispatcher::with_default`, and each
    spawned future in
    `tracing::instrument::WithSubscriber::with_current_subscriber`. Also wrap
    the three task starts in which some of these hops run,
    `application_evidence.rs:43`, `entry_serve.rs:270` and the connection
    tasks of `clients.rs:73`, so that those hops capture the caller's
    dispatch. The request-path hops, such as `json_delivery.rs:195-205`, run
    in those connection tasks. Cost: 21 local edits and a test with a scoped
    subscriber that first shows the loss. A leaves out the hop of
    `serve_rebuild.rs:130-147` and the four other hops with no context. A new
    hop can forget the rule, as the hop of `serve_rebuild.rs` shows. Effort:
    Medium.
  - **B.** Add one `mokly-server` helper that carries the span and the
    dispatch, as `WorkerContext` does for the render pool. Use it at every
    hop of `mokly-server`, for blocking closures and for spawned futures.
    Export it to `mokly-cli`, which depends on `mokly-server`, for the hops of
    `entry_serve.rs`, `serve_preparation.rs` and `serve_rebuild.rs`. Cost: a
    small new module, one more public item of `mokly-server`, and a test with
    a scoped subscriber that first shows the loss. Effort: Medium.
  - **C.** Change nothing, and state that a timing capture needs a global
    subscriber. A test that needs Serve spans then runs in its own test binary
    with a global subscriber. Cost: the limitation stays for embedding hosts
    and for scoped test captures. Effort: Small.
  - **D.** Export the tracing part of `WorkerContext` from `mokly-graph`,
    which `mokly-server` and `mokly-cli` already depend on. Use it at every
    Serve hop: the 18 hops, the hop of `serve_rebuild.rs`, and the seven hops
    with no tracing context, `entry_serve.rs:270` and
    `application_evidence.rs:43` included. Cost: one more public item in
    `mokly-graph`, and the same scoped test as B. The export must split the
    span and the dispatch from the render scheduling class, or each Serve hop
    also takes the class of its caller. Effort: Medium.
- **Left out:**
  - A global subscriber for each test fails the goal. A process can set its
    global default only once, so parallel tests in one binary cannot each own
    one.
  - Running the hopped work on the caller's thread breaks the rule that
    blocking Serve work stays off the HTTP event loop.
  - A lint that rejects a span-only hop is a new check, so it needs the user,
    and D removes the case without a check.
- **Wider fix:** D. One helper then carries the span and the dispatch at
  every thread boundary of the render pool and of Serve. A new hop in either
  crate uses the same rule, and the local copies of
  `serve_eager_task.rs:107-111` and `stylesheet_class_maps.rs:88-105` can use
  it too.
- **Previous examples:** The `ThreadWorkers` methods in
  `crates/mokly-graph/src/workers.rs` used the same span-only pattern. On
  2026-11-17, the parallel comparison change, #296, commit `86b7d5765`, added
  `WorkerContext` to carry the dispatch too.
- **Related:**
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): the
    same goal, a timing status that matches the outcome of its work. That
    item makes the timing reporter end each stage span with `error` unless
    the span records `ok`, and it names this item as its previous example.
    This item carries the subscriber across Serve thread hops. The fixes
    change different code.
  - [render-store-idle-work-owners.md](./render-store-idle-work-owners.md):
    a shared helper. Its option C runs each blocking Serve job of
    `mokly-server` through one helper under a write activity lease. Options B
    and D here put a helper at the same `spawn_blocking` sites. One helper can
    carry the lease, the span and the dispatch, so one branch can build both.
  - [build-warning-lost-when-attempt-task-stops.md](./build-warning-lost-when-attempt-task-stops.md):
    a shared helper. Its option A carries the caller's `tracing` dispatcher
    into a blocking task, as `crates/mokly-graph/src/worker_context.rs` does.
    The helper that D here exports from `mokly-graph` can serve it, because
    the cloud may depend on the Mokly crates. Neither waits for the other.
  - [same-route-waits-hold-workers.md](./same-route-waits-hold-workers.md):
    the same code. Its options C and D move the file jobs of
    `crates/mokly-server/src/work_delivery.rs`, whose hops at `:28-31`,
    `:64-72` and `:96-104` the options here wrap. The change that lands second
    adapts. Neither item waits for the other.
  - [changes-detail-revision-copies.md](./changes-detail-revision-copies.md):
    a weak link, the same function. The hop at `changes_execution.rs:207-209`
    runs inside `install_ready`, which that item measures and changes. Neither
    item waits for the other.
  - [json-gzip-route-test-gaps.md](./json-gzip-route-test-gaps.md): a weak
    link, the same function. The hop at `json_delivery.rs:195-205` runs inside
    `Gzip::get`, which that item tests. Neither item waits for the other.
  - [eager-base-warm-readiness-cost.md](./eager-base-warm-readiness-cost.md):
    a weak link, the same code. Its options change the base preparation task
    at `crates/mokly-cli/src/serve_eager_task.rs:108-140`, which carries the
    dispatch with its own code. The helper of D here can replace that code.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
  - [cli-commands-drop-tracing-warnings.md](./cli-commands-drop-tracing-warnings.md):
    a weak link, the same function. Its option C changes the global
    subscriber that `serve_trace::install` builds, and a test of that option
    that captures a warning with a scoped subscriber meets the hops here.
- **Recommendation:** D. One shared helper keeps the span and the subscriber
  together at every thread hop. It changes no product behaviour.
- **Action:** fix after merge, apply D, because the hops are outside the
  parallel comparison change, and the production timing output, which uses a
  global subscriber, is not affected.
