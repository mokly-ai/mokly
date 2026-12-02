# Serve never offers a view that renders again

- **Severity:** Low. **Likelihood:** Common. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the second documentation check of stage 1 of the remote render cache,
  finding 2.
- **Location:** `crates/mokly-graph/src/session_persistence.rs:19-41`, the
  functions `offer_validated_document` and `offer_comparison_document`;
  `docs/protocol/mokly-render-store.md`, section "Writes".
- **Reason:** The gap is older than this branch, which kept Serve's behaviour
  unchanged on purpose, and the fix changes what Serve writes.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Render store:** the on-disk cache of complete rendered documents.
  - **Offer:** a request from the render graph to save one new document to the
    store.
  - **Validated closure:** the record that a view passed its closure walk and
    link checks in the current generation, which an offer needs.
  - **Capture:** the bounded in-memory store of the rendered views of one
    side of a comparison, the head or the base.
  - **Idle gate:** Serve's rule that its store writer starts new work only
    while no other Serve work runs (`crates/mokly-compare/src/render_admission.rs`).
- **Background:**
  - The page says that each command offers each document that it renders,
    after the document passes the closure walk and the link checks of its
    side.
  - Stage 1 of `plans/remote-render-cache.md` made `comparison_document` offer
    a view that renders again, when its generation recorded the view's
    validated closure.
  - Only a store that writes during captures records validated closures, and
    only `build` and `publish` have such a store
    (`crates/mokly-cli/src/render_store_runtime.rs:89-92`,
    `crates/mokly-compare/src/render_writer.rs:60-62`).
  - Serve renders a dropped base view again through `comparison_document`
    (`crates/mokly-graph/src/session.rs:192-204`), which Serve's comparison
    calls (`crates/mokly-server/src/comparison_graph.rs:210-211`). A
    classification is one Changes computation of Serve, and a generation is
    the render state of one side in it.
- **Problem:** In Serve, `comparison_document` never offers a document that it
  renders again, because the guard at
  `crates/mokly-graph/src/session_persistence.rs:20` finds no validated
  closure: Serve's writer is not a one-shot writer
  (`crates/mokly-compare/src/render_writer_control.rs:110`). So the page's
  rule does not hold there.
- **Impact if no action:** In Serve, a base view that the capture dropped can
  render again in each later classification, until it is offered another way.
- **Root question:** How does Serve offer each document that it renders?
- **Options:**
  - **A.** Record the validated closure for every store, so that Serve also
    offers these documents. Serve's writer keeps its idle gate. Effort: Small.
  - **B.** Narrow the page: Serve does not offer a document that renders again
    outside a capture. Effort: Small.
- **Left out:** An offer before the link checks, because the page forbids it.
- **Wider fix:** A. One offer point then serves every command.
- **Previous examples:** Fix round 1 of stage 1 of `plans/remote-render-cache.md`
  fixed the same gap for `build` and `publish`, with the test
  `crates/mokly-graph/src/_tests_/comparison_offer_tests.rs`.
- **Related:**
  - `plans/follow-ups/input-changes-from-view-comparison.md`: the same cause.
    Serve reads each dropped base view again through the same code.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: the same
    class, a second render of a view that a capture drops.
  - `plans/follow-ups/render-store-idle-work-owners.md`: it finishes Serve's
    idle gate, which option A relies on.
- **Recommendation:** A. It meets the page as written, with a small change.
- **Action:** fix after merge, apply A, because the gap is older than the
  branch and the branch keeps Serve unchanged.
