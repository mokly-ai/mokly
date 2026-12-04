# Stream consumers each keep their own result store

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the wider fix that its review split off finding 6 (and option D of the check
  of finding 2).
- **Location:** `crates/mokly-graph/src/comparison_stream.rs:38`,
  `crates/mokly-static/src/assembly_views.rs:55-78`,
  `crates/mokly-compare/src/comparison_slots.rs:1`.
- **Reason:** The helper is a new shared API in `mokly-graph`, outside the
  files of the branch that found it, and no consumer has the defect today.

- **Terms:**
  - Ordered stream: `RenderGeneration::schedule_comparison_stream` in
    `crates/mokly-graph/src/types.rs`. Its default runs
    `comparison_stream::sequential` (`types.rs:214`), and `ThreadWorkers`
    runs `comparison_stream::parallel` (`crates/mokly-graph/src/workers.rs:208`).
    Workers run a `ComparisonTask` for a window of indices, and a
    `ComparisonConsumer` on the calling thread consumes each index in order.
  - Result store: the map or slots where a task keeps each finished result
    until the consumer takes it.
  - View pass: the per-view pass of `mokly build` and `mokly publish` with
    Changes. Each slot of its ordered stream reads the base and the head of
    one view, and the calling thread compares and writes that view.
  - Head-only build: a build with `--no-changes`, a build without a base, or
    a build whose Changes became unavailable before the view pass.
- **Background:**
  - The stream passes no result: each task stores its own.
  - Static assembly keeps a `Mutex<BTreeMap<usize, Rendered>>` with `store`
    and `take` methods (`Reads` in `assembly_views.rs`), and the comparison
    keeps its own slots in `comparison_slots.rs`, which also hold admission
    state.
  - Since 2026-12-03, only a head-only build runs the assembly stream, at
    `crates/mokly-static/src/assembly.rs:177`. A build with Changes writes
    each page in the view pass, which keeps its results in the comparison
    slots.
  - Two review findings of 2026-12-01 were about this hand-off: finding 6, a
    read that a refactor could run while holding the result lock, which would
    serialize every read; and the check of finding 2, a consumer that could
    pick a result by completion order. The branch fixed both inside assembly,
    with `store` and `take` methods that lock only after the read and a test
    that proves two reads overlap on two real workers.
- **Problem:** Every new stream consumer must write its own result store and
  get the lock scope and the index match right again.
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
    assembly onto it. Cost: a new public API, with one consumer today, the
    assembly stream of a head-only build. The comparison keeps its slots,
    because they hold admission state. Effort: Medium.
- **Left out:** A lint for lock guards across call arguments, because no Clippy
  lint flags it and a custom lint is a new gate.
- **Wider fix:** B, because a consumer then cannot hold the store's lock during
  a read or pick a result by completion order.
- **Previous examples:** Review finding 6 of 2026-12-01 on branch
  `calummoore/cpu-performance-issue-59gf`.
- **Related:**
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its
    stop skip after a failed `consume` can live in this helper.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: its option C removes the assembly stream reads that option B here moves onto the helper.
  - `plans/follow-ups/indexed-results-helper.md`: the same kind of typed
    helper, for the indexed tasks. Design both together.
  - `plans/follow-ups/page-write-window-head-of-line.md`: its recommended
    option writes the page views in completion order, which conflicts with a
    helper that hands the results over in index order.
  - `plans/follow-ups/head-only-builds-view-pass.md`: the same code. It moves head-only builds into the view pass, which removes the assembly reads of `assembly_views.rs` from those builds.
  - `plans/follow-ups/failed-read-serializes-recovery-reads.md`: the same write order. Its option D writes each recovered head page when its read ends, which conflicts with a helper that hands the results over in index order. Its option B keeps route order.
- **Recommendation:** B. The hand-off then lives and is tested once.
- **Action:** fix after merge, apply B, because it adds a shared API outside
  the branch that found it.
