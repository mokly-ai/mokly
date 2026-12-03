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
  `static-evidence-callback-boundary.md`,
  `react-lazy-first-render-fallback.md`, `shared-longest-alias-rule.md`,
  `mokly-parameter-getters-run-early.md`,
  `story-parameter-surrogate-warnings-merge.md`, `scripts-off-flag-record.md`,
  `base-batch-fallback-processes.md`, `upload-plan-index-version-status.md`,
  and `css-base-imports-read-one-at-a-time.md`. For the links, B also edits
  `vite-outside-env-directory.md`, `vite-rebased-css-url-links.md`,
  `vite-base-env-dir-in-checkout.md`, `vite-base-env-link-target-names.md`,
  `base-batch-byte-limit.md`, `vite-static-build-input-evidence.md`,
  `input-failures-discard-warnings.md`, `usage-record-format-versions.md`,
  `related-docs-viewer-compatibility.md`,
  `suspense-hides-mokly-render-errors.md`,
  `describe-preview-error-names-a-story.md`, and
  `storybook-discovery-reads-framework.md`.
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
  - This item holds the seven of them whose names do not start with `vite-`,
    and five more items with problems that the checks saw in passing.
    `vite-items-stale-facts.md` holds the nine Vite adapter items.
  - An arrow leads from a pointer, as the item writes it, to its target: a
    line at commit `5d195856c`, or of the working tree for a protocol page. A
    `.ts` file without a directory is under `packages/mokly/src/sidecar/`.
- **Problem:** On 2026-12-02 the checks found 47 wrong line pointers, 16
  missing links, and the content problems of the third list. Commits from
  2026-11-21 to 2026-12-01 moved most targets. A few pointers were wrong
  when written. The index 11 change closed the findings for the deleted
  index-size item.
  - Pointers that miss their target, by item:
    - `base-extraction-committed-links.md`: `vite-postcss-lookup.ts:118` →
      `:126`, the `fs.promises.access` hook. `vite-config-bundle.ts:63` →
      `:68`, `entryPoints: [file]`. `vite-config.ts:59` → `:95`, `configFile`,
      with `configPresent` at 105-113. `vite-context.ts:110` → `:166-171`.
      `crates/mokly-cli/src/changes_base.rs:166` → `:169-173`.
      `docs/protocol/mokly-base-preparation.md:99` → `:98`. In section "Tree,
      Blob, And Source Archive Reads" of `docs/protocol/mokly-git.md`: `:151`
      → `:152-153`, "Extraction preserves executable files", `:127` →
      `:128-130`, "A base file read requires exact regular-file mode", and
      `:142` to line 166 → `:143-167`.
    - `base-link-target-batch-reads.md`: `docs/protocol/mokly-git.md:142` →
      `:143-147`, "One Git process converts each bounded batch", and `:151` →
      `:152-153`. `docs/protocol/mokly-base-cache.md:23` → `:24-25`, with the
      source identity at `:228`. `changes_base.rs:166` → `:169-173`.
      `base_vite_env.rs:35` → `:45`, `repository.read_link`.
    - `static-evidence-callback-boundary.md`, after `87e8984cf`:
      `crates/mokly-cli/src/changes_base.rs:174` to line 181 →
      `NativeBase::prepare` at `:47-48`, `NativePhases::admit` at `:53-59`,
      and `graph.prepare` at `:212`. `:178` → `:54-56`.
      `base_render_admission.rs:23` → `:24`.
      `crates/mokly-graph/src/types.rs:111` → `:132`, and `:98` and line 121 →
      119-120, 146, 151, 156, and 181-182. `document_composition.rs:16` →
      `:18`. `session_render.rs:47` → `:52`. `temporary.rs:114` → `:135`.
      `static_build.rs:207` → `:204`.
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
      `toWellFormed()` calls. `diagnostic.rs:219-229` →
      `crates/mokly-catalogue/src/diagnostic.rs:221-230`,
      `normalize_warnings`.
    - `base-batch-fallback-processes.md`, at its lines 30 and 49:
      `docs/protocol/mokly-git.md:106` → `:156-159`, "When a batch conversion
      fails", the retry of each file alone.
    - `upload-plan-index-version-status.md`, at its lines 38, 65, 69, and 96:
      `docs/protocol/mokly-format-versions.md:78` → `:79`, the 426 rule.
    - `css-base-imports-read-one-at-a-time.md`, in its **Location**:
      `compiler.rs:97` → `crates/mokly-css/src/compiler.rs:122`,
      `Preparation::source`, and `compiler_assets.rs:36` → `:37`,
      `Preparation::read`.
    - `scripts-off-flag-record.md`, in its **Location**: `changes_base.rs:44`,
      `:60`, `:133`, and `:178` to line 180, and `serve_changes_base.rs:129`
      and `:136`. The flag is now at
      `crates/mokly-cli/src/changes_base.rs:56`, `:94-97`, `:146`, and `:219`,
      and at `crates/mokly-cli/src/serve_changes_base.rs:163` and `:170`.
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
      **Previous examples**. Both use one evidence verify.
    - `static-evidence-callback-boundary.md` pairs with
      `input-failures-discard-warnings.md`: the same code, the exits of
      `classify_changes` at `crates/mokly-cli/src/build_changes.rs:45-57`.
    - The deleted `index-room-under-file-ceiling.md` had shared a format
      raise with
      `usage-record-format-versions.md` and
      `related-docs-viewer-compatibility.md`: options that interact. Each
      could raise the index number. It also had a weak link to
      `upload-plan-index-version-status.md` through the 426 answer.
    - `react-lazy-first-render-fallback.md` pairs with
      `suspense-hides-mokly-render-errors.md`: options that interact. Option B
      of each moves `renderMarkup` to `prerenderToNodeStream`.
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
      `plans/follow-ups/git-opaque-asset-batching.md:50-53`. That item
      measured 742 Git processes for 65 assets, and 4.5 s more for 64 small
      assets.
    - `static-evidence-callback-boundary.md`: **Related** says that
      `NativeBase` drops its flag at `changes_base.rs:180` and adds it again
      at line 60. Both are stale: the flag stays in `PreparedBase.scripts_off`
      at `:219` and goes through `NativePhases::admit` at `:53-56`. Option D
      is partly built, at `crates/mokly-cli/src/changes_base_sources.rs:25-29`
      and `crates/mokly-cli/src/serve_eager_base.rs:77`, but a render handle
      still exists before the admission, `PreparedBase.generation` at
      `crates/mokly-compare/src/base_render.rs:54`. A third caller composes,
      at `crates/mokly-graph/src/background_render.rs:173`.
      `Runtime::for_base` is at `crates/mokly-render/src/runtime.rs:168`.
    - Before the index 11 change deleted `index-room-under-file-ceiling.md`,
      its **Action** said that no option was clearly best. Its
      **Recommendation** ranked C first. C changed a requirement by removing three required
      index fields, which "Versions" at
      `mokly-catalogue-serialization.md:101-105` gives a new number. C also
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
      `04969a655`. B's composition boundary is `readStories` at
      `story-reader.ts:60`.
    - `scripts-off-flag-record.md`, at its lines 57-58: it says that
      `NativeBase` drops the flag at `changes_base.rs:180` and adds it again
      at line 60. Both are stale: the flag stays in `PreparedBase.scripts_off`
      at `:219` and goes through `NativePhases::admit` at `:53-56`.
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
- **Wider fix:** None in this item. The open class fixes are option E of
  `follow-up-protocol-pointers-by-section.md` and option B of
  `item-fields-after-added-facts.md`, rules of the shared skills. For code
  lines that move, the `documentation` skill is the rule in force.
- **Previous examples:**
  [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md), with
  49 moved code pointers in 12 items. Commit `f0cc14f0a` of 2026-12-01 moved
  28 protocol pointers in 15 items onto other text.
- **Related:**
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md): the same class
    and fix, in the other area. One branch can fix both.
  - [folder-evidence-line-pointers.md](./folder-evidence-line-pointers.md):
    the same class and fix, for 12 other items.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    options that interact. Its option B gives section links to the protocol
    pointers of the first seven items here, and C takes that form.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    the same class, in one more item. Neither waits for the other.
  - [item-fields-after-added-facts.md](./item-fields-after-added-facts.md): a
    shared wider fix. Its option B keeps the links and fields of an item true
    when a change adds facts.
  - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md): a
    shared wider fix. Its option B covers the stale list of copies in
    `shared-longest-alias-rule.md`.
- **Recommendation:** B. One pass corrects each fact that a decision or a fix
  of these items reads, with no answer needed. Apply C when the user first
  chooses option B or E of `follow-up-protocol-pointers-by-section.md`.
- **Action:** fix after merge, apply B, because the orchestrator kept the
  review round to its own findings. That call sets aside the `fix now` rule
  for a doc that contradicts the changed code of the branch.
