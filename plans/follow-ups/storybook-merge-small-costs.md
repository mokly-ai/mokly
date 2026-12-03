# Small costs that the Storybook merge added

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch `calummoore/conductive-recover-the-storybook-merge-s-7o3q`.
- **Location:** `crates/mokly-sidecar/src/wire.rs:202-210` and
  `crates/mokly-model/src/bounded_json.rs:8-19`;
  `crates/mokly-graph/src/asset_tokens.rs:20-60` with its caller at
  `crates/mokly-graph/src/rendering.rs:133`;
  `packages/mokly/src/sidecar/render-usage.ts:6-46`;
  `packages/mokly/src/authoring/instance-names.ts:3-59`.
- **Reason:** Each cost is under 1 s of CPU in a whole local build of the
  Conductive catalogue, and each fix needs its own byte proof, so they wait
  for a separate change.

- **Terms:**
  - **Core:** the Rust `mokly` binary, which composes, checks, and writes the
    documents of a catalogue.
  - **Sidecar:** a Node process under `packages/mokly/src/sidecar` that
    bundles and renders the JavaScript entries for the core.
  - **Sidecar reply:** the JSON answer of a sidecar to one core request.
    `decode` in `wire.rs` turns only a successful reply of a call with a
    typed result, such as a render, into that result.
  - **Asset token:** a `mokly-asset:[` placeholder that the sidecar writes for
    a JavaScript import of an image, a font, or a media file. The core
    replaces it with a delivered path in each composed document.
  - **Instance order:** the position of a component instance among the
    instances of one owner scope, which `instancePlacement` in
    `packages/mokly/src/authoring/usage.ts:40-46` takes from a counter.
- **Background:**
  - #664 (`e7631becf`, Storybook projects and the Vite adapter) added work on
    every successful sidecar reply that `decode` reads, every composed
    document, and every render, also for a catalogue without Storybook or
    Vite. The branch above removed the larger costs of #664 on the Conductive
    pull request #709 catalogue, whose build took 296 s on E2B before #664.
  - Decode scope: `decode_result` in `crates/mokly-sidecar/src/wire.rs`
    returns the error of a failure reply from `payload`, before any decode.
    Of the 17 sidecar calls, 10 have a typed result and run `decode` on a
    successful reply: `Hello`, `ReadStorybook`, `Bundle`, `Describe`,
    `RenderScreen`, `RenderComponent`, `RenderStory`, `RenderPage`,
    `ProcessCss`, and `TransformViteCss`. The other 7 answer with
    `MethodResult::Empty` and skip `decode`: `CssModules`,
    `RestoreGeneration`, `Bindings`, `PrepareContext`, `DisposeContext`,
    `Dispose`, and `Shutdown`.
  - Sidecar count: `main` in `crates/mokly-cli/src/entry.rs` sets
    `Environment.cores` from `std::thread::available_parallelism()`, the
    number of logical CPUs that the process can use. On Linux that number
    applies the CPU affinity mask and the cgroup CPU quota of the process.
    `validate` in `crates/mokly-cli/src/options.rs` uses it as the default
    sidecar limit when neither `--sidecars` nor `MOKLY_SIDECARS` sets an exact
    size. The section "Lifecycle" of `docs/protocol/mokly-sidecar.md` calls
    that limit the machine's core count.
  - Under the section "Default Admission" of
    `docs/protocol/mokly-sidecar-memory.md`, a default pool starts its first
    sidecar at once. It starts a sidecar in each further slot only when the
    memory estimate covers a 1 GiB budget for that sidecar, the unused budget
    of each other sidecar, the budgets of live claims, and 1 GiB of spare
    memory. An exact size skips that check. A request for another source root
    replaces a sidecar, so a build can run more sidecar processes than slots.
  - Read path of each side, under `docs/protocol/mokly-comparison-capture.md`:
    the capture of a side reads each view once, at its turn in route order.
    The view renders unless the render cache holds a document with its key.
    Both sides share the render cache entries of equal document keys, under
    the section "Render Graph And Cache" of `docs/protocol/mokly-runtime.md`,
    so a base view can take a head document. The render cache has a bound of
    256 MiB, and each of its two tiers evicts in its own access order.
  - Early base renders: as soon as base preparation knows its document keys,
    it lists each view whose key the render cache lacks and renders those
    views early, under the section "Shared Render Runtime" of
    `docs/protocol/mokly-base-preparation.md`. `BaseRenderAdmission::admit` in
    `crates/mokly-cli/src/base_render_admission.rs` starts them through
    `prefetch_comparison`, which runs `start` in
    `crates/mokly-graph/src/session_prefetch.rs`. The base capture takes each
    early result at the turn of its view, and it waits for an early render
    that still runs. When the render cache no longer holds a result at that
    turn, for example an early result that it evicted, the capture renders
    the view again. The head side has no early renders.
  - A later read of a view that the capture kept restores it without a
    render, in `comparison_document` of
    `crates/mokly-compare/src/capture_generation.rs`. A view that the capture
    did not keep, or that fails to restore, comes from the source of its
    side, which renders it again unless the render cache holds it. `build`
    and `publish` neither read nor write the render store, under the section
    "Stored Documents" of `docs/protocol/mokly-render-store.md`. So a side
    can make more renders than it has views.
  - The timed build: a local build of the catalogue of pull request #709 of
    `Firna-AI/conductive`, at its head `fa86dd8b1`, with `main` at
    `e7631becf`. It ran
    `mokly build --config mokly.config.json --base 9d94cdcc --debug-timings`
    with no earlier output and an empty cache directory, on a machine with 4
    logical CPUs on 4 cores and 7.75 GiB of memory, so its default sidecar
    limit was 4. `--debug-timings` writes the `[mokly:timing]` JSON records
    that give the counts below. The core profile came from
    `perf record -F 999` attached to the core process.
  - That build ran 9 sidecar processes, at most 3 alive at a time, and 14,309
    sidecar renders: 8,042 screens and 6,267 components. The catalogue has
    6,868 views, and the capture of each side kept 6,651 of them.
  - On #709 the base side made about as many renders as the head side. In
    the timed build, the 3 sidecars that started for the head made 6,868
    renders, all in the head capture. The 3 that replaced them for the base
    made 7,173 for the 6,868 views: 4,736 early renders, 2,388 renders in the
    base capture, and 49 after it. 3 later sidecars made 268 renders after
    both captures. During the base capture, the render cache counted 810 hits
    and 15,960 misses.
  - The replay profiles: in another local build of #709 with Changes, with
    `main` at `e7631becf`, one of the 4 head sidecars received a stream of
    1,733 renders, 994 screens and 739 components, about the mix of the timed
    build. On 2026-12-03 two replays of that stream ran at the same time under
    `node --cpu-prof`, one with the sidecar of `main` at `e7631becf` and one
    with an earlier sidecar of the branch above. Both sidecars have the same
    `render-usage.ts` and `instance-names.ts`. Each CPU profile covers all
    1,733 renders. The replay's own CPU timer skips the first 100 renders, but
    the profile does not.
  - A byte proof builds the catalogue with the change and with `main`, each
    from an empty cache, and compares the two output directories byte for
    byte, for example with `diff -r`. To build the checkout with a local
    Mokly, copy the built `dist` folder of `@mokly/mokly` into
    `node_modules/@mokly/mokly/dist` of the checkout, and the native binary
    into `node_modules/@mokly/native-linux-x64-gnu/bin/mokly`. Then set the
    `version` field of both `package.json` files to the output of that
    binary's `--version`, because the binary rejects a sidecar of another
    version.
  - For a sidecar change, a replay is a faster proof. Record the request
    stream of each sidecar of one build: run the native binary directly, with
    `MOKLY_PACKAGE_ROOT` and `MOKLY_VIEWER_DIST` set as the shim sets them,
    and with `MOKLY_NODE_EXECUTABLE` set to a wrapper. The wrapper runs the
    real Node binary with `exec` and copies the standard input of that
    process to a file. For each built sidecar, build a `Session` of
    `packages/mokly/src/sidecar/session.ts` with the package version. Read
    each stream with `frames` from `packages/mokly/src/sidecar/transport.ts`,
    and send each request to that `Session`. Compare a hash of each reply.
    The replay must map the generation id of the recorded stream to the id
    that its own `bundle` call returns.
- **Problem:**
  - Reply decoding: #664 changed `serde_json::from_str` to
    `bounded_json::from_slice`. `from_slice` checks UTF-8 again for every
    string of every reply that `decode` reads, and `from_str` does not. In a
    flat CPU profile of the core during the timed build, 220,000 samples at
    999 Hz, `core::str::converts::from_utf8` took 0.14%, about 0.3 s of the
    whole build. Other callers share that symbol, so 0.3 s is an upper bound.
  - Asset tokens: `asset_tokens::rewrite` searches each attribute value, each
    text node, and the attributed CSS of every composed document for the
    token prefix, also when the generation has no imported asset.
    `rewrite` and `replacements` took 0.08% of the same samples, about 0.2 s
    of the whole build. The profile does not split that share between the
    walk of `rewrite` and the string search of `replacements`.
  - Rendered usage: `renderedUsage` filters the instance and slot records and
    runs `compactOrders`, with one `JSON.stringify` per instance and one sort
    per scope, on every render. In the two replay profiles, `renderedUsage`
    took 0.095 s and 0.104 s in total, and `compactOrders` took 0.049 s and
    0.050 s of it. For each 1,000 renders, `renderedUsage` takes about 0.06 s,
    and `compactOrders` about 0.03 s of it. For the 14,309 renders of the
    timed build, that gives about 0.8 s, of which `compactOrders` takes about
    0.4 s, summed over all sidecars.
  - Instance names: `normalizeName` runs an NFD normalization and three
    regular expressions for the key of each component instance without a
    `moklyInstance` name in `resolveWrapperInstanceId`, and for the key and
    the naming props of each story use in `resolveInstanceId`, on every
    render. It returns at once for a value that is not a string or a finite
    number. It took 0.004 s and 0.003 s in the two replay profiles, about
    0.002 s for each 1,000 renders. For the timed build, that gives about
    0.03 s.
- **Impact if no action:** A build like the timed build keeps up to about
  0.5 s of core CPU and under 0.9 s of sidecar CPU, summed over all sidecars,
  for these costs.
- **Root question:** How can the core and the sidecars drop these per-reply,
  per-document, and per-render costs without changing any output byte?
- **Options:**
  - **A.** Three exact changes:
    - Add a `from_str` variant to `bounded_json` that keeps both fallbacks of
      `decode`: the second decode without the recursion limit when
      `within_depth` passes at 256 levels, and the decode through `Value`.
    - Search for asset tokens inside a walk that already visits every node of
      the final tree in `validate` at
      `crates/mokly-graph/src/rendering.rs:109-150`, such as
      `url_safety::validate` in `crates/mokly-html/src/url_safety.rs:11-28`.
      That walk reads only `href` and `src` today, so it must also read every
      other attribute value, each text node, and the attributed CSS. It is in
      `mokly-html` and takes `&[Node]`, so the token code of `mokly-graph`
      needs a visitor or a move into `mokly-html` to run inside it. The
      replacement must stay before the URL policy check, as
      `docs/protocol/mokly-imported-assets.md:130-133` requires. The walk must
      keep three rules of `rewrite`: it collects the URLs that it writes into
      a `srcdoc` document (`collect_embedded`), it then checks the asset base
      of the whole document with its first base href (`asset_base::validate`
      and `first_base_href`), and it keeps a token in an HTML comment, as the
      section "Asset URLs In Documents" of
      `docs/protocol/mokly-imported-assets.md` requires. A keeps the string
      search, so it removes only the separate walk.
    - Skip the filter and `compactOrders` in `renderedUsage` when every
      instance and slot region reached the output and the orders of each
      scope are already dense from 0. A dense check is needed, because a
      render error inside a Suspense boundary can leave an order gap while
      every recorded region is kept. An instance draft holds `owner` and
      `slotKey` but no scope key, so a check that groups the drafts by scope
      repeats the `JSON.stringify(inputScope(…))` work of `compactOrders`.
      `instancePlacement` in `packages/mokly/src/authoring/usage.ts` already
      computes that key when it takes an order. No run counted how many #709
      renders meet the condition.
    - Effort: Medium.
  - **B.** A, and a memo of `normalizeName` results for the whole sidecar
    process. The function is pure, but a memo keeps state across renders,
    which `plans/follow-ups/sidecar-render-memos.md` holds open for a
    decision of the user. The memo can save at most the 0.03 s that
    `normalizeName` gives for the timed build. Effort: Medium.
  - **C.** A, and skip the asset token search when the generation has no
    imported asset. `docs/protocol/mokly-imported-assets.md:141-150` makes
    the replacement independent of the assets of the generation, because a
    document key would otherwise hold the asset list and one new import
    would render every view again. C changes that decision. Effort: Medium.
  - **D.** Change nothing. Effort: Small.
- **Left out:** A faster marker token scan in
  `packages/mokly/src/sidecar/marker-tokens.ts`: in the same two replay
  profiles, an `indexOf` loop measured the same as the regular expression,
  0.27 s against 0.26 s, about 0.15 s for each 1,000 renders. A change of
  the renderer closure that `prepare_roots` adds to the `excluded` set of each
  stylesheet root, at `crates/mokly-render/src/bundle_style_roots.rs:56-60`,
  and that each stylesheet key formats again, such as `CachedStylesheets::key`
  at `crates/mokly-render/src/stylesheet_commit.rs:16-18` and `input` at
  `crates/mokly-graph/src/stylesheet_keys.rs:12-61`: it is outside the root
  question, because that cost comes once for each stylesheet root lookup, not
  for each reply, document, or render. No run measured it.
- **Wider fix:** None. These are costs, not a defect class.
- **Previous examples:** `plans/follow-ups/jsx-shim-per-element-work.md`
  records a per-element cost of the JSX shim.
- **Related:**
  - `plans/follow-ups/sidecar-render-memos.md`: option B waits for its
    answer.
  - `plans/follow-ups/sidecar-transport-rejects-lone-surrogates.md`: its
    option D changes the same `decode` function.
  - `plans/follow-ups/base-rules-read-final-tree.md`: it orders the same
    `validate` sequence that option A uses for the asset token search.
  - `plans/follow-ups/core-document-composition-cost.md`: the same core work
    for each document. Its profile of 2026-12-02 ran `main` at `4e81a03a1`,
    before #664, so it does not hold the two core costs here. Neither item
    waits for the other.
  - `plans/follow-ups/jsx-shim-per-element-work.md`: the same render path;
    both can land in one sidecar change.
  - `plans/follow-ups/public-reader-depth-limit.md`: a weak link, the same
    file. Its option D makes the 256-level limit of `bounded_json` the only
    depth limit of the public readers, and the `from_str` variant of option A
    here keeps that limit. Neither item waits for the other.
  - `plans/follow-ups/sidecar-limit-named-core-count.md`: the same code. That
    item records that the protocol, the `--sidecars` help, two doc comments,
    and two crate READMEs call the default sidecar limit the core count, while
    the code uses the logical CPUs that the process can use. The sidecar
    count here gives the count of the code and quotes the words of the section
    "Lifecycle", which options A to C there change. So the fix of that item
    also updates the sidecar count here. Neither item waits for the other.
  - `plans/follow-ups/default-sidecar-count.md`: a weak link, the same code.
    Its open decision changes the default sidecar limit that the sidecar count
    here gives. Neither item waits for the other.
  - `plans/follow-ups/equal-key-reads-miss-render-cache.md`: the same base
    renders. The view pass of `build` and `publish` renders each equal-key
    view once, so the earlier item on equal-key base renders is deleted. A
    render cache miss inside a slot still renders a view again, which raises
    the sidecar totals here. Neither item waits for the other.
  - `plans/follow-ups/early-base-capture-evicted-results.md`: the same read
    path. It records why the base capture renders a view again after the
    render cache evicted its early result. Neither item waits for the other.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: a weak link,
    the same read path. It records the second renders of the views that a
    capture drops, such as the renders after both captures here. Neither item
    waits for the other.
  - `plans/follow-ups/prepare-only-describe.md`: a weak link, the same code.
    Its options B to E change how `Response::decode_result` treats a
    `Describe` reply, and `decode_result` calls the `decode` that option A
    here changes. Neither item waits for the other.
  - `plans/follow-ups/encoded-marker-tokens.md`: a weak link, the same code.
    Its options change `checkMarkerTokens`, the scan that **Left out**
    measured. Neither item waits for the other.
  - `plans/follow-ups/closure-root-compiles-twice-in-batch.md`: a weak link,
    the same closure path. **Left out** here names the renderer closure that
    `prepare_roots` adds to each `excluded` set, and that item changes how
    the class-map pass compiles that closure. Neither item waits for the
    other.
- **Recommendation:** A. It reduces the reply decoding and the rendered usage
  costs with exact changes, removes the separate walk of the asset token
  search, and needs no decision. B adds only about 0.03 s for a decision.
- **Action:** fix after merge, apply A, because each cost is small and needs
  its own byte proof outside the branch that removed the larger costs.
