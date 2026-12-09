# Entry changes move every JavaScript key

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-skip-base-renders-research-u6oz`, item 2 of its
  research report. The performance orchestrator held it until Cal answered
  his item 25. Rewritten on 2026-12-03 for the view pass of `build` and
  `publish`, which Cal chose that day and which shares the composition of
  each equal-key view.
- **Location:** `crates/mokly-graph/src/routing_inputs.rs:30-33` and
  `crates/mokly-graph/src/routing_records.rs:38-47`.
- **Reason:** No branch waits for this work, and options B, C, and D change rules that protocol pages state, so the user decides after the merge.

- **Terms:**
  - **Document key:** the input hash of one view, computed before any render
    from the inputs at `crates/mokly-graph/src/planning.rs:153-208`.
  - **Routing key:** the part of a document key that covers the catalogue
    routes that a view's links can reach, from
    `crates/mokly-graph/src/routing_inputs.rs`.
  - **Opaque view:** a view whose links the core cannot see before the
    render, because a sidecar renders a definition of it.
  - **Composition:** what the core keeps for one rendered view, including its
    logical link records, the links that the render named
    (`crates/mokly-html/src/composition.rs:42-55` and `:54`).
  - **View pass:** the flow of a `mokly build` or `mokly publish` with Changes
    since 2026-12-03, under `docs/protocol/mokly-build-pass.md`. Each slot
    reads the head view and then the base view, since commit `6b6dfa06d`.
    The base read of an equal-key view takes the head composition from the
    render cache, so that view renders once.
- **Background:**
  - `routing_inputs::key` marks a view opaque when the view's definition or
    one of its components has no HTML template
    (`crates/mokly-graph/src/routing_inputs.rs:30-33`). So every JavaScript
    view is opaque, and so is an HTML view that renders a JavaScript
    component.
  - For an opaque view, `RoutingRecords::key` covers the records of every
    catalogue route: path, kind, colour schemes, and the first step of a use
    case (`crates/mokly-graph/src/routing_records.rs:38-47` and `:50-79`).
  - So adding, deleting, or renaming one entry, or changing one entry's
    colour schemes, moves the document key of every opaque view. The view's
    output changes only when one of its links names that route.
  - Measured on 2026-12-03: in the last 150 merged pull requests of the
    Conductive repository, a large Mokly catalogue, 26 add, delete, or
    rename an entry file under `docs/mockups/src/entries`.
  - E2B is the cloud sandbox of Mokly Cloud builds. On E2B on 2026-12-03, a
    build of Conductive pull request #709 with the view pass at commit
    `3dea0cd2c` made 9,596 sidecar renders. That is one for each of the 6,868
    base views and each of the 2,728 head views with a moved key. The 4,140
    equal-key head views made none. That build read the base first.
  - The link markers of a sidecar fragment carry only the `MockLink asChild`
    targets (`crates/mokly-render/src/fragments.rs:141`). Plain `mock:` links
    stay in the HTML until the composition records them.
  - The render cache memoizes each sidecar fragment by a fragment key that
    holds no routing records (`crates/mokly-graph/src/fragments.rs:15-19`).
    In a build with Changes, the base read of a slot can take a fragment that
    the head read of the same slot put in the cache, while the cache still
    holds it. A head read never takes a fragment that a base read made
    (`crates/mokly-graph/src/cache_handle.rs:58-80`).
  - A one-shot build starts the base runtime with its own empty stores
    (`crates/mokly-render/src/runtime_base.rs:46-73`), so a fact that a head
    render records does not reach the base keys today. In the view pass, no
    head view renders before the base preparation ends
    (`docs/protocol/mokly-build-pass.md:57`).
- **Problem:** The view pass shares a composition only between views with
  equal document keys. On a pull request that adds, removes, or renames an
  entry, every opaque view gets a moved key, so the view pass composes it on
  both sides. The base can take the head fragment from the render cache, but
  nobody measured how many sidecar renders such a pull request makes in the
  view pass.
- **Impact if no action:** About one Conductive pull request in six composes
  each opaque view twice, once for each side, at about 6.2 ms per document on
  Conductive, as `plans/follow-ups/core-document-composition-cost.md`
  measured. When the render cache no longer holds the head fragment, the base
  renders the view in a sidecar again too.
- **Root question:** How should a pull request build that adds, removes, or
  renames an entry still compose and render each view whose output did not
  change only once?
- **Options:**
  - **A.** Keep the whole route inventory in the routing key. Such a pull
    request keeps both compositions of each opaque view. Effort: Small.
  - **B.** Check at the base read. Keep the document key and its contract
    unchanged. Beside it, compute a second key without the routing part, for
    this check only. When the base read misses the render cache, it takes the
    head composition of the same slot when the second keys are equal and the
    logical link targets of that composition have equal routing records on
    both sides. The before document of such a view then comes from the head
    composition. So a difference in an input that no key covers stays hidden
    in the comparison, as it does for an equal-key view today. The published
    head page still comes from a head render. Since 2026-12-04 the view pass
    already makes this hand-over for an equal-key view whose base read misses
    the render cache, so B widens its condition. B changes the section "Renders"
    at `docs/protocol/mokly-build-pass.md:85-110` and the key
    sharing rule at `docs/protocol/mokly-runtime.md:65`. It adds a count of these base reads to
    the `review.compare-views` records of a build at
    `docs/protocol/mokly-review-timings.md:76` and `:97-111`. Effort: Medium.
  - **C.** Key on observed link targets. Each render records the link targets
    that it resolves, from the logical link records of its composition, not
    only from the `MockLink asChild` markers. A key adds a target record only
    when it differs from the other side's record, as
    `crates/mokly-graph/src/planning.rs:198-208` does for observed files. In
    the view pass, both sides compute their keys before any view renders, so
    a build cannot hand the records of its head renders to its base keys. C
    then needs the records of an earlier render. It changes the key contract
    in `docs/protocol/mokly-watch.md` and `docs/protocol/mokly-rendering.md`,
    and the watch behaviour of Serve. Effort: Large.
  - **D.** Share each sidecar fragment between the two reads of a slot for
    certain: keep the head fragments of each slot in the render cache until
    its base read ends. The base never renders those fragments again, and it
    still composes its own document with the base routes, at about 6.2 ms per
    document. It changes the eviction rule of the render cache in
    `docs/protocol/mokly-runtime.md`. Effort: Large.
- **Left out:** Author-declared link targets, because B and C are better on
  every point: they need no author work and cannot miss a target.
- **Wider fix:** C. It keeps one key that covers what the render read, in
  every command.
- **Previous examples:** The observed-file part of the document key
  (`crates/mokly-graph/src/planning.rs:198-208`) already keys a view on what
  an earlier render of the same recipe read.
  `plans/follow-ups/stylesheet-key-unread-settings.md` records the same class:
  a key that holds inputs its producer does not read.
- **Related:**
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: in Serve's
    comparison, its identity proof covers the moved-key views with equal
    output that an entry change creates, but only for views beyond the base
    capture. Neither item waits for the other.
  - `plans/follow-ups/core-document-composition-cost.md`: it measured the
    time of one composition, about 6.2 ms per document on Conductive. A and D
    keep the second composition of each such view. B and C remove it where
    they let the base take the head composition.
  - `plans/follow-ups/fallback-keys-checkout-folder.md`: a view on the
    whole-bundle fallback key holds its side's generation id, so its keys
    never match across sides (`docs/protocol/mokly-sidecar.md:97-98`). So
    the view pass never shares such a view, in any pull request. No option
    here covers it. Neither item waits for the other.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same records. Its work emits the timing records that Cal chose for the view pass on 2026-12-04. They put the counts of the pass on a new `output.views` span, a count of documents that took the render of the other side among them, and `changes.classify` keeps the `review.compare-views` counts record. Option B here adds its count of base reads to the `review.compare-views` records, so the change that lands second places its count beside the counts of the other.
  - `plans/follow-ups/comparison-identity-copies-metadata.md`: the same mechanism. Its option D skips both identity hashes of a pair whose sides share one composition, so B here, which lets more pairs share one, widens the reach of that D. Neither item waits for the other.
  - `plans/follow-ups/component-variants-copy-family-controls.md`: a weak link, the same file at other lines. Its option D changes the routing key at `crates/mokly-graph/src/routing_inputs.rs:35-40`, beside lines 30-33 here. Neither item waits for the other.
  - [config-keys-hash-written-values.md](./config-keys-hash-written-values.md): a weak link, the same class and the same code. Its configuration key enters each document key at `crates/mokly-graph/src/planning.rs:154`, beside the routing key here at `:155`. Each written form of a configuration field moves every key there, as an entry change moves every JavaScript key here. Neither item waits for the other.
  - [stylesheet-key-unread-settings.md](./stylesheet-key-unread-settings.md): the same class, a key that holds inputs that its producer does not read. The **Previous examples** here name it. Neither item waits for the other.
  - [head-graph-preparation-cost.md](./head-graph-preparation-cost.md): a weak link, the same code. Its **Location** cites `crates/mokly-graph/src/routing_records.rs:50`, the start of the key function at `:50-79` that the **Background** here names. Neither item waits for the other.
- **Recommendation:** B. It removes the second composition of these pull
  requests at Medium cost and keeps the document key and its contract
  unchanged. C best protects the class.
- **Action:** decide after merge, because options B, C, and D change rules that
  protocol pages state: the sharing rule of the view pass, the document key
  contract, and the eviction rule of the render cache.
