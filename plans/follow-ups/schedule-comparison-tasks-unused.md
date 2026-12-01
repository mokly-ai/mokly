# schedule_comparison_tasks has no production caller

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  outside the scope of its review, from the check of finding 10.
- **Location:** `crates/mokly-graph/src/types.rs:208`.
- **Reason:** The method is in `mokly-graph`, which the branch that found it
  does not change.

- **Terms:**
  - `RenderGeneration`: the graph trait that renders a generation's documents,
    in `crates/mokly-graph/src/types.rs`.
- **Background:** `RenderGeneration::schedule_comparison_tasks` runs every
  indexed task once. A search of `crates` finds its default at `types.rs:208`,
  four forwarding overrides (`crates/mokly-graph/src/session.rs:188`,
  `crates/mokly-server/src/comparison_graph.rs:184`,
  `crates/mokly-compare/src/capture_generation.rs:134`,
  `crates/mokly-compare/src/base_reader.rs:213`), one test forwarder
  (`crates/mokly-compare/tests/byte_equal_support/complete_generation.rs:117`),
  and one test that calls it
  (`crates/mokly-server/src/_tests_/comparison_scheduling_tests.rs:75`). No
  product code calls it.
- **Problem:** The method looks like dead code: every override only forwards,
  and only a test calls it.
- **Impact if no action:** Each new generation wrapper must forward a method
  that nothing uses.
- **Root question:** Does any product path need `schedule_comparison_tasks`?
- **Options:**
  - **A.** Confirm the dead-code conditions of the `git-commit` skill (no
    registry, dynamic use, or outside consumer), then delete the method and its
    overrides. In `comparison_scheduling_tests.rs`, remove only the
    `schedule_comparison_tasks` part, because the test also checks the stream
    and capture-window forwards of `FrozenResources`. Edit the docs that name
    the method: `crates/mokly-graph/workers.md:11-13`, `:25`, and `:36`,
    `crates/mokly-graph/README.md:160`, and `crates/mokly-server/delivery.md:110`.
    Effort: Small.
  - **B.** Keep it and document the product path that will use it. Cost:
    every new wrapper still forwards it. Effort: Small.
- **Left out:** None. The method is used or it is not.
- **Wider fix:** None. The dead-code rules of the `git-commit` skill hold the
  class.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/stream-forwarders-untested.md`: the same wrapper implementations and the neighbouring trait defaults at `types.rs:208` and `:215`.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C rewrites `workers.md:25`, which option A also changes.
  - [blob-publication-files-query-unused.md](./blob-publication-files-query-unused.md):
    the same class: a product method that only tests call.
- **Recommendation:** A. A search found no product caller.
- **Action:** fix after merge, apply A, because the method is outside the files
  of the branch that found it, and the dead-code conditions need a full check
  first.
