# Views that the head capture drops render twice

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`.
  Its plan, decision 1 of 2026-11-30, left the disk-backed capture for later.
  Narrowed on 2026-12-03 to builds without Changes, when builds with Changes
  stopped capturing.
- **Location:** `crates/mokly-compare/src/capture_weight.rs:12`,
  `crates/mokly-compare/src/comparison_capture.rs:48`,
  `crates/mokly-compare/src/capture_collection.rs:75`,
  `crates/mokly-static/src/assembly_views.rs:88`,
  `docs/protocol/mokly-comparison-capture.md:5-16`, `:18-30`, `:55-68`, and
  `:70-78`, `docs/protocol/mokly-export.md:130-131`, and
  `docs/protocol/mokly-build-pass.md:16-17`.
- **Reason:** Each fix changes requirements of a protocol doc, and on
  2026-11-30 the user chose a parallel second render first and left this fix
  for later.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    that the team uses to measure build time. Commit `3371d05f2` is in that
    repository.
  - Head-only build: a `mokly build` or `mokly publish` with `--no-changes`,
    or one whose Changes became unavailable before the view pass. Mokly Cloud
    builds each default branch with `--no-changes`.
  - Head capture: the bounded in-memory store of the head side's rendered
    views that a head-only build fills before it writes any output.
    `DEFAULT_HEAD_CAPTURE_BYTES` in
    `crates/mokly-compare/src/capture_weight.rs` sets its bound to 256 MiB.
  - Assembly: the step after the head capture that writes every output file
    to the private stage, which installation then renames into the output
    directory. `crates/mokly-static/src/assembly.rs` holds it, and
    `crates/mokly-static/src/assembly_views.rs` reads its views.
  - View pass: the flow of a `mokly build` or `mokly publish` with Changes
    since 2026-12-03, under `docs/protocol/mokly-build-pass.md`. Each view
    goes through its head read, its base read, its comparison, and its
    writes, and no side has a capture.
- **Background:**
  - The head capture renders every view in a sliding window. The smaller of
    the worker count and the sidecar capacity limits that window
    (`docs/protocol/mokly-comparison-capture.md:32-36`).
  - At each view's turn in route order, the capture keeps the view while the
    view fits its bound, and it skips the view when it does not
    (`crates/mokly-compare/src/capture_collection.rs:73-96`).
  - Assembly then reads each view again. A view that neither the capture nor
    the render cache holds renders a second time, at `assembly_views.rs:88`.
    The render cache is the separate 256 MiB in-memory cache of rendered
    documents, `RENDER_CACHE_BYTES` in
    `crates/mokly-cli/src/render_runtime.rs`.
  - Since #639 merged on 2026-12-01, these second renders run in parallel
    through a window of twice the worker count. The sidecar capacity limits
    how many of them render at once, and assembly writes them in route order
    (`docs/protocol/mokly-comparison-capture.md:70-78`).
  - Since 2026-12-03, a build with Changes (`--base`, as Mokly Cloud pull
    request builds run) captures no side. Its view pass reads each head view
    once. Since commit `6b6dfa06d` each slot reads the head first, and a base
    view with the same document key on both sides takes the head composition
    while the render cache holds it. A head-only build still fills the head
    capture.
  - Cal is the maintainer of Mokly (`calummoore` on GitHub), who decides the
    performance work. The per-view pass work is the branch
    `calummoore/screen-capture-optimization-dtjg`, which added the view pass.
    On 2026-12-03, the per-view pass work also asked Cal whether head-only
    builds use the view pass, which is option C here.
  - Before commit `406de1f5f` (#681) packed the captured views on 2026-12-03,
    a measurement gave these figures. For conductive at `3371d05f2`, the
    capture keeps 986 of 6,884 views, so 5,898 views render a second time.
    With `mokly build --no-changes` on a 4 vCPU, 7.7 GiB computer, assembly
    took 93 s and 110 s in two runs, out of 255 s and 272 s of build time.
    That assembly time also holds the file writes and the restore of the 986
    kept views. Each second render took 43 to 49 ms, because 4 sidecars share
    4 cores with the native process.
- **Problem:** A head-only build renders a second time each view that its head
  capture drops and the render cache does not hold. Since the captures keep
  packed views (`PackedView` in `crates/mokly-graph/src/packed_view.rs`), a
  cold `mokly build --base 9d94cdcc` of Conductive pull request #709 on
  2026-12-03, before the view pass, kept 6,651 of 6,868 head views, and the
  page writes rendered 152 views a second time. A head-only build fills its
  head capture by the same rule.
- **Impact if no action:** Large head-only builds spend assembly time on
  renders that already ran, about 2 s for 152 renders on Conductive at the
  render time above. The cost grows with each view past the capture bound, at
  about 6,650 views of the size of Conductive's.
- **Root question:** How do head-only builds of `build` and `publish` render
  each view only once, without memory that grows with the catalogue?
- **Options:**
  - **A.** Keep the parallel second render. No requirement changes. Effort:
    Small.
  - **B.** Let the head capture write each view that does not fit its memory
    bound to a private disk store, and let assembly restore it from there.
    Each view renders once. The strict check still runs before assembly.
    Disk use grows with the catalogue. Nobody
    measured it for conductive. The store must not be inside the private
    stage, because installation renames the stage into the output
    (`crates/mokly-static/src/transaction.rs:221`). A store beside the stage
    needs a change to `docs/protocol/mokly-export-recovery.md:74-77`, which
    lets cleanup remove only the stage recursively. This store differs from
    Serve's render store, the disk store of rendered documents in
    `docs/protocol/mokly-render-store.md`. It holds only the views of one
    build and dies with the build, so it keeps no result across builds. The
    rules for the bound, skipped views, and reads from source change at
    `docs/protocol/mokly-comparison-capture.md:5-16`, `:18-30`, and `:55-68`.
    The capture keeps every view in memory or on disk. The capture page has
    78 lines, so the change fits under the 250-line cap of protocol pages
    (`scripts/verification/ratchets/length-policy.mjs:8`). Effort: Large.
  - **C.** Let head-only builds use the view pass with no base side: they
    render, validate, and write each view at its turn, with no head capture.
    Builds with Changes already write this way since 2026-12-03. The stage
    writer and its checkpoints then run during the pass. C changes the rule
    at `docs/protocol/mokly-export.md:130-131`, where `--strict` fails a
    build without Changes on a warning before any write. The strict check
    then runs after the pass and before installation, as it does for a build
    with Changes. C also replaces the decision at
    `docs/protocol/mokly-comparison-capture.md:10-16`, which gives a build
    without Changes its own head capture. It changes the output window of
    such a build at `docs/protocol/mokly-comparison-capture.md:70-78`, and the
    scope rule at `docs/protocol/mokly-build-pass.md:16-17`. Since
    2026-12-03, the capture contract no longer rejects such a reordered
    build. It reuses the view pass. Effort: Medium.
- **Left out:** A larger in-memory capture bound, because memory then grows
  with the catalogue, and the bound that fits conductive does not fit a larger
  catalogue. A disk tier for the render cache, because the cache serves Serve
  too, and its eviction order does not follow the route order of assembly.
  The render store in `build` and `publish`, because
  `docs/protocol/mokly-render-store.md:28-30` rejected it: static output
  would keep stored results of unsupported inputs from earlier builds.
- **Wider fix:** B, because one disk store removes every second render of a
  dropped view, for every catalogue size, and it can serve Serve's base
  capture too. C removes the second renders of head-only builds, and it
  leaves one flow for every build.
- **Previous examples:** Commit `a9dd1e815` (#220, 2026-10-27): a build
  rendered every head document five times. Its fix added the bounded head
  capture, which now drops the views that do not fit.
- **Related:**
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: it bounds the
    cloud cost that option A leaves.
  - `plans/follow-ups/sidecar-loaded-state-selection.md`: the same kind of
    cause in Serve's base capture, at the same `capture_weight.rs` file. A
    view outside that capture renders again. A disk store from option B could
    serve that capture too.
  - `plans/follow-ups/removed-detail-usage-restore.md`: it names
    `capture_with_bound` and `CapturedGeneration::render`, which option B
    changes.
  - `plans/follow-ups/asset-copies-retain-payloads.md`: it uses
    `assembly.rs` and the stage writer, which option C moves.
  - [default-sidecar-count.md](./default-sidecar-count.md): a shared cost, the
    second renders of the JavaScript views that neither the head capture nor
    the render cache holds. Since #639, the number of sidecars that the pool
    can run now limits how many of them render at once. That item decides the
    default sidecar limit, which bounds that number.
  - [input-changes-from-view-comparison.md](./input-changes-from-view-comparison.md):
    the same cause on Serve's base side. The workspace projection of Serve
    composes a base view that the base capture dropped again. A disk store
    from option B here could serve those reads too. Neither item waits for
    the other.
  - `plans/follow-ups/capture-route-store-order-and-charge.md`: it rewrites the
    collector that this item cites at `capture_collection.rs:73-96`. Option B
    here changes where dropped views live, beside that store. Neither item
    waits for the other.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: its option D
    applies the disk store of option B here to Serve's base capture. One
    store could serve both captures, so decide the two options together.
  - `plans/follow-ups/page-write-window-head-of-line.md`: the same second
    renders at `assembly_views.rs:88`, in a window where one slow view stops
    new renders. B and C here remove most of these renders, so that loss
    would shrink. Neither item waits for the other.
  - `plans/follow-ups/ordered-results-helper.md`: its option B moves the result
    store of the assembly reads onto a shared helper. C here removes those
    reads from head-only builds. Neither item waits for the other.
  - `plans/follow-ups/capture-summary-charge-skips-block-rounding.md`: its
    option B can add an import to `capture_weight.rs`, which moves line 12
    that this item cites. Update the line in the same change.
  - `plans/follow-ups/storybook-merge-small-costs.md`: shared evidence. Its
    older #709 build counted renders after both captures, including views
    that a capture did not keep. The build predates the view pass. Neither
    item waits for the other.
- **Recommendation:** C. It renders each head view once in the flow that
  builds with Changes already run. It costs less than B, and it removes the
  head capture and its code. B best protects the codebase, because one disk
  store could also serve Serve's base capture. The per-view pass work
  recommended C to Cal on 2026-12-03, because it reuses the view pass and
  removes the head capture.
- **Action:** ask the user, because each fix changes requirements in a
  protocol doc and the user chose on 2026-11-30 to leave this fix for later.
