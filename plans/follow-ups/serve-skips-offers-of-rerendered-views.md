# Serve never offers a view that renders again

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the second documentation check of stage 1 of the remote render cache,
  finding 2. Updated on the same day by round 1 of the review of that branch,
  findings 2 and 58.
- **Location:**
  - `crates/mokly-graph/src/session_render.rs:67`,
    `Session::read_comparison_document`, which checks the links of a
    composition that renders again, and line 83,
    `Session::retain_comparison_document`, which walks and offers it.
  - `crates/mokly-graph/src/session_persistence.rs:19` and line 31,
    `Session::offer_validated_document` and
    `Session::offer_comparison_document`.
  - `docs/protocol/mokly-render-store.md`, section "Writes".
- **Reason:** The gap is older than this branch, which kept Serve's behaviour
  unchanged on purpose, and the fix changes what Serve writes.

- **Source:** Implementation.
- **Category:** Performance.
- **Terms:**
  - **Render store:** the on-disk cache of complete rendered documents.
  - **Offer:** a request from the render graph to save one new document to the
    store.
  - **Side validation record:** the record `validated_closures` of a session.
    It says that a route passed the closure walk and the link checks of its
    side, which an offer of a composition that renders again needs.
  - **Capture:** the bounded in-memory store of the rendered views of one
    side of a comparison, the head or the base.
  - **Idle gate:** Serve's rule that its store writer starts new work only
    while no other Serve work runs (`crates/mokly-compare/src/render_admission.rs`).
- **Background:**
  - The page says that each command offers each document that it renders,
    after the document passes the closure walk and the link checks of its
    side.
  - Fix commit `e8981eaa9` of stage 1 of `plans/remote-render-cache.md` made
    `comparison_document` offer a view that renders again, when the side
    validation record holds its route.
  - Round 1 of the review of 2026-12-02 found that this record names only the
    route. A new composition with an unsupported input, such as the clock,
    could then reach the store without its own closure walk. Commit
    `049aee8d7` added that walk. `Session::read_comparison_document` now
    walks a fresh composition before it enters the render cache. It caches,
    records, and offers the composition only when the walk and the link
    checks pass.
  - The walk and the side validation record run only when the store writes
    during captures (`Session::writes_during_capture`). Only the one-shot
    writer of `build` and `publish` does
    (`DocumentWriter::writes_during_capture` in
    `crates/mokly-compare/src/render_writer.rs:57`, chosen in
    `render_store_runtime::store` of `crates/mokly-cli`).
  - Serve renders a dropped base view again through `comparison_document`
    (`crates/mokly-graph/src/session.rs:192`), which Serve's comparison
    calls (`crates/mokly-server/src/comparison_graph.rs:210-211`). A
    classification is one Changes computation of Serve, and a generation is
    the render state of one side in it.
- **Problem:** In Serve, `comparison_document` neither walks nor offers a
  composition that renders again outside a capture, because Serve's writer is
  not a one-shot writer. So the page's rule does not hold there.
- **Impact if no action:** In Serve, a base view that the capture dropped can
  render again in each later classification, until it is offered another way.
- **Root question:** How does Serve offer each document that it renders?
- **Options:**
  - **A.** In Serve too, walk a fresh composition that renders again before it
    enters the render cache, as `Session::read_comparison_document` does in
    `build` and `publish`. Record the side validation for every store. Serve
    then offers the composition only when that walk and the link checks pass,
    and its writer keeps its idle gate. Cost: one closure walk for each
    composition that Serve renders again outside a capture. Effort: Small.
  - **B.** Narrow the page: Serve does not offer a document that renders again
    outside a capture. Effort: Small.
- **Left out:** An offer before the closure walk and the link checks of the new
  composition, because the page forbids it. The review of 2026-12-02 found
  that a record of the route alone lets an unchecked composition reach the
  store.
- **Wider fix:** A. One offer point then serves every command.
- **Previous examples:** Fix commit `e8981eaa9` of stage 1 fixed the same gap
  for `build` and `publish`, with the test
  `comparison_rerender_offers_again_after_closure_and_link_checks` in
  `crates/mokly-graph/src/_tests_/comparison_offer_tests.rs`.
- **Related:**
  - `plans/follow-ups/input-changes-from-view-comparison.md`: the same cause.
    Serve reads each dropped base view again through the same code.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md` and
    `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same class,
    a second render of a view that a capture drops, in `build` and `publish`.
  - `plans/follow-ups/render-store-offers-unchecked-compositions.md`: the same
    code, and options that conflict. Its option C ties each offer to the exact
    composition that passed the checks, so it also guards the offers that A
    adds. Its option E removes the offer of a composition that renders again
    outside a capture, and narrows the write rule of the store page to match.
    So E conflicts with A, which adds such an offer to Serve. Under E, option
    B here matches the page.
  - `plans/follow-ups/render-store-idle-work-owners.md`: it finishes Serve's
    idle gate, which option A relies on.
  - `plans/follow-ups/assembly-fallback-skips-closure-walk.md`: the same
    function, `Session::read_comparison_document`. Option A here brings its
    walk of a fresh composition to Serve. The walk receives a composition
    that passed its link checks. That item covers a fresh composition whose
    links pass and whose walk fails, which the read returns with no error. A
    change of that path there also changes what A gives Serve.
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same code. Its
    options B, C, and D compare the checks of `render` with the checks of
    `Session::comparison_document` in Serve, which option A here changes.
  - `plans/follow-ups/duplicate-head-closure-walk.md`: a shared cost in
    `session_render.rs`. Option A here adds a closure walk to the comparison
    read of a view that Serve renders again. When Serve also reads the closure
    of that view, the closure read walks it twice more. Option C of that item,
    one kept walk for each document key, could also serve the comparison read.
  - `plans/follow-ups/serve-store-index-limit.md`: the same status line. One
    sentence of the status line of `docs/protocol/mokly-render-store.md` names
    both items, so the fix of each narrows that sentence and keeps the part of
    the other item.
  - `plans/follow-ups/sidecar-loaded-state-selection.md`: a shared cost. In
    Serve, a base view that the capture dropped can render again in each
    later classification, because `comparison_document` does not offer it.
    That item says that such a render needs a base process and can replace a
    head process that the next edit needs. Option A here removes most of
    these renders.
- **Recommendation:** A. It meets the page as written, with a small change.
- **Action:** fix after merge, apply A, because the gap is older than the
  branch and the branch keeps Serve unchanged.
- **Done when:** Serve offers a composition that renders again outside a
  capture after its closure walk and link checks pass. The status lines of
  `docs/protocol/mokly-render-store.md` and `docs/architecture/rust-core.md`,
  which link this item, no longer name Serve's skipped offers.
