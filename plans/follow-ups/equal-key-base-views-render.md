# Equal-key base views still render

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-skip-base-renders-research-u6oz`, item 1 of its
  research report. The performance orchestrator brought it to Cal as his
  item 25, and its own recommendation names Cal's item 14, option E.
- **Location:** `crates/mokly-graph/src/session.rs:150-159`,
  `crates/mokly-compare/src/comparison_preparation.rs:125-164`,
  `crates/mokly-graph/src/session_render.rs:101-109`,
  `crates/mokly-render/src/runtime.rs:168-193`,
  `crates/mokly-compare/src/projection_inputs.rs:47`,
  `docs/protocol/mokly-runtime.md:65`, and
  `docs/protocol/mokly-sidecar.md:94-105`.
- **Reason:** Each option changes a requirement of a protocol doc or waits for
  an open choice about the render store, so the user decides.

- **Terms:**
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly
    catalogue that the team uses to measure build time.
  - **Document key:** the input hash of one view, computed before any render
    in `crates/mokly-graph/src/planning.rs:146-202`. The render cache keys
    documents by it.
  - **Render input key:** the part of a document key that covers a
    JavaScript entry module, its import closure, the renderer closure, their
    `package.json` and `tsconfig.json` candidates, and the bundle settings
    (`crates/mokly-graph/src/render_closure.rs:106-128`,
    `crates/mokly-graph/src/render_preparation.rs:44-142`).
  - **Equal-key view:** a view whose document key is the same on the base
    side and the head side. A **moved-key view** has different keys.
  - **Composition:** what the core keeps for one rendered view: its tree,
    usage, composition warnings, declared resources, components, and
    logical links (`crates/mokly-html/src/composition.rs:42-55`).
  - **Capture:** the 256 MiB in-memory store of one side's rendered views in
    `build` and `publish`. A view that does not fit is dropped, and a later
    read of it renders again.
  - **Base tree:** the `review.base-tree` phase of a build: base extraction,
    base dependencies, base preparation, early base renders, and the base
    capture.
  - **Render store:** the disk store of complete rendered documents in the
    Mokly cache (`docs/protocol/mokly-render-store.md`). On `main` only Serve
    reads and writes it (`:15-17`).
  - **E2B template:** the cloud build sandbox of Mokly Cloud,
    `mokly-build-v<N>`, with 4 vCPU and 8 GiB
    (`docs/protocol/cloud/cloud-build-template.md:11-19`).
- **Background:**
  - A pull request build (`mokly build --base` or `mokly publish --base`)
    renders every view on the head side, the working tree, and on the base
    side, the base commit that Mokly extracts into its cache. Then it
    compares the two sides.
  - The render cache shares one composition between the sides when the keys
    are equal: "Both sides share equal keys with no side warning"
    (`docs/protocol/mokly-runtime.md:65`). The decision in force at
    `docs/protocol/mokly-sidecar.md:94-105` says: "equal inputs share
    entries across sides. A side marker in every key was rejected, because
    the base would render every unchanged view again." The cache holds
    256 MiB, so most head documents leave it before the base reads them.
  - An equal key proves an equal composition. The closure, its resource
    bytes, its closure warnings, and the link checks stay facts of each side
    (`crates/mokly-graph/src/session_render.rs:101-109`).
  - A one-shot build starts the base runtime with empty stores of observed
    files (`crates/mokly-render/src/runtime.rs:168-193` and `:228-229`). So
    the observed-file part of the document key
    (`crates/mokly-graph/src/planning.rs:191-201`) is empty on both sides,
    and a file that a JavaScript render references, such as an image, is in
    neither key. The comparison reads its bytes on each side.
  - When base preparation knows its keys, early base renders start for the
    routes whose keys the cache lacks
    (`crates/mokly-graph/src/session.rs:150-159`). A captured base view
    whose bytes equal the head document takes the equal-identity path of
    the comparison, which reuses the head document
    (`crates/mokly-compare/src/comparison_preparation.rs:125-164`).
  - The contract calls these render inputs unsupported, and no key covers
    them (`docs/protocol/mokly-watch.md:123-128`): another entry module's side
    effect, a file read at render time, environment variables, the clock, and
    random values. State that earlier renders leave in one sidecar process
    is not named there, and it varies on one side too, because each sidecar
    evaluates the whole bundle once
    (`packages/mokly/src/sidecar/evaluate.ts:16-75`).
  - The render input keys also leave out the compilation identity files of
    `docs/protocol/mokly-sidecar-recipes.md:12-17`: every `jsconfig.json`
    candidate, `extends` targets, workspace layout inputs, resolved peer
    manifests, and `tsconfig.json` and `package.json` candidates above the
    source root. `crates/mokly-graph/src/render_closure.rs:10` lists only
    `package.json` and `tsconfig.json`. The absolute source root reaches
    bundled code as `__dirname`. styled-components counters follow the
    whole-bundle load order, a gap of a supported setup (from a read of the
    code; neither Conductive nor `examples/basic` uses styled-components).
  - On 2026-12-01 Cal chose a remote render cache in stages. The open branch
    `calummoore/remote-cache-feature-jkjb` builds it. Its stage 1 lets
    `build` and `publish` read and write the render store, which replaces
    the rule at `docs/protocol/mokly-render-store.md:15-17` and the decision
    at `:28-30`. Its stage 2 adds a cache exchange through which
    `mokly publish` fetches stored documents from a receiver, such as Mokly
    Cloud, before it renders. A command hands each rendered document to the
    store writer as an offer, and the writer can drop an offer.
- **Measured evidence:** Measured on 2026-12-03 on a 4 vCPU, 7.9 GB
  computer, one build at a time, each in a systemd user unit with
  `MemoryMax=6800M` and `MemorySwapMax=1500M` and a fresh `XDG_CACHE_HOME`.
  - Setup: Mokly `main` at `56c586ed0` with a research patch that dumps
    every key part of both sides and adds the route and the source root to
    each `render.fragment` timing span. The patch changes no key and no
    output. Branch `calummoore/research-key-dump-u6oz` holds the patch, and
    the probe and the analysis scripts under `research/skip-base-renders/`.
    It never merges. Release 0.25.1 (`299a98e11`) and `56c586ed0` differ in
    no Rust file of the key code. Their Mokly package code differs only in
    the seven render files of #674, under `packages/mokly/src/sidecar` and
    `packages/mokly/src/authoring`. So 0.25.1 computes the same keys.
  - Input: Conductive pull request #709, head `fa86dd8b1`, base
    `9d94cdcc`, command
    `mokly build --config mokly.config.json --base 9d94cdcc --debug-timings`.
    Run 1 dumped the keys. Run 2 also recorded the route of each render and
    ran the probe below. The base used dependency tier 1, the working
    `node_modules`.
  - Key comparison: 4,140 of 6,868 routes have equal document keys on both
    sides. 2,728 routes differ only in the render input keys of their
    definitions. The configuration key, routing key, entry source, entry
    JSON, public inputs, and stylesheet keys are equal for every route. The
    shared environment digest, the renderer closure of 457 modules, and the
    bindings are equal on both sides.
  - Only 6 module records differ: `docs/mockups/src/components/chat/workspaceLinks.ts`,
    `src/markdown/web-links.ts`, and `src/shared/previews.ts`, which #709
    changes, and `src/shared/preview-launch.ts`,
    `src/shell/workspace/app-page.ts`, and
    `src/shell/workspace/tools/tool-address.ts`, which only the head
    imports. 269 of 664 entry modules reach them, and 395 keep equal keys.
    So no key moves for a checkout path, a commit id, or a generation.
  - Sidecar renders of run 2, by phase and side, with the key class of each
    route: 29,454 in total (run 1: 29,179).
    - Head capture: 6,868 head renders.
    - Early base renders in the base tree: 2,053 equal-key and 2,698
      moved-key base renders.
    - Base capture: 2,226 equal-key and 197 moved-key base renders.
    - `review.compare-views`: 1,579 equal-key and 1,749 moved-key base
      renders, and 2,106 head renders, all of moved-key views. The head read
      of an equal-key view hit the render cache under the base's key.
    - `output.stage`: 5,882 head renders of the page writes, and 1,990
      equal-key and 2,106 moved-key base renders from the base usage read of
      `crates/mokly-compare/src/projection_inputs.rs`.
    - Totals: 14,856 head renders, 7,848 equal-key base renders, and 6,750
      moved-key base renders. Each capture keeps 986 views and drops 5,882.
  - Since the captures keep packed views (`PackedView` in
    `crates/mokly-graph/src/packed_view.rs`), a cold build with the same
    command on 2026-12-03 kept 6,651 views per side and dropped 217. It
    rendered 14,371 times: 6,868 in the head capture, 7,115 in the base
    capture, 236 in `review.compare-views`, and 152 in `output.stage`.
  - Render time: the `render.fragment` spans of run 2 sum to 1,117 s of
    waits. The 6,269 renders that option B removes hold about 237 s of them,
    by the means of run 2: 45.4 ms per early render, 30.8 ms per base capture
    render, and 37.9 ms per `output.stage` render. Guess: about 60 s of wall
    time on that computer with four sidecars. Nobody measured the E2B
    template.
  - Base keys are known before the base capture starts: in run 1 at 249.1 s,
    and the base capture started at 249.8 s. Base preparation took 60 s from
    the start of the base tree, and head preparation 22 s. Both exist today.
  - Equal key with unequal bytes: 0 cases. On #709 all 4,140 equal-key views
    and all 2,728 moved-key views are byte-equal. `examples/basic` with
    `--base HEAD` gave 720 of 720 equal keys and equal bytes. With two edited
    components, `examples/basic` gave 196 equal-key views with equal bytes
    and none with unequal bytes, 462 moved-key views with equal bytes, and
    52 differing views. Its 10 other routes, Markdown documents and pages
    without a view record in the entry details, were byte-equal by the facts
    of the comparison, and 9 of them have equal keys. This checks document
    bytes only. On #709 the comparison found no changed resource.
  - Checkout location: base renders from the extraction directory gave the
    same bytes as head renders for all 6,868 #709 views and all 720 example
    views.
  - Determinism: five `examples/basic` builds gave the same 1,296 files: a
    repeat, `--sidecars 1`, `TZ=Pacific/Auckland`, and `LANG=de_DE.UTF-8`.
    A head-only #709 build with that time zone and locale gave the same
    7,504 generated files as run 2.
  - A `NODE_OPTIONS=--require` probe in all 10 sidecar processes of run 2:
    consumer code calls `Number#toLocaleString` about 102,000 times, mostly
    with the explicit locale `en`, `String#localeCompare` 938 times, and
    `Intl` constructors 71 times. It reads the process time zone at one
    site. It makes no `Date.now`, `new Date()`, `Math.random`, crypto
    random, or file read call.
  - Coverage in Conductive, from its last 150 merged pull requests: 26 add,
    delete, or rename an entry file, which moves every JavaScript key, as
    `plans/follow-ups/entry-changes-move-every-javascript-key.md` says. 16
    touch `package.json`, the lockfile, the renderer, or the configuration.
    63 touch no head-bundle module, no mockup file, and no manifest, so every
    key would stay equal. That count ignores public assets.
  - An earlier report said that no #709 route has equal keys. It inferred
    that from a missing render-cache hit in a scratch patch of the snapshot
    writer on core `08d1344de`, and it compared no keys. No key-related file
    changed between that core's base `41d89192c` and `56c586ed0`.
- **Problem:** The build reuses an equal-key composition only while the
  bounded render cache still holds it. Before #680, the base side rendered
  the 4,140 equal-key views of #709 a total of 7,848 times. #680 skips its
  1,990 equal-key base reads in the projection. The base tree and comparison
  still render equal-key views.
- **Impact if no action:** Before #680, the equal-key base renders were
  about a quarter of all renders on #709. The base tree and comparison
  accounted for 5,858 of these base renders.
- **Root question:** How should a pull request build avoid the base renders of
  views whose composition it can prove equal to the head?
- **Options:**
  - **A.** Change nothing in the comparison, and let the render store serve
    equal-key base views. This needs the store in `build` and `publish`,
    which stage 1 of the open branch adds, and the side-independent store
    identity of `plans/follow-ups/side-specific-render-store-identity.md`.
    Within one command, each skipped render becomes a disk read and a decode,
    and each offer that the store writer drops still renders. With stage 2,
    a pull request's base side can also fetch the documents that the
    default-branch build rendered for its base commit. That covers moved-key
    views too, up to all 14,598 base renders of #709. Guess: only when the
    receiver holds the documents of that commit for the same Mokly version.
    It changes the render store pages of that branch. Effort: Medium.
  - **B.** Substitute the composition by key in `build` and `publish`. When a
    route's base key equals its head key, the base takes the head
    composition and never renders it: no early render and no base capture
    render. The base still walks the closure on its own tree, reads its
    resources, adds its closure warnings, and runs its link checks. A link
    to an equal-key destination uses the head anchors. Other destinations
    render on the base anyway. The comparison reads the head document
    anyway, so this base work moves there, as the equal-identity path does
    today. The projection reuses the head usage. Moved-key views render as
    today, and Serve keeps its rules. In the #709 measurement before #680,
    this would remove 4,279 base-tree renders and move 1,579 comparison
    renders to the head side. #680 already skips the projection reads
    that caused the other 1,990 equal-key renders. A difference of an
    unsupported input stays hidden, as the render cache already allows
    today. It changes
    `docs/protocol/mokly-comparison.md` (Sides),
    `docs/protocol/mokly-comparison-serving.md` (line 185, "renders both
    sides"), `docs/protocol/mokly-comparison-capture.md`,
    `docs/protocol/mokly-base-preparation.md` (early renders),
    `docs/protocol/mokly-runtime.md` (render graph and cache), and
    `docs/protocol/mokly-review-timings.md` (a count of substituted views).
    Effort: Large.
  - **C.** B plus a sampled byte check. The build renders a fixed set of
    equal-key base views anyway, past the render cache, and compares the
    bytes. One mismatch turns substitution off for the build and prints a
    warning. It catches systematic leaks, such as a path or a module-order
    counter in the output, for a few renders. With `--strict` the warning
    fails the build (`docs/protocol/mokly-runtime.md:103`), so it is a new
    build failure. It changes the pages of B and
    `docs/protocol/mokly-build-warnings.md`. Effort: Large.
  - **D.** Share sidecar fragments by fragment key. The fragment key holds no
    routing records, and the cache already shares fragments across the sides
    (`crates/mokly-graph/src/fragments.rs:15-18`). The base skips the
    sidecar render of a view whose fragment keys equal the head's and
    composes its own document from the head fragment, with its own routes,
    closure, and checks. So every base fact is right by construction, and it
    also covers the pull requests of
    `plans/follow-ups/entry-changes-move-every-javascript-key.md`. It keeps
    the base composition, which took 6.2 ms per document on #709 as
    `plans/follow-ups/core-document-composition-cost.md` measured. It needs
    the head fragment when the base composes. At base capture time most head
    fragments have left the cache, so these compositions move to the
    comparison (guess). It changes the pages of B. Effort: Large.
  - **E.** Prove from the Git diff. The build lists the files that differ
    between the base and the head, including uncommitted and untracked
    working-tree inputs. A view whose recorded head input set holds no
    changed file takes the head composition: closure modules, resolution
    candidates and directory membership, stylesheet and public inputs, the
    closure files that the head render observed, catalogue and routing
    records, configuration, and dependency manifests. When every view is
    proven, the build also skips the base preparation, 60 s in run 1. On #709
    the render gain equals B, and the preparation gain applies only to pull
    requests that touch no catalogue input. A missing input in the recorded
    set gives wrong Changes. Proven view reuse rejected edited-file lists as
    proofs (`docs/protocol/mokly-changes-serving.md:98-100`), so E reverses
    that decision. It changes the pages of B and
    `docs/protocol/mokly-changes-serving.md`,
    `docs/protocol/mokly-base-preparation.md`, `docs/protocol/mokly-git.md`,
    and `docs/protocol/mokly-base-dependencies.md`. Effort: Large.
- **Left out:**
  - A base snapshot written by default-branch builds: Cal rejected it on
    2026-12-01, because it saves nothing on the head, and a snapshot key that
    misses one base input gives wrong Changes.
  - Finer static keys for the 2,728 moved-key views: their closures really
    contain changed modules, and only a render can show that the change does
    not reach the output.
  - A larger capture bound: it fails the goal, because it keeps the 4,279
    base-tree renders of the 4,140 equal-key views. The E2B template keeps
    8 GiB, and Cal decided on 2026-12-02 not to enlarge it.
  - Keeping the head documents of equal-key views until the base reads them:
    it fails the goal on the 8 GiB template, because it needs about 1.1 GB
    (guess: 4,140 views at about 272 KB of capture charge each).
  - Reading each base view directly after its head view: it breaks the
    stage-order decision of `docs/protocol/mokly-comparison-capture.md:11-15`,
    and it still depends on the bounded cache.
- **Wider fix:** B. It makes the existing key sharing hold in every phase, not
  only while the cache holds the composition.
- **Previous examples:** #671 skips snapshot renders that the comparison proved
  equal (the document loop of `write_before`,
  `crates/mokly-static/src/comparison_files.rs:74-97`). Serve's proven
  view reuse (`docs/protocol/mokly-changes-serving.md:78-110`).
- **Related:**
  - `plans/follow-ups/side-specific-render-store-identity.md`: option A here
    needs its fix.
  - `plans/follow-ups/entry-changes-move-every-javascript-key.md`: it waits
    for the answer here. On a pull request that adds, removes, or renames an
    entry, options A, B, C, and E gain nothing, and D covers it by itself.
  - `plans/follow-ups/input-changes-from-view-comparison.md`: the same base
    usage read of `crates/mokly-compare/src/projection_inputs.rs:47`. Since
    #680 this read skips same-document views, including the equal-key
    views on #709. Its option B removes the remaining reads. This item's
    count of 1,990 equal-key renders in `output.stage` predates #680.
    Neither item waits for the other.
  - `plans/follow-ups/unchanged-uncaptured-views-render-base.md`: another
    proof for the base renders of the comparison. Its byte identity covers
    moved-key views with equal output, which no key proof covers, but it
    keeps the first base render of each view. Neither item waits for the
    other.
  - `plans/follow-ups/early-base-capture-evicted-results.md`: B starts no
    early render for an equal-key view, so fewer early results can leave the
    cache. Neither item waits for the other.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the head
    re-renders of the comparison and the page writes, 7,988 on #709, stay
    under options B to E. Under option A with the store choice, a view whose
    offer reaches the store is read back instead.
  - `plans/follow-ups/fallback-keys-checkout-folder.md`: a view on the
    whole-bundle fallback key never matches across sides, so options A to D
    never substitute it. Option E does not use keys.
  - `plans/follow-ups/jsconfig-resolution-input.md`: the `jsconfig.json` and
    `extends` files that no key covers are one of the hidden differences of
    B, C, and D.
  - `plans/follow-ups/core-document-composition-cost.md`: it measured the
    composition time that option D keeps on the base side.
  - `plans/follow-ups/storybook-merge-small-costs.md`: the same base renders.
    It sums its per-render sidecar costs over the renders of a #709 build,
    the early base renders included, so an option here that removes base
    renders lowers those totals. Neither item waits for the other.
- **Recommendation:** Two recommendations, for the user to choose between:
  - The performance orchestrator: A, together with the open choice that the
    render store keeps every document that a command writes. If the user
    rejects that choice, B. Reason: `docs/protocol/mokly-render-store.md:56-57`
    already lets the two sides share a stored document for equal keys, so,
    with the store in `build` and `publish` from stage 1 of the open branch,
    A needs only the side-specific identity fix and adds no new comparison
    requirement. That choice alone already brings #709 to about one render
    per view and side.
  - The research workspace: B. Reason: it removes the largest proven base
    work on every machine without a store, it keeps every closure fact per
    side, and the contracts already share equal-key compositions. D best
    protects correctness by construction and covers more pull requests, at
    the cost of the base composition.
- **Action:** ask the user, because B changes the base-side requirements of six
  protocol pages, A waits for an open choice about the render store, and the
  options trade render gain against hidden differences of unsupported inputs.
