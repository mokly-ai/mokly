# Stream consumers each keep their own result store

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the wider fix that its review split off finding 6 (and option D of the check
  of finding 2). Updated 2026-12-06 from branch
  `calummoore/build-parallel-entry-details-qhxs`, which added another stream
  consumer with its own result store.
- **Location:** `crates/mokly-graph/src/comparison_stream.rs:38`,
  `crates/mokly-static/src/assembly_views.rs:55-78`,
  `crates/mokly-static/src/detail_files.rs:57-197`,
  `crates/mokly-compare/src/comparison_slots.rs:1`.
- **Reason:** The helper is a new shared API in `mokly-graph`, outside the
  files of the branch that found it, and no consumer has the defect today:
  each consumer takes the result of index `i` only after job `i` ends
  (`crates/mokly-graph/src/comparison_stream.rs:65` and `:79-86`), the
  assembly store locks only after a read returns
  (`crates/mokly-static/src/assembly_views.rs:64-67`), and each entry detail
  job locks only its own slot (`slot.lock()` in `Encodings::run` at
  `crates/mokly-static/src/detail_files.rs:101`, with `Slot::lock` at `:126`).

- **Terms:**
  - Ordered stream: `RenderGeneration::schedule_comparison_stream` in
    `crates/mokly-graph/src/types.rs`. Its default runs
    `comparison_stream::sequential` (`types.rs:216`), and `ThreadWorkers`
    runs `comparison_stream::parallel` (`crates/mokly-graph/src/workers.rs:209`).
    Workers run a `ComparisonTask` (`crates/mokly-graph/src/workers.rs:26`)
    for a window of indices, and a `ComparisonConsumer`
    (`crates/mokly-graph/src/comparison_stream.rs:12`) on the calling thread
    consumes each index in order. On 2026-12-09 three consumers run an ordered
    stream: `Writes` of the assembly stream
    (`crates/mokly-static/src/assembly_views.rs:102`), `Writes` of the entry
    detail stream (`crates/mokly-static/src/detail_files.rs:147`), and
    `ViewStream` of the comparison
    (`crates/mokly-compare/src/comparison_pipeline.rs:139`), whose task is
    `Slots` (`crates/mokly-compare/src/comparison_slots.rs:95`).
  - Result store: the map or slots where a task keeps each finished result
    until the consumer takes it.
  - View pass: the per-view pass of `mokly build` and `mokly publish` with
    Changes. Each slot of its ordered stream reads the head and then the base
    of one view, and the calling thread compares and writes that view.
  - Head-only build: a build with `--no-changes`, a build without a base, or
    a build whose Changes became unavailable before the view pass.
  - Entry detail stream: the ordered stream in
    `crates/mokly-static/src/detail_files.rs` that encodes the entry detail
    files, one JSON file for each detail family under
    `mokly-viewer/entries/`, at the end of every `mokly build` and
    `mokly publish`.
- **Background:**
  - The stream passes no result: each task stores its own.
  - Static assembly keeps a `Mutex<BTreeMap<usize, Rendered>>` with `store`
    and `take` methods (`Reads` in `assembly_views.rs`), and the comparison
    keeps its own slots in `comparison_slots.rs`, which also hold admission
    state.
  - Since `ddb4bd310` (#734) of 2026-12-06, only a head-only build runs the
    assembly stream, through `assembly_views::write` at
    `crates/mokly-static/src/assembly.rs:175`. A build with Changes writes
    each page in the view pass, which keeps its results in the comparison
    slots. Before #734, every build called `assembly_views::write`.
  - Since 2026-12-06, every build also runs the entry detail stream. Its
    task keeps one `Mutex<State>` slot for each detail family, which starts
    as `State::Waiting(Family)` (`Slot` at
    `crates/mokly-static/src/detail_files.rs:120-129`, `State` at
    `:131-141`). Each job holds only its own slot's lock while it encodes its
    family with `detail_encoding::family` (`:111`). The consumer, `Writes`,
    takes the bytes out of each slot in path order after that job ends, in
    `Writes::file` (`:172-196`). It writes the file and records the detail id
    of the family on the calling thread (`self.ids.insert`, `:194`).
    `detail_files::write` returns those ids (`:81`), and
    `identity::finalize` passes them to `projection::set_detail_ids`
    (`crates/mokly-static/src/identity.rs:36-37`).
  - Two review findings of 2026-12-01 were about this hand-off: a read that
    a refactor could run while holding the result lock, which would
    serialize every read, and a consumer that could pick a result by
    completion order. The branch fixed both inside assembly,
    with `store` and `take` methods that lock only after the read and a test
    that proves two reads overlap on two real workers.
- **Problem:** Every new stream consumer must write its own result store and
  get the lock scope and the index match right again. Each of the three
  stream consumers keeps its own store: `Reads` in
  `crates/mokly-static/src/assembly_views.rs:55-78`, the comparison slots in
  `crates/mokly-compare/src/comparison_slots.rs`, and `Slot` and `State` in
  `crates/mokly-static/src/detail_files.rs:120-141`. Each new consumer adds
  one more store for option B to move, as the entry detail stream did on
  2026-12-06.
- **Impact if no action:** A new consumer can serialize its reads or mix up
  results, and only a test of that consumer catches it.
- **Root question:** How does every stream consumer receive each result in
  index order without writing its own store?
- **Options:**
  - **A.** Keep a store in each consumer. Cost: each new consumer repeats it.
    Effort: Small.
  - **B.** Add a typed helper to `mokly-graph` on top of
    `schedule_comparison_stream`. Workers run a closure that returns one
    result for each index, the helper stores each result after the closure
    returns, and it gives the results to the calling thread in index order.
    Test overlap and order once, beside
    `crates/mokly-graph/src/_tests_/stream_workers_tests.rs`. Move static
    assembly and the entry detail stream onto it, and move or replace
    `two_workers_read_two_views_at_the_same_time`
    (`crates/mokly-static/src/_tests_/assembly_view_usage_tests.rs:248`),
    which proves the overlap of the assembly store today. The entry detail
    closure returns the encoded family with its id, and `Writes` keeps
    recording each id on the calling thread, as it does today. Cost: a new public API, with
    two consumers today: the assembly stream of a head-only build and the
    entry detail stream of every build. The work of
    `plans/follow-ups/head-only-builds-view-pass.md`, which Cal, the
    maintainer of Mokly, chose on 2026-12-05, removes the assembly stream,
    and then the entry detail stream
    is its only consumer. The comparison keeps its slots, because they hold
    admission state. Effort: Medium.
- **Left out:** A lint for lock guards across call arguments, because no Clippy
  lint flags it and a custom lint is a new gate.
- **Wider fix:** B, because a consumer then cannot hold the store's lock during
  a read or pick a result by completion order.
- **Previous examples:** `d2155653a` (#639) of 2026-12-01 fixed the lock
  scope of the assembly store, with `Reads::store` and `Reads::take` in
  `crates/mokly-static/src/assembly_views.rs`. The entry detail stream of
  `1de574856` (#744) of 2026-12-06 wrote another result store, with its own
  lock scope and index match.
- **Related:**
  - `plans/follow-ups/consumer-thread-css-analysis.md`: the same ordered stream and slot store. The option A of that item fills the comparison slots with CSS results. B here keeps the comparison slots, so those results stay in the comparison slots, and the helper does not hold them. Neither item waits for the other.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: this helper
    can host its stop skip after a failed `consume` for the consumers that
    use the helper. The view pass calls `comparison_stream::parallel`
    directly (`crates/mokly-graph/src/view_pass.rs:63`), so the option C of
    that item keeps the skip in that function.
  - `plans/follow-ups/indexed-results-helper.md`: the same kind of typed
    helper, for the indexed tasks. Design both together.
  - `plans/follow-ups/page-write-window-head-of-line.md`: its recommended
    option writes the page views in completion order, which conflicts with a
    helper that hands the results over in index order.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: a weak
    link. Option B here adds a layer on `schedule_comparison_stream`, whose
    forwards option A of that item tests for both stream consumers of every
    build.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same code. It moves head-only builds into the view pass, which removes the assembly reads of `assembly_views.rs` from those builds. Option B here moves those reads onto the helper. Cal chose that work on 2026-12-05.
  - `plans/follow-ups/failed-read-serializes-recovery-reads.md`: the same write order. Its option D writes each recovered head page when its read ends, which conflicts with a helper that hands the results over in index order. Its option B keeps route order.
  - [input-failures-discard-warnings.md](./input-failures-discard-warnings.md):
    the same code. Its **Location** names the `detail-size` warning producer
    in `Writes::file` of `crates/mokly-static/src/detail_files.rs`, and B here
    moves that consumer onto the helper. The change that lands second keeps
    the warning of the first. Neither item waits for the other.
  - [scheduler-defaults-hide-missing-forwards.md](./scheduler-defaults-hide-missing-forwards.md):
    the same code. Its **Location** `crates/mokly-graph/src/types.rs:186-217`
    holds the serial scheduler defaults, with `schedule_comparison_stream`,
    which B here builds on. Neither item waits for the other.
  - [failed-stage-spans-report-ok.md](./failed-stage-spans-report-ok.md): a
    weak link, the same code. It changes the `detail.build` span, which is
    at `crates/mokly-static/src/detail_files.rs:110`, inside the entry detail
    job that B here moves. Neither item waits for the other.
  - [terminal-interrupt-names-no-restores.md](./terminal-interrupt-names-no-restores.md):
    a weak link, the same code. Its interrupt rule covers the cancel check of
    `Reads::run` at `crates/mokly-static/src/assembly_views.rs:80-90`, which
    B here moves. Neither item waits for the other.
  - [pass-holds-head-usage-until-closing.md](./pass-holds-head-usage-until-closing.md)
    and [detail-view-match-copies.md](./detail-view-match-copies.md): weak
    links, the same file. They change other functions of
    `crates/mokly-static/src/assembly_views.rs`, whose `Reads` store B here
    moves. Neither side waits for the other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md): the same code. Its option A stores the warning flag of each family beside the encode result in `State::Encoded` of `crates/mokly-static/src/detail_files.rs`, so that `Writes::file` also warns for a family above the ceiling. Under A, B here moves that result store to a shared helper, which must then keep the flag on both outcomes. Its recommended option C instead returns the ceiling error before the warning in the shared encoder, so a build family above the ceiling has no warning, and the helper keeps no flag for it. The change that lands second keeps the warning rule of the first. Neither item waits for the other.
  - [size-warning-subject-and-message.md](./size-warning-subject-and-message.md): the same code. Its options change the `detail-size` warning of `Writes::file` at `crates/mokly-static/src/detail_files.rs:186-192` and the flag callback of `Encodings::run` at `:111-113`, and B here moves that consumer and that task onto the helper. The change that lands second keeps the warning of the first. Neither item waits for the other.
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md):
    a weak link, the same code. Its line 31 measures the renders of
    `crates/mokly-static/src/assembly_views.rs`, whose `Reads` store B here
    moves. Neither item waits for the other.
  - [indexed-overlap-test-hangs-serially.md](./indexed-overlap-test-hangs-serially.md)
    and [threaded-test-waits-without-exit.md](./threaded-test-waits-without-exit.md):
    weak links, the same kind of test. B here adds an overlap test of
    worker threads, which can hang as those items describe. Neither item
    waits for the other.
- **Recommendation:** B. The hand-off then lives and is tested once.
- **Action:** fix after merge, apply B, because it adds a shared API outside
  the branch that found it.
