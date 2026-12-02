# Views still render twice when the store misses

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`.
  Its plan, decision 1 of 2026-11-30, left the disk-backed capture for later.
  Commit `cdd2fa419` of `calummoore/remote-cache-feature-jkjb` deleted this
  item as fixed on 2026-12-02. Round 1 of the review of that branch, finding
  107, restored it on the same day. It narrowed the item to the renders that
  stage 1 leaves. Round 2 of the same review added a new problem that the
  check of its finding 152 found: the observer call under the pending lock.
- **Location:**
  - `crates/mokly-compare/src/render_writer.rs`, `DocumentWriter::offer`:
    the drop on a busy pending lock and on a full pending set.
  - `crates/mokly-compare/src/render_pending.rs`: `Shared::read_state`, where
    each store read waits for the same lock, and `Shared::emit`, which calls
    the `render.store` observer while its caller holds that lock.
  - `crates/mokly-graph/src/session_persistence.rs:12`,
    `Session::offer_captured_document`, and line 99,
    `Session::offer_document`.
  - `crates/mokly-compare/src/render_batch.rs:48`, `Batch::run`, which skips a
    document that left the render cache.
  - `crates/mokly-static/src/assembly_views.rs:87`, and
    `crates/mokly-compare/src/comparison_preparation.rs:128` and line 232,
    where assembly and the comparison read a dropped head view again.
  - `docs/protocol/mokly-render-store.md`, sections "Identity", "Reads", and
    "Writes", and `docs/protocol/mokly-comparison-capture.md`.
- **Reason:** Option C changes the rule of the render store page that a held
  lock drops the write, and the user left the disk capture for later.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Head capture:** the bounded in-memory store of the head views that
    `build` and `publish` fill once, when they render and check every view
    before they write any output file.
    `DEFAULT_HEAD_CAPTURE_BYTES` in `crates/mokly-compare/src/capture_weight.rs`
    sets its bound to 256 MiB.
  - **Render cache:** the in-memory cache of rendered documents of one
    process, at most 256 MiB (`RENDER_CACHE_BYTES` in
    `crates/mokly-cli/src/render_runtime.rs`).
  - **Render store:** the on-disk store of rendered documents in the user's
    cache directory, under `docs/protocol/mokly-render-store.md`.
  - **Offer:** a request of the render graph to save one rendered document in
    the render store. The writer keeps it in its pending set, a queue with a
    fixed count and byte bound, until it writes it.
  - **Sidecar:** a Node render process under `packages/mokly/src/sidecar`.
    The sidecar capacity is the number of sidecars that can run at once.
- **Background:**
  - The head capture renders each head view once, in route order, in a
    sliding window. The smaller of the worker count and the sidecar capacity
    limits that window (`docs/protocol/mokly-comparison-capture.md:34-38`).
    The capture keeps a view while the view fits its bound.
  - Then assembly, the step that writes every output file
    (`crates/mokly-static/src/assembly.rs`), reads each view again to write
    it. When the command compares with a base commit, through `--base`, the
    comparison also reads the head views, in `Preparation::retained` and
    `Preparation::prepare` of `comparison_preparation.rs`.
  - Since #639 of 2026-12-01, assembly reads its views through a window of
    twice the worker count. The sidecar capacity limits how many of them
    render at once (`docs/protocol/mokly-comparison-capture.md:73-79`).
  - Conductive, the repository `Firna-AI/conductive`, is a large Mokly
    catalogue that the team uses to measure build time.
  - Before stage 1, a view that neither the head capture nor the render cache
    held rendered a second time. For conductive at `3371d05f2`, the capture
    keeps 986 of 6,884 views. With `mokly build --no-changes` on a 4 vCPU,
    7.7 GiB computer, assembly took 93 s and 110 s of 255 s and 272 s. Each
    second render took 43 to 49 ms, because 4 sidecars shared 4 cores with
    the native process.
  - Stage 1 of `plans/remote-render-cache.md`, commits `2252c571e` and
    `e8981eaa9`, lets `build` and `publish` read and write the render store.
    They offer each view as soon as its checks allow, and their writer writes
    at once. After a render cache miss, they read the view from the store. So
    a dropped view renders again only when the store does not hold it.
  - On 2026-12-02 the user chose option E of decision 2 of
    `plans/remote-render-cache.md`. The render store keeps 2 GiB, and `build`
    and `publish` hold each entry that they write or fetch until they end,
    above the bound when needed. The reason of that choice is one render for
    each view at every catalogue size.
  - These causes still keep a view out of the store, or turn its read into a
    miss:
    - An offer of `build` or `publish` that meets a busy pending lock is
      dropped, because `DocumentWriter::offer` takes the lock with
      `try_lock`. Each store read on the same render path waits for that lock
      instead (`Shared::read_state`). No code path holds the lock during disk
      work.
    - An offer that finds the pending set full is dropped, in the same
      function.
    - A render records the store key of its new composition, the fresh key.
      `Session::offer_document` removes the fresh key before it offers, and
      it ignores the outcome. So the command does not offer that composition
      again after a drop.
    - Only a view that renders again gets a new fresh key, in
      `Session::compose_miss`
      (`crates/mokly-graph/src/session_lookup.rs:62-67`).
      `Session::read_comparison_document` offers that new composition after
      its link checks pass, through `Session::retain_comparison_document`
      (`crates/mokly-graph/src/session_render.rs:83`), which runs the closure
      walk first. A view whose offer
      was dropped, and that the head capture or the render cache still holds,
      does not render again. So the command does not offer it again.
    - A captured view with a fragment link is offered only after its whole
      side passes, because its link check needs the anchors of the side
      (`Session::offer_captured_document`). By then the render cache can have
      dropped the document, and the writer skips a document that left the
      render cache (`Batch::run`).
    - A store read that meets a held entry lock is a miss, also when the
      holder works on another entry that shares the lock
      (`docs/protocol/mokly-render-store.md`, "Reads").
    - A store fault turns the store off for the rest of the process
      (`docs/protocol/mokly-render-store-entries.md`, "Faults").
    - When the sidecar identity of a generation is unknown, the command
      neither reads nor writes the documents that need it
      (`docs/protocol/mokly-render-store.md`, "Identity"). Then
      `Persistence::javascript` is `None`, and `Session::stored_key` at
      `session_persistence.rs:63` gives no key.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md` owns the base
    renders of the unchanged views that neither capture keeps. This item
    covers every other view that renders more than once in one `build` or
    `publish`.
  - The measurement of 2026-12-02 ran a cold head-only build: conductive at
    `9c2f1198a`, `mokly build --no-changes --debug-timings`, with the cache
    directory deleted first. The CLI was a release build at `2252c571e`,
    before `e8981eaa9` and before commit `049aee8d7`, the review fixes of
    2026-12-02. The computer had 4 AMD EPYC vCPUs and 7.76 GiB of memory.
    - The run made 7,158 sidecar renders for 6,884 views. Its `render.store`
      record gave 6,535 writes and 349 drops, one offer for each view. So 274
      views rendered twice.
    - A cold run that also compared with the base `3371d05f2`, through
      `--base`, in the same conditions, made 15,114 sidecar renders, with
      13,221 writes and 1,030 drops.
    - The `drops` field counts every kind of drop together
      (`docs/protocol/mokly-timings.md`, "Core Spans"). The writer counts its
      busy-lock drops apart, as `contended_drops` in
      `crates/mokly-compare/src/render_pending.rs`, but it adds them to
      `drops` in each record.
    - `Shared::emit` calls the `render.store` observer while its caller holds
      the pending lock. `DocumentWriter::offer`, each store read through
      `DocumentWriter::finish_read`, and the writer loop
      `render_writer::run` call it under that lock. Only `--debug-timings`
      writes the record, through `TraceStoreObserver`, and the record is the
      only source of these counts.
    - Each record write widens the window in which an offer meets a busy lock
      and drops. So a run with `--debug-timings` can drop more offers than a
      run without it, and the drop counts of such a run can be too high.
    - For this reason, the warm-build test that round 2 of the review of
      2026-12-02 added for its finding 152,
      `repeated_build_with_changes_reuses_both_head_and_base_documents` in
      `crates/mokly-cli/tests/changes_build_tests.rs`, makes each build offer
      at most one document. Three native builds share one test-owned cache:
      the first with `--no-changes`, which stores the head view, and two with
      Changes.
      In a build that makes two offers, the second offer can arrive while the
      writer records the first write, and the counts then depend on thread
      timing.
  - No run at the branch head exists. A new cold head-only run of conductive
    at the branch head, with each cause of a drop counted apart, shows how
    many repeats each option removes. Its counts come from `--debug-timings`,
    so its count of busy-lock drops is an upper bound.
- **Problem:** In one `build` or `publish`, a view that the head capture drops
  still renders twice when the render store does not hold it. The cold
  head-only run above rendered 274 views twice. Nobody knows how its 349 drops
  split by cause, and its `--debug-timings` mode can add busy-lock drops.
- **Impact if no action:** Large builds and publishes keep a second render for
  each such view, and later commands render again each view whose dropped
  offer the command did not repeat. So the reason of the user decision of
  2026-12-02 on the store bound holds only when every offer reaches the store.
- **Root question:** How do `build` and `publish` render each view only once,
  at every catalogue size, without memory that grows with the catalogue?
- **Options:** The letters are those of finding 107 of round 1 of the review
  of branch `calummoore/remote-cache-feature-jkjb`, on 2026-12-02. The branch
  applied its option A, which restored this item, so the options here start
  at B.
  - **B.** Keep each view that the command reads again and that does not fit
    the head capture in a private disk store of the command. Assembly and the
    comparison restore the view from there, so each view renders once,
    whatever the render store keeps. Cost:
    - Disk use grows with the catalogue. Nobody measured it for conductive. A
      disk capture with a fixed bound drops views again past that bound.
    - The store must not be inside the stage, the private directory that
      assembly writes, because installation renames the stage into the
      output directory. A store beside the stage changes
      `docs/protocol/mokly-export-recovery.md:74-75`, which lets cleanup
      remove only the stage recursively.
    - The capture rules change: a capture keeps every view, in memory or on
      disk. `docs/protocol/mokly-comparison-capture.md:27-28`, `:39-43`,
      `:57-63`, and `:65-71` state the current rules.
    - Effort: Large.
  - **C.** In `build` and `publish`, let `DocumentWriter::offer` wait for the
    pending lock, as each store read already does. Serve keeps `try_lock` and
    its drop. Cost:
    - A render thread can wait for one short bookkeeping step and one state
      record. The review must check the lock order.
    - For `build` and `publish`, it changes the sentence "No write waits for a
      lock, so a held lock drops the write" in
      `docs/protocol/mokly-render-store.md`, "Writes".
    - Its regression test needs the real one-shot writer of the capture
      overflow tests in
      `crates/mokly-compare/src/_tests_/one_shot_capture_store_tests.rs`.
    - It keeps the Serve test of the busy-lock drop,
      `delayed_contention_records_keep_complete_idle_state_at_the_highest_sequence`
      in `crates/mokly-compare/src/_tests_/render_writer_state_tests.rs`,
      because that test uses the Serve writer. An `offer` of that writer that
      waits for the lock hangs the test without end, as
      `plans/follow-ups/render-writer-test-waits-without-exit.md` records.
    - It removes at its source the race that made the tests of
      `crates/mokly-cli/src/_tests_/build_render_store_tests.rs` depend on
      thread timing. Commit `049aee8d7`, the review fixes of 2026-12-02,
      removed that race only at the writer start: the one-shot constructor
      `DocumentWriter::one_shot` now returns after the writer thread first
      waits for work, in `DocumentWriter::start` of
      `crates/mokly-compare/src/render_writer_control.rs`.
    - An offer then waits for a record write instead of dropping, so a run
      with `--debug-timings` drops no more offers than a run without it.
    - The native warm-build test of finding 152 can then drop its first
      `--no-changes` build, which exists only so that no build makes two
      offers.
    - It leaves the other causes. Effort: Medium.
  - **D.** Offer a captured view with a fragment link as soon as its closure
    walk passes, as a view without one already is. A stored read repeats the
    fragment link check of its side (`crates/mokly-graph/cache.md`, "Render
    store"), so a stored document still gives the result of a fresh render.
    This removes the late offers whose document left the render cache. Cost:
    - It changes the write rule of `docs/protocol/mokly-render-store.md`,
      "Writes": a document is offered after the closure walk and the link
      checks of its side.
    - A failed build can leave a stored document whose fragment link fails at
      each read, as a fresh render would.
    - Nobody has counted the views with fragment links.
    - Effort: Medium.
  - **E.** Accept the repeats. Correct each claim to the store-hit condition,
    keep the measured repeats with their conditions, and delete this item.
    Cost: no item owns the repeats, and later commands render again each
    view whose dropped offer the command did not repeat. It needs the user,
    because the reason of the user decision on the store bound is one render
    for each view. Effort: Small.
- **Left out:**
  - A wait for room in a full pending set. It is not a real choice yet,
    because nobody knows whether full-set drops occur. The `drops` field
    counts every kind of drop together.
  - Keeping the fresh key after a dropped offer, so that the later validated
    offer tries again. That offer can meet the same busy lock.
  - Calling the `render.store` observer after the pending lock is released,
    alone. A `--debug-timings` run then drops as often as a run without the
    flag, but no drop of a run without the flag goes away, so it does not
    answer the root question. C removes the same effect.
  - A larger head capture or render cache. It fails the goal, because memory
    then grows with the catalogue. The bound that fits conductive does not fit
    a larger catalogue.
  - A disk tier for the render cache. The cache serves Serve too, and its
    eviction order does not follow the route order of assembly.
  - Writing each head view to the stage of assembly during the capture, the
    option C of this item before 2026-12-02. It breaks the rule that
    `--strict` fails the build on a warning before any write
    (`docs/protocol/mokly-export.md:127`). It is the reordered build that the
    decision at `docs/protocol/mokly-comparison-capture.md:12-16` rejected.
- **Wider fix:** B. It removes every second render of a view that the command
  reads again, whatever keeps the view out of the render store, for every
  catalogue size. C and D each remove one cause.
- **Previous examples:**
  - Commit `a9dd1e815` (#220, 2026-10-27): a build rendered every head
    document five times. Its fix added the bounded head capture, which drops
    the views that do not fit.
  - Commit `b343edfbc` (#543, 2026-11-26) fixed two writer unit tests whose
    first offer met a held pending lock and was dropped.
- **Related:**
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: the same
    class. That item owns the base renders of unchanged views that neither
    capture keeps, and its identity proof removes them.
  - `plans/follow-ups/render-store-offers-unchecked-compositions.md`: options
    that conflict. Its option C ties each offer to a validation result of the
    exact composition. D here works with it only when that result covers the
    closure walk, and not the fragment link check.
  - `plans/follow-ups/serve-skips-offers-of-rerendered-views.md`: the same
    class in Serve, where a view that renders again outside a capture is
    never offered. C here keeps Serve's busy-lock drop.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: the same cause,
    a capture that drops views, on the base side.
  - `plans/follow-ups/page-write-window-head-of-line.md`: its page-write
    stream renders these second renders at `assembly_views.rs:87`, so each
    fix here shrinks the loss that it measures.
  - `plans/follow-ups/default-sidecar-count.md`: a shared cost. The second
    renders of JavaScript views run on the sidecars, and the default limit
    bounds the sidecar capacity.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: its step 2
    records the `output.stage` span on the cloud template. That span holds
    the second renders that E accepts, with the file writes and the restore
    of the kept views, so it bounds their cost.
  - `plans/follow-ups/removed-detail-usage-restore.md`: it names
    `capture_with_bound` and `CapturedGeneration::render`, which B changes.
  - `plans/follow-ups/sidecar-loaded-state-selection.md`: the same kind of
    cause in Serve's base capture, with the bound in the same
    `capture_weight.rs`. The disk capture of B could serve that capture too.
  - `plans/follow-ups/partial-fix-narrows-item.md`: the process class. A
    branch deleted this item as fixed while part of its problem stayed.
  - `plans/follow-ups/render-store-key-checkout-paths.md`: another cause of a
    second render in one `--base` command. A base extraction names its
    configuration files by other paths than the head checkout, so a base view
    misses the stored document of its head.
  - `plans/follow-ups/assembly-fallback-skips-closure-walk.md`: the same
    second renders in assembly. A second composition that fails its closure
    walk is still written to the output. B removes that case.
  - `plans/follow-ups/render-lease-stripes-hold-neighbours.md`: the same
    effect. A process that removes an entry that a command holds makes the
    command render its views again.
  - `plans/follow-ups/render-writer-test-waits-without-exit.md`: the same
    test. C keeps the Serve test
    `delayed_contention_records_keep_complete_idle_state_at_the_highest_sequence`
    with its busy-lock drop. That item records that an `offer` that waits
    for the pending lock hangs that test at `busy_seen.recv()` without end.
    So C must keep `try_lock` in the Serve writer, and the option D of that
    item bounds the wait.
  - `plans/follow-ups/render-cache-downloads-cost-egress.md`: the same runs.
    It uses the same cold conductive runs of 2026-12-02, with 349 and 1,030
    dropped offers, to price a fetch from Mokly Cloud. In its rerun, part of
    the 1,415 renders came from the drops that this item covers.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: an example
    of its class. That item records an earlier claim of this item, that the
    default pool size sets the time of the second renders of assembly, as a
    copied claim without its conditions.
  - `plans/follow-ups/render-store-preparation-before-render.md`: the same
    code. The handshake in `DocumentWriter::start` keeps the first offer of
    `build` and `publish` from a busy pending lock, and C here removes the
    reason of that handshake.
  - `plans/follow-ups/render-store-resume-state-record.md`: the same code.
    Its option A sends one more state record under the pending lock at each
    Serve resume. Serve keeps `try_lock`, so each such record widens the
    busy-lock window that **Background** here describes.
  - `plans/follow-ups/benchmark-cache-state-owner.md`: a shared measurement.
    The large benchmark passes `--debug-timings` to every scenario, so its
    cold runs can drop more offers, and its warm runs can render those views
    again. Its option C reads the same `render.store` records. Option C here
    removes the extra drops.
- **Recommendation:** C. It removes the busy-lock drops with no new store,
  keeps Serve's rule, and removes the race of the CLI tests at its source. B
  best removes the whole class, at a Large cost and with disk use that grows
  with the catalogue.
- **Action:** ask the user, because C changes the rule of
  `docs/protocol/mokly-render-store.md` that a held lock drops the write, and
  no recorded user decision covers that change.
