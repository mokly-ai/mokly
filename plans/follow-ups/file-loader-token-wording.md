# Asset flag comments name only the default loader

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-23, from the branch
  `conductor/storybook-support-c-imported-assets`, track C of the Storybook
  support plan: review finding 10 of round 3. Narrowed on 2026-12-01 to the
  corrections of code comments, from the branch
  `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of
  `plans/storybook-support.md`, finding 453. That branch applied the guide
  part of option D below as option C of finding 453.
- **Location:** `crates/mokly-sidecar/src/results.rs:32`,
  `crates/mokly-catalogue/src/render_sources.rs:34`,
  `crates/mokly-graph/src/delivery_inputs.rs:19`,
  `crates/mokly-render/src/imported_assets.rs:1`,
  `packages/mokly/src/generated/sidecar/Module.ts:9-11`, and
  `plans/follow-ups/attributed-import-module-names.md:23-25`.
- **Reason:** The two fix rounds of the branch that found it were used, and the guides that authors read are correct since 2026-12-01.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Asset token:** the string that an asset import gives to component code.
    Mokly replaces it with a document-relative URL in each document, under
    `docs/protocol/mokly-imported-assets.md`, section "Asset Tokens".
  - **`importedAsset`:** the flag of the module record that marks a module
    whose import gives an asset token.
- **Background:**
  - Since 2026-11-23, a configured `file` loader gives the same asset import
    as the default for images, fonts, and media, and also for `.txt`. The
    section "Asset Tokens" of `docs/protocol/mokly-imported-assets.md` states
    this correctly.
  - The esbuild path sets `importedAsset` for a default asset import and for
    a `file` loader import, at `packages/mokly/src/sidecar/bundle-recipe.ts:95-108`.
    The Vite path sets it for each Vite asset module, at
    `packages/mokly/src/sidecar/vite-graph.ts:160-167`.
  - On 2026-12-01, commit `8205845b3` applied the guide part of option D. The
    section "Loader choices" of `docs/guides/authoring/styles.md` is now the
    one home of the loader details. It calls the value of a `file` loader
    import an asset token, and it no longer says that a configured loader
    overrides asset delivery for `file`. The configuration guide links to
    that section.
  - The sidecar README now names the flag `importedAsset`, with no loader.
- **Problem:**
  - Four Rust doc comments describe the flag as the default loader only:
    - `crates/mokly-sidecar/src/results.rs:32`: "This module used the
      asset-default loader."
    - `crates/mokly-catalogue/src/render_sources.rs:34`: "Logical module
      paths that used the asset-default loader."
    - `crates/mokly-graph/src/delivery_inputs.rs:19`: "One asset-default
      import with its captured source and deterministic importer."
    - `crates/mokly-render/src/imported_assets.rs:1`: "Project asset-default
      loads into the selected side's delivery inputs."
  - The generated `packages/mokly/src/generated/sidecar/Module.ts:9-11`
    copies the first comment.
  - [attributed-import-module-names.md](attributed-import-module-names.md)
    defines an asset import as one that gives the component a URL. The value
    is an asset token.
- **Impact if no action:** Maintainers can miss that `file` loader imports
  and Vite asset imports set the flag too, and they can take the token for a
  URL.
- **Root question:** How can every comment and item describe a `file` loader
  import as the same asset import as a default import?
- **Options:**
  - **A.** Correct both guides and the flag comment, and regenerate
    `Module.ts`. The guide part landed on 2026-12-01. Effort: Small.
  - **B.** Explain the difference once in the styles guide and link to it
    from the config guide, and correct the flag comment. The guide part
    landed on 2026-12-01. Effort: Small.
  - **C.** A, and also the three other Rust doc comments, the sidecar README,
    the "overrides" sentence, and the follow-up items. The guide parts and the
    README are done. Effort: Small.
  - **D.** B, with the corrections of C. The guide part of D landed on
    2026-12-01. The rest of D:
    - Describe the flag in each of the four comments as a module whose
      import gives an asset token, whatever loader or compiler gave it.
    - Regenerate `Module.ts` from `results.rs`.
    - Define an asset import in `attributed-import-module-names.md` as one
      that gives the component an asset token.
    - Effort: Small.
- **Left out:** Change the runtime value: one value cannot be a correct
  relative URL for documents at different depths. Rename `importedAsset`:
  the name already matches the protocol term.
- **Wider fix:** None. The `documentation` skill already requires one home
  for each fact and docs that match the code.
- **Previous examples:** None found.
- **Related:**
  - [attributed-import-module-names.md](attributed-import-module-names.md):
    D corrects the definition of an asset import in that item. Neither item
    waits for the other.
  - [vite-txt-asset-delivery.md](vite-txt-asset-delivery.md): its option D
    gives a `.txt` import under the Vite adapter an asset token, so the same
    flag would mark those modules. A comment that names the token, not the
    loader, stays correct. Neither item waits for the other.
- **Recommendation:** D. Each fact then lives in one place, and every stale
  description of this cause is corrected.
- **Action:** fix after merge, apply D, because the two fix rounds of the
  branch that found it were used.
