# Store page lets builds render before preparation

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 2 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 1 of the remote render cache,
  finding 155: its option B, which waits for the user, and a new problem that
  its check found. The branch applied option C.
- **Location:**
  - `docs/protocol/mokly-render-store.md`, section "Reads", the paragraph on
    the store preparation, and section "Restarts And Deletion", its first
    paragraph.
  - `crates/mokly-compare/src/render_writer_control.rs`:
    `DocumentWriter::start`, which runs the one-shot preparation of `build`
    and `publish` before it returns, and `DocumentWriter::prepared`, which
    prepares the store of Serve on the writer thread. `one_shot_store` in
    `crates/mokly-compare/src/render_store.rs` and `DocumentWriter::one_shot`
    call `DocumentWriter::start` with the one-shot preparation.
  - `crates/mokly-cli/src/static_setup.rs`, `setup`, which gives the store to
    the runtime only after `render_store_runtime::store` returns.
  - `crates/mokly-cli/src/_tests_/build_render_store_tests.rs`, the test
    `unchanged_build_reuses_its_document_and_installs_the_same_bytes`.
- **Reason:** Option B adds a requirement at the boundary of the render store,
  and no requirement or recorded user decision covers it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Render store:** the on-disk store of rendered documents in the user's
    cache directory, which Serve, `build`, and `publish` read and write, under
    `docs/protocol/mokly-render-store.md`.
  - **Store preparation:** the work that opens the render store before its
    first read. It reads the native build identity and indexes the stored
    documents.
  - **Restart rule:** the first paragraph of "Restarts And Deletion" on the
    store page. It says which documents a later command renders again.
  - **Warm build:** a build that can read the documents that an earlier build
    stored.
- **Background:**
  - The store page, "Reads", says that each command opens and prepares the
    store outside the render path, and that Serve does this while it starts.
    A lookup before the preparation ends is a miss.
  - At the merge base `3205652bf`, the restart rule started with "A later
    Serve process". It said that such a process renders only the new,
    changed, evicted, and dropped documents, "and the documents that it needs
    before the store is prepared".
  - Stage 1 changed "A later Serve process" to "A later command". So the rule
    now lets `build` and `publish` render documents before the preparation
    ends too.
  - The code does not do that. `build` and `publish` open the store through
    `one_shot_store`, or through `DocumentWriter::one_shot` when the store
    has no cache location. Both call `DocumentWriter::start` with the
    one-shot preparation, which runs `initialize` before it returns. `setup`
    in `static_setup.rs` gives the store to the runtime only after that.
    Serve uses `DocumentWriter::prepared`, which prepares the store on the
    writer thread while Serve renders.
  - The warm-build test
    `unchanged_build_reuses_its_document_and_installs_the_same_bytes` asserts
    1 store hit, 0 misses, and 0 writes in the second build. A lookup before
    the preparation ends would be a miss, so the test depends on that order.
  - Until review round 2, "Reads" also said: "In `build` and `publish`,
    rendering starts after the writer first waits for work or exits." That
    sentence named the first wait of the writer thread, a mechanism of the
    current startup. On 2026-12-02 the branch applied option C. It removed the
    sentence, put the reason of this handshake in the doc comment of
    `DocumentWriter::start`, and cut the copy in `crates/mokly-cli/README.md`
    down to the order of the CLI.
  - The handshake stays in the code. Without it, the first offer can meet the
    first queue check of the writer and drop, because `DocumentWriter::offer`
    in `crates/mokly-compare/src/render_writer.rs` takes the pending lock with
    `try_lock`.
  - No rule on the page now says that `build` and `publish` end the
    preparation before their first render.
- **Problem:** The restart rule lets `build` and `publish` render before the
  store preparation ends. No rule states the order that the CLI setup and the
  warm-build test depend on.
- **Impact if no action:** A later startup change, such as a preparation that
  runs beside the renders as in Serve, can make each warm build render its
  first views again and still follow the page. The warm-build test then fails,
  and no rule says which side is right.
- **Root question:** What startup behaviour of the render store must a caller
  of `build` and `publish` rely on?
- **Options:** The letters are those of finding 155. The branch applied its
  option C, as **Background** says.
  - **A.** No rule. Keep the page as option C left it. Cost: the restart rule
    still allows renders before the preparation in `build` and `publish`, and
    the order that the code and the test depend on stays unstated. Effort:
    Small.
  - **B.** Add a boundary rule to "Reads": in `build` and `publish`, the store
    preparation ends before the first render. Add a decision line: a
    preparation beside the renders, as in Serve, was rejected, because a warm
    build would then render its first views again. Limit the restart rule's
    "the documents that it needs before the store is prepared" to Serve. Name
    only the preparation of the store itself, the native build identity and
    the index, and not the documents of a remote fetch. Cost: it adds a
    requirement, so the user reviews it. It needs no code change and no new
    test. Effort: Small.
- **Left out:**
  - The handshake in a README or in the architecture doc, because the code
    holds it since option C, and a copy goes stale.
  - The first wait of the writer thread as a diagnostics event, because it
    adds a requirement for an internal event.
  - A rule that no offer drops while the writer starts.
    `plans/follow-ups/head-capture-overflow-renders-twice.md` owns the drops
    on a busy pending lock.
  - Removing the handshake, because the first offer could then drop again
    until option C of that item lands.
  - A code change that prepares the store beside the renders of `build` and
    `publish`, so that the code matches the widened rule. It fails the goal,
    because a warm build would then render its first views again.
  - The restart rule limited to Serve, with no order rule. B is better on
    every point at the same cost, because the page would still give no order
    for `build` and `publish`.
  - Only two approaches remain, because the page either states the order or
    does not.
- **Wider fix:** None. The `documentation` skill already puts requirements in
  protocol docs and mechanics in the code, and B is the requirement.
- **Previous examples:**
  - Commit `049aee8d7` of 2026-12-02, the fix of round 1 of the same review,
    added the handshake and the sentence that option C removed.
  - `plans/follow-ups/retention-protocol-restores-test-mechanics.md`: a
    protocol page that held implementation mechanics. Its option C replaces
    them with the boundary requirement that they protected, as B does here.
- **Related:**
  - `plans/follow-ups/render-cache-waits-and-build-deadline.md`: options that
    conflict when B is too wide. Its option C fetches remote documents while
    the renders run, so B must name only the preparation of the store itself.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the same code.
    Its option C lets the offers of `build` and `publish` wait for the pending
    lock, which removes the reason of the handshake.
  - `plans/follow-ups/cli-integration-tests-use-host-cache.md`: the same
    file. Its option A changes `Fixture::new` in
    `crates/mokly-cli/src/_tests_/build_render_store_tests.rs`, the file of
    the warm-build test that this item uses as evidence.
  - `plans/follow-ups/serve-store-index-limit.md`: the same sections. Its
    option A adds a limit of Serve to "Reads", and B here limits a clause of
    the restart rule of "Restarts And Deletion" to Serve. Both name
    `one_shot_store`.
  - `plans/follow-ups/serve-ready-delta-after-snapshot-reads.md`,
    `plans/follow-ups/render-writer-test-waits-without-exit.md`, and
    `plans/follow-ups/threaded-test-waits-without-exit.md`: the same code.
    They measure or wait on the writer thread that `DocumentWriter::start`
    starts.
- **Recommendation:** B. It states the order that the CLI setup and the
  warm-build test depend on. A is the fallback, and it keeps the widened
  restart rule.
- **Action:** ask the user, because B adds a requirement at the boundary of the
  render store, the order of the preparation and the first render in `build`
  and `publish`, and no requirement covers it.
