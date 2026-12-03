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
  - **Sidecar reply:** the JSON answer of a sidecar to one core request, such
    as the HTML of one render, which `decode` in `wire.rs` turns into a typed
    result.
  - **Asset token:** a `mokly-asset:[` placeholder that the sidecar writes for
    a JavaScript import of an image, a font, or a media file. The core
    replaces it with a delivered path in each composed document.
  - **Instance order:** the position of a component instance among the
    instances of one owner scope, which `instancePlacement` in
    `packages/mokly/src/authoring/usage.ts:40-46` takes from a counter.
- **Background:**
  - #664 (`e7631becf`, Storybook projects and the Vite adapter) added work on
    every sidecar reply, every composed document, and every render, also for
    a catalogue without Storybook or Vite. The branch above removed the
    larger costs of #664 on the Conductive pull request #709 catalogue, whose
    build took 296 s on E2B before #664.
  - Sidecar count: the default pool size is the core count of the machine,
    under the section "Lifecycle" of `docs/protocol/mokly-sidecar.md`. Under
    the section "Default Admission" of `docs/protocol/mokly-sidecar-memory.md`,
    a default pool starts its first sidecar at once. It starts a sidecar in
    each further slot only when the memory estimate covers a 1 GiB budget for
    that sidecar, the unused budget of each other sidecar, the budgets of live
    claims, and 1 GiB of spare memory. `--sidecars` or `MOKLY_SIDECARS` sets
    an exact size without that check. A request for another source root
    replaces a sidecar, so a build can run more sidecar processes than slots.
  - Base renders: both sides of Changes share the render cache entries of
    equal document keys, under the section "Render Graph And Cache" of
    `docs/protocol/mokly-runtime.md`. The render cache has a bound of
    256 MiB, and each of its two tiers evicts in its own access order. `build`
    and `publish` neither read nor write the render store, under the section
    "Stored Documents" of `docs/protocol/mokly-render-store.md`. So in a
    build, the base side renders a view unless the render cache still holds a
    head document with the same key.
  - The timed build: a local build of the catalogue of pull request #709 of
    `Firna-AI/conductive`, at its head `fa86dd8b1`, with `main` at
    `e7631becf`. It ran
    `mokly build --config mokly.config.json --base 9d94cdcc --debug-timings`
    with no earlier output and an empty cache directory, on a machine with 4
    cores and 7.75 GiB of memory. `--debug-timings` writes the
    `[mokly:timing]` JSON records that give the counts below. The core
    profile came from `perf record -F 999` attached to the core process.
  - That build ran 9 sidecar processes, at most 3 alive at a time, and 14,309
    sidecar renders: 8,042 screens and 6,267 components. The catalogue has
    6,868 views, and the capture of each side kept 6,651 of them.
  - On #709 the base side made about as many renders as the head side. In
    the timed build, the 3 sidecars that started for the head made 6,868
    renders, the 3 that replaced them for the base made 7,173, and 3 later
    sidecars made 268. During the base capture, the render cache counted 810
    hits and 15,960 misses.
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
    and send each request to that `Session`. Compare a hash of each reply. The replay must map the generation id of the recorded stream to
    the id that its own `bundle` call returns.
- **Problem:**
  - Reply decoding: #664 changed `serde_json::from_str` to
    `bounded_json::from_slice`. `from_slice` checks UTF-8 again for every
    string of every reply, and `from_str` does not. In a flat CPU profile of
    the core during the timed build, 220,000 samples at 999 Hz,
    `core::str::converts::from_utf8` took 0.14%, about 0.3 s of the whole
    build. Other callers share that symbol, so 0.3 s is an upper bound.
  - Asset tokens: `asset_tokens::rewrite` searches each attribute value, each
    text node, and the attributed CSS of every composed document for the
    token prefix, also when the generation has no imported asset.
    `rewrite` and `replacements` took 0.08% of the same samples, about 0.2 s
    of the whole build.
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
    number. It
    took 0.004 s and 0.003 s in the two replay profiles, about 0.002 s for
    each 1,000 renders. For the timed build, that gives about 0.03 s.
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
      other attribute value, each text node, and the attributed CSS. The
      replacement must stay before the URL policy check, as
      `docs/protocol/mokly-imported-assets.md:130-133` requires.
    - Skip the filter and `compactOrders` in `renderedUsage` when every
      instance and slot region reached the output and the orders of each
      scope are already dense from 0. A dense check is needed, because a
      render error inside a Suspense boundary can leave an order gap while
      every recorded region is kept.
      Effort: Medium.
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
  0.27 s against 0.26 s, about 0.15 s for each 1,000 renders. The renderer
  closure that `prepare_roots` adds to the `excluded` set of each stylesheet
  root, at `crates/mokly-render/src/bundle_style_roots.rs:56-60`, and that
  each stylesheet key formats again, such as `CachedStylesheets::key` at
  `crates/mokly-render/src/stylesheet_commit.rs:16-18` and `input` at
  `crates/mokly-graph/src/stylesheet_keys.rs:12-61`: not measured, and it runs
  only once for each root lookup.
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
- **Recommendation:** A. It reduces the three larger measured costs with exact
  changes and needs no decision, and B adds only about 0.03 s for a decision.
- **Action:** fix after merge, apply A, because each cost is small and needs
  its own byte proof outside the branch that removed the larger costs.
