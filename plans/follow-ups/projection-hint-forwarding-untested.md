# No test catches a dropped projection hint

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-26, from the branch `calummoore/ci-speed-product-hot-spots-found-by-slow-o47c`, review finding 7 and its check. Updated on 2026-12-04 from the branch `calummoore/element-inspection-windows-base-names-kku0`, Milestone 29 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-29-windows-base-names-under-the-path-rule), after a decision on the required methods of internal traits.
- **Location:** `crates/mokly-source-interface/src/tree.rs:105` (`SourceTree::hint_projections`), `crates/mokly-graph/src/source_snapshot.rs:117`, `crates/mokly-cli/src/cancelled_work.rs:87`, `crates/mokly-render/src/sources.rs:177`.
- **Reason:** The branch that found it had ended its fix rounds.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Projection hint:** `SourceTree::hint_projections`, which names paths that later projections ask for, so that `GitTree` can look them up in one batch. Its default body does nothing.
  - **Wrapper:** a `SourceTree` that forwards to an inner tree, such as `SideTree`, `SourceSnapshot`, `CancellableTree`, `LeasedTree`, `RecordingTree`, `InjectedTree`, and `CapturedTree`. `CapturedTree` does not forward the hint today.
- **Background:** Each wrapper must forward the hint, or the default drops it without a sign. The tests check the hint at the inventory with a mock tree (`crates/mokly-render/src/_tests_/postcss_module_hint_tests.rs`) and at `GitTree` directly (`crates/mokly-compare/src/_tests_/git_hint_tests.rs`). No test runs a hint through the wrappers.
- **Problem:** If a wrapper stops forwarding the hint, every test still passes, and the test `changed_postcss_module_keeps_the_historical_plugin_output` (`crates/mokly-render/tests/integration/base_stylesheet_postcss_tests.rs:9`) goes back from 92 to about 552 Git processes without an assertion failure.
- **Impact if no action:** A later change can lose the batching without any failed check.
- **Root question:** How can Mokly make sure that every wrapper in the base chain passes a projection hint on to the Git reader?
- **Options:**
  - **A.** Run one inventory case through `SideTree`, `SourceSnapshot`, and `GitTree` with a counting repository, and assert one lookup for two hinted dependency paths. Effort: Small (estimate).
  - **B.** Add a hint case to the forwarding tests of each wrapper, `CancellableTree` included, and assert the paths that reach the inner tree. Effort: Small (estimate).
  - **C.** Remove the default body of `hint_projections`, so that a wrapper that does not forward it fails to compile. Effort: Small (estimate).
    - Eight implementers have no body today and must get one: the wrapper `CapturedTree` (`crates/mokly-static/src/fingerprint.rs:71`), `WorkingTree` (`crates/mokly-catalogue/src/working_tree.rs:16`), and six test trees. The test trees are `FixtureTree` (`crates/mokly-catalogue/tests/support/memory.rs:68`) and the trees at `crates/mokly-graph/tests/side_warning_tests.rs:49`, `crates/mokly-render/src/_tests_/stylesheet_support.rs:120`, `crates/mokly-render/src/_tests_/stamp_match_tests.rs:61`, `crates/mokly-server/tests/head_validation/unavailable.rs:14`, and `crates/mokly-server/src/_tests_/reuse_oracle/head_tree.rs:49`.
    - A strict mock test whose code reaches `hint_projections` with no clause then panics when it runs, because `unimock` runs a default body only when the trait has one. 99 test files use `SourceTreeMock`, and only `crates/mokly-render/src/_tests_/postcss_module_hint_tests.rs` sets a `hint_projections` clause. The one caller that is not a forward is the PostCSS read inventory, at `crates/mokly-render/src/postcss_read_inventory.rs:151`. 24 of the 99 files also name PostCSS. No run counted the tests that reach the inventory.
    - On 2026-12-04 the orchestrator of the element inspection work decided that a required method of an internal trait needs no approval. Such a method is a compile-time contract of the code, not a new build error, when each implementer of the trait lives in this repository. The decision names `SourceTree` as such a trait, so C needs no approval. A new lint still needs the user.
- **Left out:** Extending the historical PostCSS integration test of the Problem with a Git command count, because A catches the same defect without Node or Git.
- **Wider fix:** C, because it stops the class at compile time for each new wrapper.
- **Previous examples:** None found before this item. `plans/follow-ups/api-worker-pause-wiring-untested.md`, of the same day, records the same class in Mokly Cloud: wiring that a change can remove while every test still passes.
- **Related:**
  - `plans/follow-ups/ordered-stream-jobs-skip-cancel-check.md`: the same file, `cancelled_work.rs`, and the same class, a wrapper duty that fails with no sign.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md`: the same
    class of untested forwarder, and the same kind of fix, a default body
    removed from an internal trait.
  - `plans/follow-ups/windows-base-names-bypass-the-walk.md`: the same
    class, a `SourceTree` method that each wrapper must forward to `GitTree`,
    in the same files. On 2026-12-04, the branch
    `calummoore/element-inspection-windows-base-names-kku0` added
    `SourceTree::non_native_paths`, which lists the base paths that the host
    cannot hold, as a required method with no default body, under the
    decision given in option C here. Each of the seven wrappers forwards it.
    B there can remove that method and its forwards. No option of either item
    depends on the other.
  - `plans/follow-ups/postcss-hint-skips-ordinary-modules.md`: the same code
    and the same review, of the branch
    `calummoore/ci-speed-product-hot-spots-found-by-slow-o47c`. Its options B
    and C change `SideTree::hint_sources` in
    `crates/mokly-render/src/sources_hint.rs`, the hint path that option A
    here runs. No option of either item depends on the other.
  - `plans/follow-ups/capture-totals-use-extra-handoff.md`: the same class, a
    trait default that hides a dropped forward, with a forward in the same
    file, `crates/mokly-cli/src/cancelled_work.rs`. No option of either item
    depends on the other.
  - `plans/follow-ups/cli-source-tree-mocks-repeat-each-call.md`: the same
    class only, a required `SourceTree` method that each strict mock must
    answer when its test reaches the call. Only the PostCSS read inventory
    calls `hint_projections` outside a forward
    (`crates/mokly-render/src/postcss_read_inventory.rs:151`). From reading
    the code, none of the nine tests of that item reaches it. So C here needs
    no clause in the five fixtures there, and a clause would fail those
    tests, because `unimock` fails a mocked method that gets no call. No
    option of either item depends on the other.
- **Recommendation:** C. It stops the class at compile time for each new wrapper, and the decision of 2026-12-04 lets a branch apply it without the user.
- **Action:** fix after merge, apply C, because the severity is Low, and the branch that found it had ended its fix rounds.
