# No test proves output ignores render completion order

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the blocked wider fix of review findings 2 and 3, raised as finding 5.
- **Location:** `crates/mokly-static/src/_tests_/assembly_view_usage_tests.rs:1`,
  `crates/mokly-static/src/_tests_/assembly_views_support.rs:1`,
  `crates/mokly-static/src/assembly_views.rs:23`.
- **Reason:** The option is a test for a class of defects, which the "Blocked
  options" list of the outcome rules reserves for the user.

- **Terms:**
  - Assembly: the step of `mokly build` and `mokly publish` that writes every
    output file to the private stage, in `crates/mokly-static/src/assembly.rs`.
  - Ordered comparison stream: the scheduler that renders a window of views on
    workers while assembly consumes each view in route order.
  - Completion order: the order in which the workers finish their renders. It
    varies from run to run.
- **Background:** Since 2026-11-30, assembly reads its views through the
  ordered stream. `docs/protocol/mokly-comparison-serving.md` says: "The
  output writes the views in route order, so its bytes and its first error do
  not depend on the window." Unit tests check single properties under forced
  orders: the write order and bytes under a reversed order, the earliest failed
  route under all 24 completion orders of four views, each detail view's own
  usage under a reversed order through `CatalogueAssembler::assemble`, and two
  overlapping reads on two real workers.
- **Problem:** Each test names one output field. A later change can make
  another output, such as a new detail field or a warning list, follow the
  completion order, and no test catches it. Two review findings of 2026-12-01
  (a one-failure error test and a usage test that never reached the usage) had
  this class of gap.
- **Impact if no action:** A build could write output that differs between two
  runs of the same input, and only a manual comparison of two builds would
  show it.
- **Root question:** How do we prove that every assembly output stays the same
  whatever order the renders finish in?
- **Options:**
  - **A.** Keep the single-property tests. Cost: a new output field has no
    guard. Effort: Small.
  - **B.** Add one test at `CatalogueAssembler::assemble` that runs the
    fixture of `assembly_view_usage_tests.rs` under the reversed schedule, the
    two-view window (`windowed` in `assembly_views_support.rs`), and a
    sequential schedule that the test writes (the `mokly-graph` one is
    `pub(crate)`). The fixture gives each view its own usage, and a second
    case adds two failing routes. Assert that every run writes the same files
    with the same bytes and returns the same error. Keep one exact usage
    check, so that an empty fixture cannot pass. Cost: about 100 test lines,
    and each new output field must reach the fixture to be guarded. Effort:
    Medium.
- **Left out:** A property test over random orders, because `mokly-static` has
  no property-test library and four views give few distinct orders. A
  full-catalogue byte comparison in the gate, because the `testing` skill
  treats an old-to-new equivalence as a one-time proof.
- **Wider fix:** B, because it catches every output that follows completion
  order, also outputs that later changes add.
- **Previous examples:** Review findings 2 and 3 of 2026-12-01 on branch
  `calummoore/cpu-performance-issue-59gf`, fixed in commit `c742f15ea`.
- **Related:**
  - `plans/follow-ups/comparison-error-order-one-schedule.md`: the same cause
    in the comparison tests, one forced completion order.
  - `plans/follow-ups/detail-view-match-copies.md`: the exact usage check of B
    guards the view match that that item moves.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: its options B
    and C change how assembly reads views, which B must then cover.
  - `plans/follow-ups/ordered-results-helper.md`: the same cause, a consumer that could take results in completion order; that helper replaces the `Reads` store.
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: its option C changes the stop that the `windowed` schedule models.
- **Recommendation:** B. One test then holds the whole rule of the protocol
  doc, for every present and future output.
- **Action:** ask the user, because B is a test for a class of defects, which
  the outcome rules block until the user approves it.
