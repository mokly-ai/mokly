# Store writes can save an unchecked composition

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 1 of the remote render cache,
  finding 2: the wider fix that the branch split off. The branch applied the
  direct fix, option D. Round 2 of the same review, on the same day, added
  option E of its finding 112 to option C here.
- **Location:**
  - `crates/mokly-compare/src/render_writer.rs`, `DocumentWriter::offer`,
    which admits a key, and `crates/mokly-compare/src/render_batch.rs:48`,
    `Batch::run`, which takes the document of each key from the render cache
    when it writes.
  - `crates/mokly-graph/src/cache_export.rs:51`, `MemoryCache::export`, which
    lends the writer the document that the render cache holds under a key.
  - `crates/mokly-graph/src/validation.rs:13`, `validate_target`, which caches
    the fresh composition of a link target after only its anchor check.
  - `crates/mokly-graph/src/session_render.rs`,
    `Session::read_comparison_document` and `Session::finish_artifact`, which
    return the checked value of a `Session` read.
  - `crates/mokly-graph/src/session_checked_artifact.rs`, `CheckedArtifact`,
    the checked value that only the final link checks of a `Session` read
    build.
  - `crates/mokly-graph/src/types.rs`, `RenderGeneration`, whose `render` and
    `comparison_document` return a plain `Arc<Artifact>`. The `Session`
    implementation in `crates/mokly-graph/src/session.rs` unwraps the checked
    value for `comparison_document`. `render` reaches `Session::artifact` in
    `session_render.rs`, which unwraps the value of `finish_artifact`, and
    the background reads of `crates/mokly-graph/src/background_render.rs`
    unwrap it too.
  - `crates/mokly-graph/src/session_persistence.rs:12`, line 19, line 31, and
    line 99, the offers of a session: `Session::offer_captured_document`,
    `Session::offer_validated_document`, `Session::offer_comparison_document`,
    and `Session::offer_document`.
  - `crates/mokly-graph/src/document_store.rs:108`, `DocumentStore::offer`,
    the offer interface that Serve shares.
  - `docs/protocol/mokly-render-store.md`, section "Writes".
- **Reason:** Option C changes the offer interface that Serve shares and the
  `RenderGeneration` interface, and the branch already closed the fallback
  path with a direct fix.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Render cache:** the in-memory cache of rendered documents of one
    process.
  - **Render store:** the on-disk store of rendered documents, which Serve,
    `build`, and `publish` read and write.
  - **Offer:** a request to save one document in the render store. It names
    only the store key and the document key. The writer takes the document
    from the render cache when it writes.
  - **Closure walk:** the check that follows the local references of a
    document and verifies that each target exists and may be published. Its
    files are the public closure of the document.
  - **Unsupported input:** an input that Mokly does not observe, such as the
    clock, random values, environment variables, or file reads
    (`docs/protocol/mokly-watch.md`, "Invalidation Through The Render Graph").
- **Background:**
  - `docs/protocol/mokly-render-store.md`, "Writes", says that each command
    offers each document that it renders after the document passes its
    closure walk and its link checks. A pending write holds no copy of its
    document, so the writer saves the composition that the render cache holds
    under the key when it writes. A second offer of a pending key answers
    `Present`.
  - A render with unsupported inputs can give another composition each time
    it renders. The store page accepts that such a render keeps its stored
    result, but that result must have passed its checks.
  - `build` and `publish` keep the views that their first check renders in a
    bounded in-memory capture. A view that the capture drops renders again
    when the render cache and the render store also lack it. Before commit
    `049aee8d7` of 2026-12-02, that fallback ran only the link checks before
    it cached its new composition. It skipped the closure walk. The
    route-only record `validated_closures` then let it reach the store
    without a closure walk. A write that was queued earlier for the same key
    could also save it.
  - Commit `049aee8d7` applied a direct fix.
    `Session::read_comparison_document` walked a fresh fallback composition
    before it entered the render cache. It cached, recorded, and offered the
    composition only when the walk and the link checks passed. When the walk
    failed, it returned the composition for the current read only, before
    the link checks.
  - Round 2 of the same review, finding 112, found that this early return
    skipped the link check of the fallback composition. Its fix, option D,
    gives the final link checks of a `Session` read one owner,
    `CheckedArtifact::check`, which returns a crate-private checked value.
    `read_comparison_document` and `finish_artifact` return that value. In
    the fallback read, the walk, the render cache insert, the closure record,
    and the offer run in a helper, `Session::retain_comparison_document`,
    that takes it. So each composition that `read_comparison_document` or
    `finish_artifact` returns has passed its link checks. `Session::raw` and
    `Session::read_composition` still return a plain `Arc<Artifact>` with no
    check.
  - Since that fix, the fallback read returns after a failed walk only with a
    composition that passed its link checks. That return skips the cache
    insert, the closure record, and the offer.
  - That proof stops at the `RenderGeneration` boundary. The trait methods
    `render` and `comparison_document` return a plain `Arc<Artifact>`, so
    static output gets no proof of a check. The writer still takes the bytes
    that the render cache holds when it writes, with no proof that they
    passed.
  - Another path stays open. `validate_target` checks a link to an anchor in
    another view. When the link-result store does not hold the pair of that
    view and anchor, it reads the target through `Session::raw`
    (`crates/mokly-graph/src/validation.rs:29`). That read takes the render
    cache, then the render store, and renders the target only when both
    lack it.
  - The link-result store never drops a pair that it holds. It lacks a pair
    before the first check of that pair. It also never takes in a pair that
    does not fit in its 2 MiB bound (`LIMIT` and `MemoryLinkResults::record`
    in `crates/mokly-graph/src/link_results.rs:20` and lines 93-100).
  - `validate_target` checks only the anchors, and it caches the fresh
    composition when the anchor exists (`validation.rs:37`). A write that was
    queued for that key then saves a composition that skipped the closure
    walk. In Serve, this path is older than stage 1.
  - The writer checks nothing that ties the bytes that it takes to the bytes
    that passed the checks. So each later insert of a composition under a key
    with a pending write has the same gap.
- **Problem:** The writer saves the composition that the render cache holds
  when it writes, not the composition that passed the checks. The link-target
  path of `validate_target` caches an unwalked composition, so a queued write
  can save it.
- **Impact if no action:** A later command can restore a document whose
  resources fail its checks, and fail its validation although a fresh render
  would pass. The failure stays until the entry leaves the store.
- **Root question:** How does Mokly verify that the document that it saves has
  passed its own checks?
- **Options:** The letters are those of finding 2 of round 1 of the review of
  2026-12-02, as the **Added** line says. That finding's options A and D were
  direct fixes of the fallback path. Commit `049aee8d7` applied D, the walk
  that **Background** describes.
  - **B.** Keep the content identity of each checked composition, and reuse a
    check result only for a composition with that identity. Run the closure
    walk and the link checks again when the identity changes. Effort:
    Medium.
  - **C.** Require a validation result tied to the exact composition at every
    offer. Carry that identity through the writer, so that the writer checks
    the bytes that it takes from the render cache, and skips a write whose
    bytes differ. It covers the fallback path, the link-target path, and each
    later insert. It changes `DocumentStore::offer`, which Serve shares. C
    also includes option E of finding 112 of round 2, in the same change:
    - Carry the checked value of a `Session` read across `RenderGeneration`,
      so that `render` and `comparison_document` return it, and let the
      offers of C take its content identity.
    - One proof then covers what static output writes and what the store
      saves.
    - Cost: the five production implementations of `RenderGeneration`
      (`Session`, `BaseReader`, `CapturedGeneration`, `RecordingGeneration`,
      and `FrozenResources`), the 49 mentions of
      `RenderGenerationMock::render` and
      `RenderGenerationMock::comparison_document` at commit `fcd108768`, 22
      and 27, and the offer interface that Serve shares.
    - `CheckedArtifact` is crate-private, and only `CheckedArtifact::check`
      builds it. So C must also give the four implementations other than
      `Session`, and those mocks, a way to get a checked
      value, for example a value that each forwards from a `Session` read,
      and a constructor that only tests can call.
    - Effort: Large.
  - **E.** Remove the offer of a composition that renders again outside a
    capture, and narrow the write rule of the store page to match. It needs a
    protocol decision. A view whose first write dropped then renders again in
    later commands, as before stage 1, and the link-target path stays open.
    Effort: Small.
  - **F.** Mark a render cache entry that passed the closure walk and the link
    checks of its side, and lend the writer only marked entries. Each other
    insert for the same key, such as the one of `validate_target`, clears the
    mark. It changes the `RenderCache` interface that Serve shares. The mark
    must stay with the entry when the render cache moves an evicted entry to
    its compressed tier, also while the entry waits for that move
    (`crates/mokly-graph/cache.md`, "Render cache"). Effort: Medium.
- **Left out:**
  - A check of a restored document in a later command, with a new render when
    its walk fails. It fails the goal, because the store still saves
    unchecked compositions against the write rule.
  - A fixed clock and random seed in the sidecar for each document key. It
    fails the goal, because file reads stay unsupported and can still change a
    second composition. It also changes what such renders produce.
  - A route or input key as the proof of a check. An unsupported input can
    change the bytes under the same key.
  - Fewer fallback renders through a disk capture, option B of
    `plans/follow-ups/head-capture-overflow-renders-twice.md`. A view that
    renders again for another reason is still offered unchecked.
- **Wider fix:** C. It ties a successful check to the bytes that the writer
  saves, on every render path, and with option E of finding 112 the same
  proof covers what static output writes. F covers the same class at the
  render cache in place of the writer interface.
- **Previous examples:**
  - Commit `27ffad4b2` (#466, 2026-11-21) reuses head validation facts only
    after it proves the current inputs.
  - Commit `049aee8d7` of 2026-12-02 put an early return before the link check
    of a fallback composition whose walk failed, which finding 112 of round 2
    found. The checked value of its fix keeps a later early return from
    skipping that check again, inside `Session`.
- **Related:**
  - `plans/follow-ups/serve-skips-offers-of-rerendered-views.md`: the same
    code, and options that conflict. Its option A lets Serve offer a view
    that renders again, so C here also guards those offers. Option E here
    removes the offer of a composition that renders again outside a capture,
    so it conflicts with that option A.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: options that
    conflict. Its option D moves the fragment link check of a captured view
    from the offer to the read. It works with C here only when the validation
    result covers the closure walk, and not the fragment link check.
  - `plans/follow-ups/assembly-fallback-skips-closure-walk.md`: the same
    fallback path. Static output writes the fallback composition of a view
    that the capture dropped.
  - `plans/follow-ups/removed-detail-usage-restore.md`: the same code. Its
    option C adds a second usage read and a wrapper rule to
    `RenderGeneration`, the trait that option C here changes in all five
    implementations, so the two changes must agree.
  - `plans/follow-ups/scheduler-defaults-hide-missing-forwards.md` and
    `plans/follow-ups/stream-forwarders-untested.md`: the same code. Both
    change the `RenderGeneration` trait and each `impl RenderGeneration for`
    block, the five implementations that option C changes.
  - `plans/follow-ups/render-store-preparation-before-render.md`: the same
    code. It relies on `DocumentWriter::offer` taking the pending lock with
    `try_lock`, and option C changes that offer.
- **Recommendation:** C. It ties every offer and every output to the exact
  bytes that passed the checks, on every path, and keeps validation state out
  of the render cache.
- **Action:** fix after merge, apply C, because it changes the writer interface
  that Serve shares and the `RenderGeneration` interface, and the branch
  closed the fallback path with the direct fixes.
