# Vite adapter items hold stale facts and miss links

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/mokly-storybook-integration`, Milestone 38 review round 2 of
  `plans/storybook-support.md`. The check of new items of the `plans` skill on
  the items that the round rewrote found these problems, which the items held
  before that round. Three read-only checks of 2026-12-02 confirmed each one.
  Split by area on the same day from one item for all 16 items.
- **Location:** These Vite adapter items under `plans/follow-ups/`:
  `vite-tailwind-scan-scopes.md`, `vite-sass-outside-root-reads.md`,
  `vite-tailwind-source-edit-reload.md`, `vite-plugin-report-hook-order.md`,
  `vite-outside-env-directory.md`, `vite-static-build-input-evidence.md`,
  `vite-storybook-setup-file-reads.md`, `vite-base-env-dir-in-checkout.md`,
  `vite-env-fifo-candidate.md`, `vite-nested-css-url-escapes.md`,
  `vite-setup-read-time-evidence.md`, `vite-base-env-link-target-names.md`,
  `vite-replaced-settings-act-as-inputs.md`,
  `vite-replay-computed-imports.md`, `vite-setup-error-location.md`, and
  `worker-native-load-versions.md`. For the links, B also edits
  `vite-stylesheet-keys-copy-lookups.md`, `confined-postcss-inputs.md`,
  `workspace-import-resolution-record.md`,
  `unused-main-candidate-fails-reads.md`, `test-fixture-file-url-paths.md`,
  `evidence-metadata-fifo-open.md`, and `module-source-read-fifo-wait.md`.
- **Reason:** The problems were in these items before the second review round
  of the Storybook branch on 2026-12-01, and the orchestrator of that branch
  chose on 2026-12-02 to record them and keep that round to its own findings.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item that names a
    place in a file.
  - **Weak link:** a link between two items that share a file or a class but
    no fix. Neither item waits for the other.
- **Background:**
  - The fix round of the second review round of the Storybook branch
    re-anchored line pointers into protocol pages in 17 items, in commit
    `5d195856c`. Its check of new items found older problems in 16 of them,
    also wrong protocol pointers.
  - This item holds the nine of them whose names start with `vite-`, and seven
    more items with problems that the checks saw in passing.
    `base-sidecar-index-items-stale-facts.md` holds the other seven.
  - An arrow leads from a pointer, as the item writes it, to its target: a
    line at commit `5d195856c`, or of the working tree for a protocol page. A
    `.ts` file without a directory is under `packages/mokly/src/sidecar/`.
- **Problem:** These items hold 78 line pointers that miss their target, 15
  missing links between two items, and the content problems of the third list.
  Commits from 2026-11-21 to 2026-12-01 moved most targets, and a few pointers
  were wrong when written.
  - Pointers that miss their target, by item:
    - `vite-tailwind-scan-scopes.md`: `vite-plugin-inputs.ts:83` → `:139-141`,
      the `report` closure. `:107` → `:159-161`, the `addWatchFile` wrapper.
      `:119` → `:172-185`, `reportFile`. `vite-urls.ts:27` → `:29`,
      `viteFile`, and `:37` → `:39`. `vite-setup.ts:111` → `:134`,
      `watch: null`. `vite-invalidation.ts:90` → `:126-139`.
      `vite-postcss-lookup.ts:114` → `:122-161`, `installHooks`.
      `docs/guides/authoring/vite.md:92` → `:199-201`, and `:144` → `:221`,
      "Development changes". `postcss_inventory.rs:139` →
      `crates/mokly-render/src/postcss_inventory.rs:142-152`.
      `input_stamp.rs:167` → `crates/mokly-render/src/input_stamp.rs:188-190`.
      `crates/mokly-watch/src/plan.rs:94` →
      `crates/mokly-watch/src/plan/setup.rs:74-81`. `bundle_styles.rs:83` →
      `crates/mokly-render/src/bundle_style_roots.rs:51-54` and line 89.
    - `vite-sass-outside-root-reads.md`: `vite-css-hooks.ts:56` → `:57-72`,
      the stylesheet resolver, and `:89` → `:95-97`, the `this.addWatchFile`
      override. `vite-plugin-inputs.ts:20` → `:139-158`, the classification,
      and `:30` → `:172-185`, `reportFile`. `vite-css-transform.ts:92` →
      `:98-101`. `tests/sidecar_vite_plugin_inputs.test.ts:65` → `:186`.
      `docs/guides/authoring/vite.md:92` → `:199-207`.
      `docs/protocol/mokly-vite-adapter.md:158` → `:134-136`
      ([Module Graph](../../docs/protocol/mokly-vite-adapter.md#module-graph):
      "Files outside the source root and the ..."), the confinement
      rule of "Module Graph", and `:109` → `:82-83`
      ([The Vite Server](../../docs/protocol/mokly-vite-adapter.md#the-vite-server):
      "The plugins of each setup keep the ..."), the trust rule of "The
      Vite Server".
    - `vite-tailwind-source-edit-reload.md`: `vite-context.ts:113` → `:177`,
      the dispose on `stylesheetDependenciesChanged`, with the fresh worker at
      line 172. `tests/sidecar_vite_incremental.test.ts:121` → `:126`, with
      its checks at 156-160. `vite-css-transform.ts:89` → `:91-92`.
      `docs/protocol/mokly-vite-adapter.md:109` → `:81`
      ([The Vite Server](../../docs/protocol/mokly-vite-adapter.md#the-vite-server):
      "Each sidecar process runs one Vite server ...").
    - `vite-plugin-report-hook-order.md`: `vite-plugin.ts:129` now falls in
      the `resolveId` of `mokly-first`. The `load` of `mokly` is at `:166` and
      records no reports. `:167` → `:155`, its `transform`. The report hooks
      are at `vite-plugin-inputs.ts:53-77`, spread at `vite-plugin.ts:83`.
      `vite-css-transform.ts:92` → `:94-123`. `vite-setup.ts:110` → `:67-72`,
      put first at 139-144, and `:119` → `:147-160`, `vite.resolveConfig`, and
      `:161`, `vite.createServer`. `vite-css-hooks.ts:89` → `:111-114`, the
      `finally`.
    - `vite-outside-env-directory.md`: `vite-working-env.ts:65` → `:93-94`,
      and `:91` → `:114-142`, `ViteEnv.snapshot`. `module-paths.ts:134` →
      `:129-131`. `vite-context.ts:106` → `:166-171`. `vite-setup.ts:70` →
      `:84`. `docs/guides/authoring/vite.md:45` → `:65-66`.
      `tests/fixtures/vite_env_changes.ts:110` is an inside link target, and
      the outside targets are at 123-130 and 60-69. `bundle_finish.rs:61` →
      `crates/mokly-render/src/bundle_finish.rs:64-71`.
      `crates/mokly-watch/src/plan.rs:137` → `:47-48`, `Plan::resolution`.
      `docs/protocol/mokly-vite-adapter-inputs.md:16` → `:19-21`
      ([Inputs And Serve](../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve):
      "the env files that Vite reads for ..."), the env
      bullet.
    - `vite-static-build-input-evidence.md`: `vite-compiler.ts:82` →
      `vite-graph-compile.ts:75-76`, `vite-compiler.ts:95-96`, and the
      stylesheet check at `:155-156`.
      `crates/mokly-cli/src/static_build.rs:207` → `:235`, the final input
      check before installation.
      `vite-context.ts:112` → `:172`. `vite-setup-snapshot.ts:154` → `:172`,
      `verifySetup`. `crates/mokly-static/src/fingerprint.rs:198` →
      `:205-206`. `crates/mokly-static/src/fingerprint_evidence.rs:76` →
      `:128-129`, the digests of `Evidence::verify`.
      `docs/protocol/mokly-vite-adapter-inputs.md:13` → `:11-40`
      ([Inputs And Serve](../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve):
      "These files are inputs of a Vite ...").
    - `vite-base-env-dir-in-checkout.md`: `vite-working-env.ts:71` → `:93-94`.
    - `vite-env-fifo-candidate.md`: `vite-working-env.ts:169` → `:198-199`.
      `docs/protocol/mokly-vite-adapter-inputs.md:16` → `:19-21`
      ([Inputs And Serve](../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve):
      "the env files that Vite reads for ...").
    - `vite-nested-css-url-escapes.md`, at its lines 54-55:
      `vite-css-hooks.ts:89` → `:96`, and `vite-css-transform.ts:94` → `:107`,
      the two `urls.owns` filters. At its lines 8 and 51:
      `compiler_assets.rs:73`, now `record_package_import`, →
      `crates/mokly-css/src/compiler_assets.rs:89`, `asset`. At its lines 9,
      68, and 89: `tests/vite_stylesheets.test.ts:95` → `:146`, the test of
      the asset of an inlined stylesheet.
    - `vite-setup-read-time-evidence.md`: `vite-working-env.ts:75` names an
      `observe` method that no longer exists, and `ViteEnv.observation` at
      `:82-108` does its work. `:125` → `:192-214`, the `readFileSync` hook.
      `vite-setup.ts:69` → `:84`, the snapshot, `:67` → `:60`, the setup load,
      `:50` → `:47`, `rebuildInputs`, and `:187` →
      `vite-setup-snapshot.ts:34-37`, the configuration inputs.
      `vite-compiler.ts:76` and `:77`, at its lines 14, 29, and 64, →
      `vite-graph-compile.ts:75-76` and `vite-compiler.ts:155-156`, the setup
      check. `vite-context.ts:88` → `:154-172`, the reuse check. In
      `docs/protocol/mokly-vite-adapter.md`, `:109` → `:81`
      ([The Vite Server](../../docs/protocol/mokly-vite-adapter.md#the-vite-server):
      "Each sidecar process runs one Vite server ..."), the one-server
      rule, and `:104` → `:75`
      ([The Vite Server](../../docs/protocol/mokly-vite-adapter.md#the-vite-server):
      "Mokly's use of Vite writes no file ..."), the rule that Mokly's use of
      Vite writes no
      file.
    - `vite-base-env-link-target-names.md`: "lines 94 to 97" of
      `docs/protocol/mokly-vite-adapter-inputs.md`, at its lines 29-30, →
      `:136-142`
      ([The Base Side](../../docs/protocol/mokly-vite-adapter-inputs.md#the-base-side):
      "The base applies the following precedence rules ..."), the precedence
      rules. `vite-context.ts:82` → `:141-153`, the
      setup key. `bundle_inputs.rs:30` → `:31-34`, the base env transport.
      `wire.rs:88` → `crates/mokly-sidecar/src/wire.rs:90`.
    - `vite-replaced-settings-act-as-inputs.md`, at its lines 72-76 and
      210-214: `vite-context.ts:36` → `:47-48`, the empty `aliases` and
      `resolveExtensions`, `vite-plugin.ts:187` → `:197`, `viteCssEnabled`,
      and `vite-compiler.ts:131` → `:108`, `restore`.
    - In `docs/protocol/mokly-vite-adapter.md`:
      `vite-replay-computed-imports.md:63` cites `:161` for the logical module
      of a diagnostic, now `:155-156`. `vite-setup-error-location.md:32` cites
      `:161` for a failed setup load, now `:156-157`.
      `worker-native-load-versions.md:34` cites `:156` for the load of an
      externalized dependency, now `:149-151`.
  - Missing links, by pair, grouped by the first item of each pair. Both items
    of a pair lack the **Related** link, unless the entry says that one has
    it. The other item lists the four pairs between the areas:
    - `vite-tailwind-scan-scopes.md` pairs with
      `vite-tailwind-source-edit-reload.md`: options that interact. Both set
      what Serve does when a file that `@tailwindcss/vite` scans changes. The
      second has no **Related** slot. Also `vite-sass-outside-root-reads.md`:
      the same code, the classification at `vite-plugin-inputs.ts:139-185` and
      the rule at `docs/protocol/mokly-vite-adapter-inputs.md:100-108`
      ([Inputs And Serve](../../docs/protocol/mokly-vite-adapter-inputs.md#inputs-and-serve):
      "A plugin's report of a file outside ..."). Also
      `vite-stylesheet-keys-copy-lookups.md`: a shared wider fix. Each adds a
      directory field to `ViteCss`.
    - `vite-sass-outside-root-reads.md` pairs with
      `vite-plugin-report-hook-order.md`: the same code. The check of E of the
      first must sit in the classification that D of the second applies. The
      second has the link. Also `confined-postcss-inputs.md`: a shared wider
      fix, which the first names three times in its body. B of the second also
      stops a read that no report names. Also
      `workspace-import-resolution-record.md`: a weak link. C of the second
      records the lookups through `resolveViteStylesheet` that D of the first
      adds.
    - `vite-plugin-report-hook-order.md` pairs with
      `vite-nested-css-url-escapes.md`: the same code. The wrappers of D of
      the first keep the `urls.owns` filter at `vite-css-hooks.ts:96` in
      front. Also `vite-static-build-input-evidence.md`: a weak link. D and E
      of the second turn plugin reports into static evidence.
    - `vite-outside-env-directory.md` pairs with `vite-env-fifo-candidate.md`:
      the same code and a shared wider fix. Both classify candidates in the
      read hook and in `setupCandidate` at `vite-setup-input.ts:39-50`. Also
      `vite-setup-read-time-evidence.md`: a shared fix. The snapshots of D of
      the first use the read record of C of the second.
    - `vite-storybook-setup-file-reads.md` pairs with
      `unused-main-candidate-fails-reads.md`: the same code. D of the second
      keeps the ten `main.*` candidate names, so A of the first keeps them.
    - `vite-base-env-dir-in-checkout.md` pairs with
      `test-fixture-file-url-paths.md`: a weak link. The **Left out** of the
      second rests on the outside read at `vite-base-env.ts:31-32`, which A of
      the first changes.
    - `vite-env-fifo-candidate.md` pairs with
      `vite-setup-read-time-evidence.md`: a shared wider fix. C of the second
      records each candidate from the read itself. Also
      `evidence-metadata-fifo-open.md` and `module-source-read-fifo-wait.md`:
      weak links, named in **Previous examples**.
  - Content problems:
    - The **Screenshot** is an instruction in `vite-tailwind-scan-scopes.md`,
      `vite-plugin-report-hook-order.md`, `vite-outside-env-directory.md:87`,
      `vite-static-build-input-evidence.md:94`,
      `vite-replaced-settings-act-as-inputs.md:138`, and
      `vite-setup-read-time-evidence.md:79`. Lines 87 and 138 show terminal
      output, so their slot goes. The others show a screen with no picture, so
      each gives "None, because" and a reason.
    - `vite-tailwind-scan-scopes.md`: option B names `ViteCssResult`, the
      TypeScript name of `ViteCss` at
      `crates/mokly-sidecar/src/results.rs:147`. The core copy is `Stylesheet`
      at `crates/mokly-css/src/vite.rs:15-30`.
    - `vite-sass-outside-root-reads.md`: option B gives no cost. It checks
      reports, not reads, so it has the risk of E. Its first **Related**
      bullet names no file, and it gives the plugin order of before
      `9ce7cfc86`. It must name `vite-plugin-report-hook-order.md`. Option D
      uses `lookup.stylesheet`, which `3e7acdfcf` removed, so it now confines
      through `resolveViteStylesheet` at `vite-stylesheet-lookup.ts:17-56`.
      Option E's helper is `viteStylesheet` at `vite-css-paths.ts:11`.
    - `vite-tailwind-source-edit-reload.md`: option C cites one Vite server
      for each process. Since `ab6a57c2b` it is one for each setup. Option A
      names no fixture and no timer: `tests/vite_stylesheets.test.ts:103`,
      `tests/vite_stylesheet_watch.test.ts:106`, and `reportDuration` at
      `tests/helpers/durations.ts:10-29`.
    - `vite-plugin-report-hook-order.md`: **Terms** and **Background** give
      the first plugin `order: "pre"` load and transform hooks, and the last
      **Left out** bullet puts the protected-import resolver in it. Since
      `9ce7cfc86` the first plugin is `mokly-resolve-reports`, at
      `vite-plugin-inputs.ts:37-51`, with only a `resolveId` hook, and
      `trackResolve` at 100-113. So D must also wrap `resolveId`, and the
      **Root question**, which names only a load or a transform, must name
      resolution.
    - `vite-outside-env-directory.md`: option A gives no cost. The author must
      add links in the repository, and an edit of a link target starts no
      rebuild, under `vite-env-link-target-watch.md`. Option D says that it
      needs no wire change, but `ViteBaseEnv` at
      `crates/mokly-sidecar/src/bundle_params.rs:79-88` has no cache path.
      Only the core has it, at `crates/mokly-compare/src/locations.rs:48-66`.
    - `vite-static-build-input-evidence.md`: the export page also checks the
      Storybook discovery inputs, at `docs/protocol/mokly-export-fingerprint.md:9-12` ([Fingerprinted Inputs](../../docs/protocol/mokly-export-fingerprint.md#fingerprinted-inputs): "`build` fingerprints every inventoried source, the configuration ...")
      and `:46-47`
      ([Baselines And The Final Check](../../docs/protocol/mokly-export-fingerprint.md#baselines-and-the-final-check):
      "Before walking the roots, `build` checks every ..."), which bears on G.
      The inputs list also names the
      optional file, the Storybook folder candidates, the files of a loaded
      Storybook setup, and `__mocks__` files, so D must name those that take
      part, and G must say that the absent `main.*` candidates are checked.
      Undefined terms: the side tree, the dependency tree, and the pool are
      fields of `Runtime` at `crates/mokly-render/src/runtime.rs:46-54`. The
      recipe and its metadata inputs are `CompiledGeneration` and its
      `metadata_inputs`, at `crates/mokly-sidecar/src/compiled.rs:115-160`.
    - `vite-storybook-setup-file-reads.md`: "plain options" is undefined. A
      read counts only when `postcss-read-options.ts:8-37` accepts it.
    - `vite-base-env-dir-in-checkout.md`: **Kind**, **Reason**, and **Action**
      give `fix after merge` to a High product bug. Its code is new on the
      Storybook branch, from `0b99cfd27` and `0e7d677c6`. On 2026-12-02 the
      orchestrator kept it after the merge, and its **Reason** gives why: the
      review had used both fix rounds. Its **Action** must give the same
      reason.
    - `vite-env-fifo-candidate.md`: the **Wider fix** says "None" and
      describes one shared classification that no option holds. Four places
      classify apart: `vite-working-env.ts:168-199` and `:153`,
      `vite-setup-input.ts:45`, and
      `crates/mokly-compare/src/base_vite_env.rs:129-134`. Add an option for
      it, and name its letter. The later checks of C include
      `vite-setup-snapshot.ts:187-195` and
      `crates/mokly-render/src/vite_base_env.rs:63-71`.
    - `vite-setup-read-time-evidence.md:37` cites one Vite server for each
      source root. Since `ab6a57c2b` it is one for each setup.
- **Impact if no action:** A later branch opens wrong code, misses linked
  work, or chooses an option from a stale fact. For example, option D of
  `vite-plugin-report-hook-order.md` now loses the reports of resolution.
- **Root question:** How do these Vite adapter items hold true facts and
  complete links again after the code moved?
- **Options:**
  - **A.** Correct only the content problems that can mislead a decision or a
    fix. Cost: readers still open wrong lines. Effort: Small.
  - **B.** Correct every problem of the lists at the commit of the fixing
    branch: read each target again, name its symbol or rule beside the
    pointer, and add each link on both sides. Cost: lines can drift again.
    Effort: Medium.
  - **C.** Do B, but point to each protocol rule with a section link and its
    opening words. Cost: it waits for the answer of
    `follow-up-protocol-pointers-by-section.md`. Effort: Medium.
- **Left out:** Change nothing until a branch works on each item: the user
  decides the items that need a decision from their text, so it fails the
  goal. Code pointers with no line: no open item proposes that convention, and
  `folder-evidence-line-pointers.md` leaves it out.
- **Wider fix:** None in this item. Option E of
  `follow-up-protocol-pointers-by-section.md` is open. For code lines that
  move, the `documentation` skill is the rule in force.
- **Previous examples:**
  [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md), with
  49 moved code pointers in 12 items. Commit `f0cc14f0a` of 2026-12-01 moved
  28 protocol pointers in 15 items onto other text.
- **Related:**
  - [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    the same class and fix, in the other area. One branch can fix both.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class and fix, for 12 other items.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    options that interact. Its option B gives section links to the protocol
    pointers of the first nine items here, and C takes that form.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    the same class, in one more item. Neither waits for the other.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    its option B covered these stale links and fields. Cal declined it on
    2026-12-03. Its status-line question stays open.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md): a
    shared wider fix. Its option B keeps the list of the places that classify
    an env candidate complete, once `vite-env-fifo-candidate.md` adds it.
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    the same class and fix, for other items. It re-anchors pointers onto
    `crates/mokly-render/src/bundle_style_roots.rs` and
    `packages/mokly/src/sidecar/vite-css-transform.ts` at a later commit. One
    branch can fix both, and neither item waits for the other.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same class. Its option C lists the code pointers that a change moves
    at that change. Neither item waits for the other.
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same class.
    Its options add upkeep rules to the shared `plans` skill, so that fewer
    items need such a fix by hand. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class, for other items, and neither item waits for the other.
  - [vite-replaced-settings-act-as-inputs.md](./vite-replaced-settings-act-as-inputs.md): B here fixes its sidecar pointers and its **Screenshot**. On 2026-12-09 the branch of pull request #798 corrected those pointers, to `vite-context.ts:48-49`, `vite-plugin.ts:197` and `vite-compiler.ts:118`, so only the **Screenshot** fix stays. Neither item waits for the other.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: the same
    class. Its options D and E list or prevent the line pointers that later
    commits move, such as the 78 here. Neither item waits for the other.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    the same class and fix, for the pointers that three branches moved. Both
    items hold pointers in `evidence-metadata-fifo-open.md`,
    `vite-setup-read-time-evidence.md`, and
    `vite-tailwind-source-edit-reload.md`. One branch can fix both, and
    neither item waits for the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    a rule for code pointers. Its option B puts a symbol beside each code
    pointer, and its option D proposes code pointers with no line. So the
    **Left out** and the **Wider fix** here are no longer true.
    `follow-up-text-errors-2026-12-03.md` corrects them. Neither item waits
    for the other.
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md):
    the same class. Its option B corrects the **Left out** and the **Wider
    fix** here on a rule for code pointers. Neither item waits for the
    other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same class, stale facts and missing links in other items. Neither item waits for the other.
- **Recommendation:** B. One pass corrects each fact that a decision or a fix
  of these items reads, with no answer needed. Apply C when the user first
  chooses option B or E of `follow-up-protocol-pointers-by-section.md`.
- **Action:** fix after merge, apply B, because the orchestrator kept the
  review round to its own findings. That call sets aside the `fix now` rule
  for a doc that contradicts the changed code of the branch.
