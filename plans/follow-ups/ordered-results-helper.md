# Stream consumers each keep their own result store

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the wider fix that its review split off finding 6 (and option D of the check
  of finding 2). Updated 2026-12-06 from branch
  `calummoore/build-parallel-entry-details-qhxs`, which added another stream
  consumer with its own result store.
- **Location:** `crates/mokly-graph/src/comparison_stream.rs:38`,
  `crates/mokly-compare/src/build_head_pass.rs:85-117`,
  `crates/mokly-static/src/detail_files.rs:56-143`,
  `crates/mokly-compare/src/comparison_slots.rs:1`.
- **Reason:** The helper is a new shared API in `mokly-graph`, outside the
  files of the branch that found it, and no consumer has the defect today:
  each consumer takes the result of index `i` only after job `i` ends
  (`crates/mokly-graph/src/comparison_stream.rs:65` and `:79-86`), the
  store of the head-only pass locks only after a read returns
  (`crates/mokly-compare/src/build_head_pass.rs:109-116`), and each entry detail
  job locks only its own slot (`crates/mokly-static/src/detail_files.rs:68`).

- **Terms:**
  - Ordered stream: `RenderGeneration::schedule_comparison_stream` in
    `crates/mokly-graph/src/types.rs`. Its default runs
    `comparison_stream::sequential` (`types.rs:216`), and `ThreadWorkers`
    runs `comparison_stream::parallel` (`crates/mokly-graph/src/workers.rs:204`).
    Workers run a `ComparisonTask` for a window of indices, and a
    `ComparisonConsumer` on the calling thread consumes each index in order.
  - Result store: the map or slots where a task keeps each finished result
    until the consumer takes it.
  - View pass: the per-view pass of `mokly build` and `mokly publish` with
    Changes. Each slot of its ordered stream reads the head and then the base
    of one view, and the calling thread compares and writes that view.
    A head-only build runs the view pass with no base side, the head-only
    pass below.
  - Head-only build: a build with `--no-changes`, a build without a base, or
    a build whose Changes became unavailable before the view pass.
  - Head-only pass: the view pass with no base side that a head-only build
    runs, `Comparison::head_pass` in
    `crates/mokly-compare/src/build_head_pass.rs`. Its ordered stream reads
    and validates each view on the workers, and the calling thread writes the
    views in route order.
  - Entry detail stream: the ordered stream in
    `crates/mokly-static/src/detail_files.rs` that stamps and encodes the
    entry detail files, one JSON file for each catalogue entry under
    `mokly-viewer/entries/`, at the end of every `mokly build` and
    `mokly publish`.
- **Background:**
  - The stream passes no result: each task stores its own.
  - The head-only pass keeps a `Mutex<BTreeMap<usize, Arc<Artifact>>>`
    (`Reads::artifacts` in `build_head_pass.rs`). Each job inserts its
    document after its read returns, and the consumer, `Writes::consume`,
    removes it at its turn. The comparison keeps its own slots in
    `comparison_slots.rs`, which also hold admission state.
  - The head-only pass took the place of the static assembly stream,
    `assembly_views::write`, which kept a `Mutex<BTreeMap<usize, Rendered>>`
    with `store` and `take` methods. No build runs that stream. A build with
    Changes writes each page in the view pass, which keeps its results in the
    comparison slots.
  - Since 2026-12-06, every build also runs the entry detail stream. Its
    task keeps one `Mutex<State>` slot for each detail (`Slot` and `State` in
    `crates/mokly-static/src/detail_files.rs:82-103`). Each job holds only
    its own slot's lock while it stamps and encodes its detail, and the
    consumer, `Writes`, takes the bytes out of each slot in path order after
    that job ends.
  - Two review findings of 2026-12-01 were about this hand-off: finding 6, a
    read that a refactor could run while holding the result lock, which would
    serialize every read; and the check of finding 2, a consumer that could
    pick a result by completion order. The branch fixed both inside assembly,
    with `store` and `take` methods that lock only after the read and a test
    that proves two reads overlap on two real workers.
- **Problem:** Every new stream consumer must write its own result store and
  get the lock scope and the index match right again. Each of the three
  stream consumers keeps its own store: `Reads` of the head-only pass in
  `crates/mokly-compare/src/build_head_pass.rs:85-117`, the comparison slots in
  `crates/mokly-compare/src/comparison_slots.rs`, and `Slot` and `State` in
  `crates/mokly-static/src/detail_files.rs:82-103`. Each new consumer adds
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
    `crates/mokly-graph/src/_tests_/stream_workers_tests.rs`. Move the
    head-only pass and the entry detail stream onto it, and move or replace
    `head_pass_starts_the_second_read_before_the_first_read_ends`
    (`crates/mokly-compare/tests/head_pass_tests.rs:67`), which proves the
    overlap of the reads of the head-only pass today. The entry detail
    task stamps each id into the caller's map through the `&mut` detail in
    its slot (`crates/mokly-static/src/detail_files.rs:69` and `:76`), and
    `identity::finalize` reads those ids after the stream
    (`crates/mokly-static/src/identity.rs:37-38`). A closure that returns one
    result for each index has no such `&mut`, so return the id with the
    bytes and stamp it on the calling thread. Cost: a new public API, with
    two consumers today: the head-only pass and the entry detail stream of
    every build. The comparison keeps its slots, because they hold
    admission state. Effort: Medium.
- **Left out:** A lint for lock guards across call arguments, because no Clippy
  lint flags it and a custom lint is a new gate.
- **Wider fix:** B, because a consumer then cannot hold the store's lock during
  a read or pick a result by completion order.
- **Previous examples:** Review finding 6 of 2026-12-01 on branch
  `calummoore/cpu-performance-issue-59gf`. The entry detail stream of
  2026-12-06 (branch `calummoore/build-parallel-entry-details-qhxs`) wrote
  another result store, with its own lock scope and index match.
- **Related:**
  - `plans/follow-ups/cancelled-capture-advances-render-count.md`: the same code. Its option A edits `Reads::run` of the head-only pass, at `crates/mokly-compare/src/build_head_pass.rs:104-118`, which option B here moves onto the helper. The change that lands second keeps the report rule of that item. Neither item waits for the other.
  - `plans/follow-ups/consumer-thread-css-analysis.md`: the same ordered stream and slot store. The option A of that item fills the slots with CSS results, so the shared helper must hold them.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: this helper
    can host its stop skip after a failed `consume` for the consumers that
    use the helper. The view pass calls `comparison_stream::parallel`
    directly (`crates/mokly-graph/src/view_pass.rs:63`), so the option C of
    that item keeps the skip in that function.
  - `plans/follow-ups/indexed-results-helper.md`: the same kind of typed
    helper, for the indexed tasks. Design both together.
  - `plans/follow-ups/page-write-window-head-of-line.md`: its recommended
    option writes the views of the head-only pass in completion order, which
    conflicts with a helper that hands the results over in index order.
  - `plans/follow-ups/stream-forwarders-untested.md`: a weak link. Option B
    here adds a layer on `schedule_comparison_stream`, whose forwards that
    item tests for both stream consumers of every build.
  - `plans/follow-ups/failed-read-serializes-recovery-reads.md`: the same write order. Its option D writes each recovered head page when its read ends, which conflicts with a helper that hands the results over in index order. Its option B keeps route order.
- **Recommendation:** B. The hand-off then lives and is tested once.
- **Action:** fix after merge, apply B, because it adds a shared API outside
  the branch that found it.
