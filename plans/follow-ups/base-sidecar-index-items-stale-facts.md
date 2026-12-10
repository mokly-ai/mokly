# Base, sidecar, and index items hold stale facts

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch
  `calummoore/mokly-storybook-integration`, Milestone 38 review round 2 of
  `plans/storybook-support.md`. The check of new items of the `plans` skill on
  the items that the round rewrote found these problems, which the items held
  before that round. Three read-only checks of 2026-12-02 confirmed each one.
  Split by area on the same day from one item for all 16 items.
- **Location:** These items under `plans/follow-ups/`:
  `base-extraction-committed-links.md`, `base-link-target-batch-reads.md`,
  `react-lazy-first-render-fallback.md`, `shared-longest-alias-rule.md`,
  `mokly-parameter-getters-run-early.md`,
  `story-parameter-surrogate-warnings-merge.md`,
  `base-batch-fallback-processes.md`, and
  `css-base-imports-read-one-at-a-time.md`. For the links, B also edits
  `vite-outside-env-directory.md`, `vite-rebased-css-url-links.md`,
  `vite-base-env-dir-in-checkout.md`, `vite-base-env-link-target-names.md`,
  `base-batch-byte-limit.md`, `vite-static-build-input-evidence.md`,
  `suspense-hides-mokly-render-errors.md`,
  `describe-preview-error-names-a-story.md`, and
  `storybook-discovery-reads-framework.md`.
- **Reason:** The problems are in the text of other follow-up items, which no
  product code, gate or test reads.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item that names a
    place in a file.
  - **Weak link:** a link between two items that share a file or a class but
    no fix. Neither item waits for the other.
- **Background:**
  - The fixes of the review of 2026-12-01 of the Storybook branch
    `calummoore/mokly-storybook-integration` re-anchored line pointers into
    protocol pages in 17 items, in a commit of #664, which merged into `main`
    as `e7631becf`. Its check of new items found older problems in 16 of them,
    also wrong protocol pointers.
  - The problems were in these items before that review. On 2026-12-02 the
    orchestrator of that branch chose to record them here and to keep the
    fixes of that review to its own findings.
  - This item holds the seven of them whose names do not start with `vite-`,
    and five more items with problems that the checks saw in passing.
    `vite-items-stale-facts.md` holds the nine Vite adapter items.
  - On 2026-12-02 these items held 47 line pointers that missed their target.
    A pointer that an item repeats counts once.
  - By 2026-12-03, `docs/protocol/mokly-base-preparation.md:99` held its
    target again. Later edits replaced 17 other pointers in their items:
    - the ten of `static-evidence-callback-boundary.md`, in commit
      `e7631becf`
    - the one of `upload-plan-index-version-status.md`, in commit `deb0bcc13`
    - the six of `scripts-off-flag-record.md`, on 2026-12-03
  - This item no longer covers three of its first items:
    - `scripts-off-flag-record.md`: on 2026-12-03 it also lost its stale
      claim that `NativeBase` drops the flag and adds it again.
    - `static-evidence-callback-boundary.md`: commit `e7631becf` corrected its
      **Related** line. On 2026-12-03 it gave the partly built split of its
      option D, and it got its links to `input-failures-discard-warnings.md`
      and `vite-static-build-input-evidence.md`. The first of them linked
      back.
    - `index-room-under-file-ceiling.md`: the index 11 change of
      `plans/smaller-catalogue-json.md` fulfilled and deleted it, so its
      findings closed. The lists below keep its facts as history.
  - `upload-plan-index-version-status.md`,
    `usage-record-format-versions.md`, and
    `related-docs-viewer-compatibility.md` missed only a link to
    `index-room-under-file-ceiling.md`. That item is gone, so they have no
    problem left.
  - An arrow leads from a pointer, as the item writes it, to its target. On
    2026-12-02 each target was a line of the branch of #664, or of the
    working tree for a protocol page. On 2026-12-08 each open target below
    holds at `cc5742c7e`. A `.ts` file without a directory is under
    `packages/mokly/src/sidecar/`.
- **Problem:** On 2026-12-09, these items hold 27 line pointers that miss
  their target, 11 missing links between two items, and the content
  problems of the third list. Commits from 2026-11-21 to 2026-12-01 moved most
  targets, and a few pointers were wrong when written.
  - Pointers that miss their target, by item:
    - `base-extraction-committed-links.md`: `vite-postcss-lookup.ts:118` →
      `:126`, the `fs.promises.access` hook. `vite-config-bundle.ts:63` →
      `:68`, `entryPoints: [file]`. `vite-config.ts:59` → `:95`, `configFile`,
      with `configPresent` at 105-113. `vite-context.ts:110` → `:166-171`.
      `crates/mokly-cli/src/changes_base.rs:166` → `:169-173`. In section "Tree,
      Blob, And Source Archive Reads" of `docs/protocol/mokly-git.md`: `:151`
      → `:154-155`, "Extraction preserves executable files", `:127` →
      `:130-132`, "A base file read requires exact regular-file mode", and
      `:142` to line 166 → `:145-169`.
    - `base-link-target-batch-reads.md`: `docs/protocol/mokly-git.md:142` →
      `:143-147`, "One Git process converts each bounded batch", and `:151` →
      `:152-153`. `docs/protocol/mokly-base-cache.md:23` → `:24-25`, with the
      source identity at `:228`. `crates/mokly-cli/src/changes_base.rs:166` →
      `:169-173`. `crates/mokly-compare/src/base_vite_env.rs:35` → `:45`,
      `repository.read_link`.
    - `static-evidence-callback-boundary.md`, after `87e8984cf`:
      `crates/mokly-cli/src/changes_base.rs:174` to line 181 →
      `NativeBase::prepare` at `:47-48`, `NativePhases::admit` at `:53-59`,
      and `graph.prepare` at `:212`. `:178` → `:54-56`.
      `base_render_admission.rs:23` → `:24`.
      `crates/mokly-graph/src/types.rs:111` → `:132`, and `:98` and line 121 →
      119-120, 146, 151, 156, and 181-182. `document_composition.rs:16` →
      `:18`. `session_render.rs:47` → `:52`. `temporary.rs:114` → `:135`.
      `static_build.rs:209` → `:204`.
    - The deleted `index-room-under-file-ceiling.md` had pointed to the
      wrong lines of the "Canonical Bytes" section of
      `docs/protocol/mokly-catalogue-serialization.md`. The index 11
      change fulfilled that item.
    - `shared-longest-alias-rule.md`: `postcss-resolution.ts:95` →
      `postcss-require-target.ts:19-22`, because `c345aa04a` deleted
      `nativePath`. `style-adapters-plugin.ts:22` and line 46 → `:26-28` and
      `:62-67`. `importer-resolution.ts:26` → `package-directory.ts:65-67`.
    - `mokly-parameter-getters-run-early.md`: `story-parameters.ts:20` and
      `:32` → `:21` and `:38`. `stories.ts:46` → `:93-95`.
      `packages/mokly/src/authoring/data.ts:12` → `:22`, `copyData`.
    - `story-parameter-surrogate-warnings-merge.md`, in its **Location**:
      `story-parameters.ts:21` and `:33` → `:22` and `:39`, the two
      `toWellFormed()` calls. `crates/mokly-catalogue/src/diagnostic.rs:219-229`
      → `:221-232`, `normalize_warnings` with its `warnings.dedup()` at line 231.
    - `base-batch-fallback-processes.md`, at its lines 30 and 49:
      `docs/protocol/mokly-git.md:106` → `:158-161`, "When a batch conversion
      fails", the retry of each file alone.
    - `css-base-imports-read-one-at-a-time.md`, in its **Location**:
      `crates/mokly-css/src/compiler.rs:97` → `:122`, `Preparation::source`,
      and `crates/mokly-css/src/compiler_assets.rs:36` → `:37`,
      `Preparation::read`.
  - Missing links, by pair, grouped by the first item of each pair. Both items
    of a pair lack the **Related** link, unless the entry says that one has
    it. This list also holds the four pairs of an item here and a Vite item:
    - `vite-outside-env-directory.md` pairs with
      `base-extraction-committed-links.md`: a weak link. Both change
      `ViteBaseEnv` in `vite-base-env.ts`.
    - `base-extraction-committed-links.md` pairs with
      `vite-rebased-css-url-links.md`: options that interact. C of the second
      needs the links that C or H of the first keep. The second names the
      first outside its **Related**. Also `vite-base-env-dir-in-checkout.md`:
      the same code, one resolver of checkout paths. The second names the
      first in **Previous examples**. Also
      `vite-base-env-link-target-names.md`: the same code, the `links` map of
      `crates/mokly-compare/src/base_vite_env.rs:30-75`.
    - `base-link-target-batch-reads.md` pairs with
      `css-base-imports-read-one-at-a-time.md`: a shared wider fix. One Git
      process for each base object, in `Preparation::source` at
      `crates/mokly-css/src/compiler.rs:122`. Also
      `base-batch-fallback-processes.md`: a shared wider fix, named in
      **Previous examples**. A link batch also needs a fallback. Also
      `base-batch-byte-limit.md`: a shared wider fix. B or E of the first use
      the batch bound helper of D of the second.
    - `vite-static-build-input-evidence.md` pairs with
      `static-evidence-callback-boundary.md`: options that interact, named in
      **Previous examples**. Both use one evidence verify. The second has the
      link.
    - The deleted `index-room-under-file-ceiling.md` had shared a format
      raise with
      `usage-record-format-versions.md` and
      `related-docs-viewer-compatibility.md`: options that interact. Each
      could raise the index number. It also had a weak link to
      `upload-plan-index-version-status.md` through the 426 answer.
    - `mokly-parameter-getters-run-early.md` pairs with
      `describe-preview-error-names-a-story.md`: options that interact, at
      `story-reader.ts:86-88`. Also `storybook-discovery-reads-framework.md`:
      a weak link, the same class. The second names the first in **Previous
      examples**.
    - `story-parameter-surrogate-warnings-merge.md` pairs with
      `mokly-parameter-getters-run-early.md`: the same two loops of
      `readStoryParameters`. The second has the link.
  - Content problems:
    - `base-extraction-committed-links.md`: the **Root question** joins two
      questions, the reader of a link and a missing target. The
      **Recommendation** adds the rejection of
      `docs/protocol/mokly-root-discovery.md:13-19`. Split it into a parent
      item and one decision item for each question. Its **Screenshot**, at
      line 121, is a capture request. Undefined terms: the default compiler is
      the esbuild path, the config record is `ConfigReads` at
      `vite-setup-input.ts:12-21`, and the reuse stamp is the `stamp` of
      `setupEvidence` at `vite-setup-snapshot.ts:74-80`. `ViteBaseEnv.target`
      at `vite-base-env.ts:44` is private, so B, E, and F must expose it.
    - `base-link-target-batch-reads.md`: "about 6 to 7 ms for each Git
      process" is derived from
      `plans/follow-ups/git-opaque-asset-batching.md:60-61`. That item
      measured 742 Git processes for 65 assets, and 4.5 s more for 64 small
      assets.
    - Before the index 11 change deleted `index-room-under-file-ceiling.md`,
      its **Action** said that no option was clearly best. Its
      **Recommendation** ranked C first. C changed a requirement by removing
      three required index fields, `controls`, `propSchema`, and `props`.
      "Versions" at `docs/protocol/mokly-catalogue-serialization.md:157-159`
      gave such a removal a new number. C also
      changes the six files of `packages/viewer/src/shell` that read the
      fields: `control_values.ts`, `public_compared.ts`,
      `component_controls_state.ts`, `component_controls_panel.tsx`,
      `component_control_fields.tsx`, and `workspace_props.tsx`. Four types of
      `packages/model/src/generated/catalogue/` hold the fields:
      `CatalogueComponent`, `CatalogueScreen`, `EntryRecord`, and
      `VisualEntry`. Under `crates/mkc-mokly-contract/fixtures/`,
      `cargo xtask mokly-fixtures` wrote `index-v10.json`,
      `moves-index-v10.json`, and `catalogue-v10.json`. C also required
      edits to `index-v10-cases.json`, `index-corpus.mjs`, and
      `check-index-corpus.mjs`. Index 11 completed C. The four JSON files
      now use versionless names.
    - `react-lazy-first-render-fallback.md`: option A does not say how the
      sidecar sees a waiting lazy load. React keeps it in the private
      `_payload._status`, 0 for a wait, at
      `node_modules/react/cjs/react.production.js:264-282`. The render
      deadline is 30 seconds, under
      `docs/protocol/mokly-sidecar-lifecycle.md:7-14`.
    - `shared-longest-alias-rule.md`: **Harder later** is Yes, because new
      places took the rule after 2026-10-29, and the **Reason** is false for
      them. "Four inline copies" is stale. Options B and C name files that
      hold no copy now, and neither names `resolutionRequest`.
      `resolution-request.ts:25` maps `{key}/` to `{target}`, unlike the full
      copies. A true **Reason**: the copies lie outside the diff that found
      them, and later changes added partial copies. The places now:
      `dependency-usage.ts:46-52` and `:86-92`,
      `postcss-require-target.ts:19-22`, `style-adapters-plugin.ts:26-28` and
      `:62-67`, `metafile-edges.ts:33-46`, `package-directory.ts:22-26` and
      `:61-68`, and `resolution-request.ts:20-27`. Six calls in five files use
      `resolutionRequest`: `metafile-edges.ts:133`, `pnp-inputs.ts:123`,
      `resolution-evidence.ts:111` and `:226`, `serve-edit-imports.ts:38`, and
      `workspace-imports.ts:44`. Its callers sort the aliases at
      `resolution-evidence.ts:45-47`, `serve-edit-imports.ts:24-26`,
      `serve-edit-lookups.ts:18-20`, and `workspace-imports.ts:44-49`.
    - `mokly-parameter-getters-run-early.md`: the **Action** applies A, while
      the wider fix C is not blocked, so the **Action** and the
      **Recommendation** must name C. **Terms** misses `contentSlots`, from
      a commit of #664. B's composition boundary is `readStories` at
      `story-reader.ts:60`.
- **Impact if no action:** A later branch opens the wrong code, misses linked
  work, or chooses an option from a fact that no longer holds. For example,
  `shared-longest-alias-rule.md` names files that hold no copy of its rule
  now.
- **Root question:** How do these base, sidecar, and index items hold true
  facts and complete links again after the code moved?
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
  50 code pointers in 17 items that cite wrong lines, by its count of
  2026-12-03. A commit of #664 of 2026-12-01 moved 28 protocol pointers in 15 items onto other text.
- **Related:**
  - [follow-up-upkeep-rules.md](./follow-up-upkeep-rules.md): the same
    class. Its rules keep pointers and commits of items true when branches
    merge. Neither item waits for the other.
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md):
    the same class and fix, stale facts in other items. Neither side waits for
    the other.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md): the same class
    and fix, in the other area. One branch can fix both.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class and fix, for 17 other items.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    options that interact. Its option B gives section links to the protocol
    pointers of the items here that are among its 17 items, and C takes
    that form.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    the same class, in one more item. Neither waits for the other.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md):
    its option B covered these stale links and fields. Cal declined it on
    2026-12-03. Its status-line question stays open.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md): a
    shared wider fix. Its option B covers the stale list of copies in
    `shared-longest-alias-rule.md`.
  - `plans/follow-ups/follow-up-checks-miss-claim-conditions.md`: the same
    class. Its options D and E list or prevent the line pointers that later
    commits move, such as the 47 here. Neither item waits for the other.
  - [follow-up-text-errors-2026-11-22.md](./follow-up-text-errors-2026-11-22.md),
    [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md),
    [follow-up-text-errors-2026-12-01.md](./follow-up-text-errors-2026-12-01.md),
    and
    [follow-up-text-errors-2026-12-02.md](./follow-up-text-errors-2026-12-02.md):
    the same class and fix, text errors in other follow-up items. One branch can fix them all. None waits for another.
  - [follow-up-line-references-drift.md](./follow-up-line-references-drift.md):
    the same class and fix, stale facts in other items: the pointers that
    three branches moved. One branch can fix both, and neither item waits for
    the other.
  - [follow-up-code-pointer-symbols.md](./follow-up-code-pointer-symbols.md):
    a rule for code pointers. Its option B puts a symbol beside each code
    pointer, and its option D proposes code pointers with no line. So the
    **Left out** and the **Wider fix** here are no longer true.
    `follow-up-text-errors-2026-12-03.md` corrects them. Neither item waits
    for the other.
  - [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md):
    the same class and fix, stale facts in other items. Its option B corrects
    the **Left out** and the **Wider fix** here on a rule for code pointers.
    Neither item waits for the other.
  - [moved-code-pointers-have-no-report.md](./moved-code-pointers-have-no-report.md):
    the same class. Its option C lists the code pointers that a change moves
    at that change. Neither item waits for the other.
  - [usage-record-format-versions.md](./usage-record-format-versions.md):
    an item of its lists. The Background here names it and
    `related-docs-viewer-compatibility.md` as a pair. Since 2026-12-08 the
    two items link each other as the same format change. Neither item waits
    for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class and the same files, `react-lazy-first-render-fallback.md`
    and `suspense-hides-mokly-render-errors.md`, and that item leaves out the
    facts of the first that this item records.
  - [scripts-off-flag-record.md](./scripts-off-flag-record.md): a weak link.
    The **Background** here names it as history, for the pointers that were
    corrected there on 2026-12-03. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same class, stale facts in other items. Neither item waits for the other.
- **Recommendation:** B. One pass corrects each fact that a decision or a fix
  of these items reads, with no answer needed. Apply C when the user first
  chooses option B or E of `follow-up-protocol-pointers-by-section.md`.
- **Action:** fix after merge, apply B, because B edits 17 follow-up items
  that the branch of the **Added** line did not change.
