# Small costs that the Storybook merge added

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch `calummoore/conductive-recover-the-storybook-merge-s-7o3q`.
- **Location:** `crates/mokly-sidecar/src/wire.rs:202-210` and
  `crates/mokly-model/src/bounded_json.rs:8-19`;
  `crates/mokly-graph/src/asset_tokens.rs:20-60` with its caller at
  `crates/mokly-graph/src/rendering.rs:133`;
  `packages/mokly/src/sidecar/render-usage.ts:6-46`;
  `packages/mokly/src/authoring/instance-names.ts:3-59`.
- **Reason:** Each cost is under 0.5 s of CPU on a Conductive build, and each
  fix needs its own byte proof, so they wait for a separate change.

- **Terms:**
  - **Core:** the Rust `mokly` binary, which composes, checks, and writes the
    documents of a catalogue.
  - **Sidecar:** a Node process under `packages/mokly/src/sidecar` that
    bundles and renders the JavaScript entries for the core. A build runs
    one sidecar for each CPU, four on a four-CPU machine.
  - **Sidecar reply:** the JSON answer of a sidecar to one core request, such
    as the HTML of one render, which `decode` in `wire.rs` turns into a typed
    result.
  - **Asset token:** a `mokly-asset:[` placeholder that the sidecar writes for
    a JavaScript import of an image, a font, or a media file. The core
    replaces it with a delivered path in each composed document.
  - **Instance order:** the position of a component instance among the
    instances of one owner scope, which `instancePlacement` in
    `packages/mokly/src/authoring/usage.ts:40-46` takes from a counter.
- **Background:** #664 (`e7631becf`, Storybook projects and the Vite adapter)
  added work on every sidecar reply, every composed document, and every
  render, also for a catalogue without Storybook or Vite. A `mokly build`
  with Changes renders and composes each view on the head side and the base
  side. The branch above removed the larger costs of #664 on the Conductive
  pull request #709 catalogue, whose build took 296 s on E2B before #664.
- **Problem:**
  - Reply decoding: #664 changed `serde_json::from_str` to
    `bounded_json::from_slice`. `from_slice` checks UTF-8 again for every
    string of every reply, and `from_str` does not. In a flat CPU profile of
    the core during a whole local Conductive build, 220,000 samples at 999 Hz,
    `core::str::converts::from_utf8` took 0.14%, about 0.3 s. Other callers
    share that symbol, so 0.3 s is an upper bound.
  - Asset tokens: `asset_tokens::rewrite` searches each attribute value, each
    text node, and the attributed CSS of every composed document for the
    token prefix, also when the generation has no imported asset.
    `rewrite` and `replacements` took 0.08% of the same samples, about 0.2 s.
  - Rendered usage: `renderedUsage` filters the instance and slot records and
    runs `compactOrders`, with one `JSON.stringify` per instance and one sort
    per scope, on every render. `compactOrders` took 0.06 s in a CPU profile
    of 1,633 measured renders of one recorded 1,733-render head sidecar
    stream.
  - Instance names: `normalizeName` runs an NFD normalization and three
    regular expressions for the key of each keyed component instance in
    `resolveWrapperInstanceId`, and for the naming props of each story use in
    `resolveInstanceId`, on every render. It took under 0.1 s in the same
    profile.
- **Impact if no action:** About 0.5 s of core CPU and about 0.2 s of CPU on
  each sidecar stay on each Conductive build.
- **Root question:** How can the core and the sidecars drop these per-reply,
  per-document, and per-render costs without changing any output byte?
- **Options:**
  - **A.** Three exact changes:
    - Add a `from_str` variant to `bounded_json` that keeps both fallbacks of
      `decode`: the second decode without the recursion limit when
      `within_depth` passes at 256 levels, and the decode through `Value`.
    - Search for asset tokens in a walk that already reads every attribute
      and text after the final parse in `validate` at
      `crates/mokly-graph/src/rendering.rs:109-150`. The replacement must stay
      before the URL policy check, as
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
    decision of the user. Effort: Medium.
  - **C.** A, and skip the asset token search when the generation has no
    imported asset. `docs/protocol/mokly-imported-assets.md:141-150` makes
    the replacement independent of the assets of the generation, because a
    document key would otherwise hold the asset list and one new import
    would render every view again. C changes that decision. Effort: Medium.
  - **D.** Change nothing. Effort: Small.
- **Left out:** A faster marker token scan in
  `packages/mokly/src/sidecar/marker-tokens.ts`: an `indexOf` loop measured
  the same as the regular expression, 0.27 s against 0.26 s. The renderer
  closure in the `excluded` set of each stylesheet root, which every key
  format of `crates/mokly-render/src/bundle_style_roots.rs:55-59` processes:
  not measured, and it runs only once for each root lookup.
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
    for each document; these core numbers are part of its profile.
  - `plans/follow-ups/jsx-shim-per-element-work.md`: the same render path;
    both can land in one sidecar change.
- **Recommendation:** A. It removes the measured costs with exact changes and
  needs no decision.
- **Action:** fix after merge, apply A, because each cost is small and needs
  its own byte proof outside the branch that removed the larger costs.
