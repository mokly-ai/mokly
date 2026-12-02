# Folder evidence branch moved follow-up line pointers

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-20, from the read-only line pointer check of the branch
  `calummoore/mokly-folder-export-evidence-7rox`. This item carries the open
  part of that record. `plans/follow-ups/follow-up-line-pointer-drift.md`
  held it until main deleted that item in #410. Widened on 2026-11-21 by the
  restored bundle reuse change (#465), whose review listed 7 more moved
  pointers into `crates/mokly-sidecar/src/pool_bundle_cache.rs`. Widened on
  2026-11-22 by the warm edit bundle change on branch
  `calummoore/mokly-edit-bundle-path-kv2o`, whose review listed 4 more stale
  pointers into `crates/mokly-sidecar/src/pool.rs`. Widened on 2026-12-01
  by the perf follow-up refresh on branch `calummoore/perf-follow-ups-uoil`,
  which recorded 13 more stale pointers in 7 items from its fresh checks and
  its review. Widened on 2026-12-02 by round 1 of the review of branch
  `calummoore/remote-cache-feature-jkjb`. Its finding checks recorded 3 more
  stale line pointers in 2 items, and its follow-up agent recorded 2 commit
  names in 1 item that do not resolve. The item check of the fixes of that
  review recorded 11 more stale references in 5 items on the same day.
- **Location:** `plans/follow-ups/sequential-evidence-capture-cost.md:10`,
  lines 11, 12, 13, 14, 54, 59, 69, 78, 81, 83, 87, and 218,
  `plans/follow-ups/bundle-recipe-query-suffix.md:7`, line 8, and line 28,
  `plans/follow-ups/fallback-keys-checkout-folder.md:10`, lines 38, 72, 74,
  and 171,
  `plans/follow-ups/jsconfig-resolution-input.md:13`, lines 53, 59, and 70,
  `plans/follow-ups/marked-package-entry-targets.md:10`, lines 11, 78, 79,
  99, and 102,
  `plans/follow-ups/marked-reuse-link-retarget.md:11`, lines 12, 50, and 55,
  `plans/follow-ups/stylesheet-roots-span-parent.md:9`,
  `plans/follow-ups/serve-pause-warm-head.md:10` and line 45,
  `plans/follow-ups/serve-postcompile-import-proof-cost.md:14` and line 16,
  `plans/follow-ups/macos-stop-mid-walk-orphans.md:14` and line 77,
  `plans/follow-ups/config-repeated-key-evidence.md:6` and line 17,
  `plans/follow-ups/eager-claim-slot-ranking.md:8`,
  `plans/follow-ups/release-cleanup-replace-helper.md:7`,
  `plans/follow-ups/render-store-idle-work-owners.md:11`, lines 12, 69, and 70,
  `plans/follow-ups/authored-asset-generation-race.md:7` and line 27,
  `plans/follow-ups/early-base-capture-evicted-results.md:219`,
  `plans/follow-ups/duplicate-head-closure-walk.md:12` and line 15,
  `plans/follow-ups/static-evidence-callback-boundary.md:13`, lines 14, 39,
  and 70,
  `plans/follow-ups/base-cache-lock-file-growth.md:8`, lines 32 and 56,
  `plans/follow-ups/workspace-pane-mockup-lacks-role.md:6`, and
  `plans/follow-ups/document-other-scheme-change-mark.md:7`.
- **Reason:** The workspace orchestrator chose on 2026-11-20 to record these
  pointers and not to fix them in the folder evidence branch, because the
  fix adds a scope round of about thirty minutes before the final gate.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item under
    `plans/follow-ups/` that names a place in the code or in a doc.
  - **Frozen check:** the read-only check of 2026-11-20 below. It ran on the
    frozen source of the folder evidence branch, against the merge base
    `a2f61eb53`, before the branch merged `origin/main` at `a16a623e6`.
- **Background:**
  - Follow-up items name code places as line pointers. The follow-up layout
    asks for "Each file path and line" in the **Location** field.
  - The frozen check compared each line pointer into a source file that the
    branch changed with the same line at the merge base. Its counts belong
    to that check only:
    - In 13 items that the branch did not edit, 57 pointers then cited a line
      that held other text. The cause: the branch changed the cited source
      files.
    - At that check, the behaviour prose of these items stayed correct, and
      each cited source file existed.
    - At least one pointer was already wrong at the merge base.
      `jsconfig-resolution-input.md:53` cites `reuse` at
      `packages/mokly/src/sidecar/compiled.ts:106`. `reuse` was at line 111
      at the merge base and at line 114 in the frozen source.
    - The check did not confirm the intended target of the other pointers.
  - Later main changes closed 10 of the 57 pointers:
    - Main completed and deleted the
      [worker reuse provenance item](https://github.com/mokly-ai/mokly/blob/a2f61eb53ddaa76f5ce08b60a30932207f5b6ebc/plans/follow-ups/worker-bundle-reuse-provenance.md?plain=1),
      which held 5 of them, at lines 12, 39, 43, 49, and 102.
    - Main completed and deleted the
      [export pattern literal replacement item](https://github.com/mokly-ai/mokly/blob/a16a623e670deca5256ef6a43044f9441abad313/plans/follow-ups/export-pattern-literal-replacement.md?plain=1),
      which held 3 of them, at lines 9, 62, and 116.
    - Main rewrote `plans/follow-ups/installed-module-watch-paths.md` in #384
      and #385. Its two recorded pointers,
      `crates/mokly-render/src/bundle.rs:177` at lines 8 and 30 of the
      [earlier version](https://github.com/mokly-ai/mokly/blob/a2f61eb53ddaa76f5ce08b60a30932207f5b6ebc/plans/follow-ups/installed-module-watch-paths.md?plain=1),
      are no longer in the item.
  - The plan reuse change on branch
    `calummoore/mokly-plan-reuse-editor-files-2-4oor` closed 6 more. It
    completed and deleted the
    [editor invalidation item at `3450ee997`](https://github.com/mokly-ai/mokly/blob/3450ee9970a80d21c39cc29a7d8a92fb18165e64/plans/follow-ups/serve-plan-editor-invalidation.md?plain=1),
    which held them at lines 8, 9, 10, 47, 49, and 51 on 2026-11-21.
  - The **Location** held the other 41 pointers in 9 items when this item
    was added. Then main and the folder evidence branch had left these items
    unchanged since the merge base. The one exception was a two-line change
    of `stylesheet-roots-span-parent.md`, which kept its recorded line 9. So
    the item lines were exact then. No later check confirmed the cited source
    lines.
  - Later edits of these items, from their Git history:
    - #408 changed two other lines of `css-bundling-global-pool.md` in place.
    - #448 replaced line 54 of `ancestor-churn-disables-durable-capture.md`
      with three lines. So its pointers at the recorded item lines 68, 70,
      72, and 74 moved to lines 70, 72, 74, and 76. The **Location** gives
      the new lines.
    - The plan reuse change edited `ancestor-churn-disables-durable-capture.md`
      and `marked-package-entry-targets.md`, and it moved no cited line. It
      changed the text at the cited lines 10, 11, and 99 of
      `marked-package-entry-targets.md`, and no cited line of the other item.
    - Nobody checked the cited source lines after these edits.
  - The record started in `plans/follow-ups/follow-up-line-pointer-drift.md`.
    Main deleted that item in #410 on 2026-11-20, after it re-anchored the
    two pointers that the item itself named, with a symbol beside each. The
    [deleted drift item at `b3f753722`](https://github.com/mokly-ai/mokly/blob/b3f753722c31afb718f7188386c11a1cfc92cfda/plans/follow-ups/follow-up-line-pointer-drift.md?plain=1)
    keeps the earlier history of the record. This item carries only the
    open pointers that the folder evidence branch moved.
  - The restored bundle reuse change (#465) added request pins and two seed
    install methods to `crates/mokly-sidecar/src/pool_bundle_cache.rs`. Its
    review of 2026-11-21 found 7 pointers into that file, in 3 items, that
    were already wrong on `main` before the change and moved further with
    it. Their targets at the head of that change, `05c7fe4d6`:
    - `flaky-warm-bundle-cache-no-record.md:13` cites lines 41 to 150 for
      the bundle cache code of the pool. That code is now at lines 17 to 187,
      from `BundleAttempt` to the end of `complete_bundle`.
    - `flaky-warm-bundle-cache-no-record.md:70` cites lines 131 to 143 for
      the save of `complete_bundle`. It is now at lines 173 to 185.
    - `flaky-warm-bundle-cache-no-record.md:72` cites line 62 for the load
      in `seed_bundle`, and its next sentence cites line 63 for the cause.
      They are now at lines 107 and 108.
    - Resolved on 2026-11-25: the flaky-test branch deleted
      `flaky-warm-bundle-cache-no-record.md`, because it fixed that flake.
      Its three pointers above need no fix.
    - `serve-pause-warm-head.md:10` and line 45 cite line 62 for the load in
      `seed_bundle`. It is now at line 107.
    - `sequential-evidence-capture-cost.md:14` and line 87 cite lines 111 to
      123 for the save of `complete_bundle`. It is now at lines 173 to 185.
  - The warm edit bundle change of 2026-11-22 added the source digest
    boundary to `crates/mokly-sidecar/src/pool.rs`. Its review found 4
    pointers into that file, in 2 items, that were already wrong at its merge
    base `249fa1aa5` and moved further with it. Their targets at the head of
    that change:
    - `serve-sidecar-prestart.md:7` and line 26 cite lines 75 and 119 for
      `acquire` and `spawn`. `Pool::acquire` is now at
      `crates/mokly-sidecar/src/pool_leases.rs:16`, and `Pool::spawn` at
      `crates/mokly-sidecar/src/pool.rs:122`.
    - `sidecar-loaded-state-selection.md:10` and line 41 cite line 171 for
      the slot that goes back to the idle queue when its request ends. That
      push is now in `Pool::release`, at line 215.
    - Resolved on 2026-12-01: the perf follow-up refresh re-anchored the 2
      pointers of `serve-sidecar-prestart.md`, as the next record says. They
      need no fix.
    - Resolved on 2026-12-02: the branch
      `calummoore/remote-cache-feature-jkjb` re-anchored the 2 pointers of
      `sidecar-loaded-state-selection.md`, now at its lines 11 and 43. They
      cite `crates/mokly-sidecar/src/pool.rs:220` in `Pool::release`, with
      the symbol beside them. They need no fix.
  - On 2026-12-01, the perf follow-up refresh on branch
    `calummoore/perf-follow-ups-uoil` re-anchored 11 recorded pointers, with
    a symbol beside each. They were the 7 pointers of
    `ancestor-churn-disables-durable-capture.md`, the 2 of
    `css-bundling-global-pool.md`, and the 2 of `serve-sidecar-prestart.md`.
  - The fresh checks of the same refresh found 5 more stale pointers that
    this item records, at `main` commit `66b35ddd8`:
    - `serve-postcompile-import-proof-cost.md:16` cites
      `packages/mokly/src/sidecar/native-plan.ts:146` for
      `classifyNativeTarget`. It is now at line 185.
    - `macos-stop-mid-walk-orphans.md:14` and line 77 cite
      `crates/mokly-platform/src/unix.rs:67` to line 72 for the subreaper
      call. The `PR_SET_CHILD_SUBREAPER` call is now at line 74.
    - `config-repeated-key-evidence.md:6` and line 17 cite `readConfig` at
      `packages/mokly/src/sidecar/config-inputs.ts:131`. #501 moved it into
      `ConfigChain`, and `ConfigChain.readConfig` is now at line 168.
    - The recorded pointers `marked-package-entry-targets.md:11` and line 102
      cite `ConfigInputs.manifest` at
      `packages/mokly/src/sidecar/config-inputs.ts:47` to line 56. It is now
      at line 65.
  - The fix round of the review of the same refresh found 3 more stale
    pointers, at `main` commit `cced4990a`:
    - `serve-postcompile-import-proof-cost.md:14` cites
      `packages/mokly/src/sidecar/bundle.ts:258` for the call of the proof.
      The `relative.verify` call is now at line 263.
    - `eager-claim-slot-ranking.md:8` cites
      `crates/mokly-sidecar/src/pool_eager.rs:31` for the slot choice of
      `eager_claim`. #479 added lines above it, and the `eligible` choice is
      now at line 34.
    - `background-walk-records-from-kept-facts.md:9` cites
      `crates/mokly-graph/src/session_render.rs:55` for `finish_artifact`.
      `Session::finish_artifact` now starts at line 59.
    - Resolved on 2026-12-02: the branch `calummoore/remote-cache-feature-jkjb`
      re-anchored the pointer of `background-walk-records-from-kept-facts.md:9`
      on `Session::finish_artifact`, with the symbol beside it. That pointer
      needs no fix.
  - The fresh checks of the links of the same refresh found 5 more stale
    pointers, at `main` commit `cced4990a`:
    - `release-cleanup-replace-helper.md:7` cites
      `crates/mokly-sidecar/src/pool_releases.rs:137` for `clean_idle`. It is
      now at line 109.
    - `render-store-idle-work-owners.md:11` and line 69 cite
      `crates/mokly-server/src/work_delivery.rs:50` for `asset_delivery`.
      Line 50 is the lease of `prepared_file_delivery`. `asset_delivery`
      starts at line 79 and takes its lease at line 84.
    - `render-store-idle-work-owners.md:12` and line 70 cite
      `crates/mokly-server/src/work.rs:146` for `authored`. Line 146 is in
      `generated`, and `authored` starts at line 163.
  - The finding checks of round 1 of the review of branch
    `calummoore/remote-cache-feature-jkjb` found 3 more stale line pointers in
    2 items on 2026-12-02, at its commit `d50477642`. The cited source lines
    did not change since `main` commit `0af02ed9a`:
    - `authored-asset-generation-race.md:7` and line 27 cite
      `crates/mokly-server/src/backend.rs:186` for the `contains_public_file`
      check. Line 186 is in `preview`. The check is in
      `GraphDocuments::authored_request`, at lines 178 and 179.
    - `early-base-capture-evicted-results.md:219` cites `remaining` at
      `crates/mokly-graph/src/collection.rs:20`. `ComparisonCollector::remaining`
      is at line 26. The check found this pointer at line 213 of the item.
  - The follow-up agent of the same review found 2 commit names in 1 item
    that do not resolve:
    - `fallback-keys-checkout-folder.md:38` and line 171 name commit
      `337a645c`, which does not resolve in this repository. The commit that
      keys render environments without the checkout folder is `3378cb3ba`.
  - The item check of the fixes of the same review, and the fixes of its
    reports, found 11 more stale references in 5 items on 2026-12-02, at the
    branch commit `f5754f8d5`. The branch did not move these cited lines, so
    `main` has the same stale references:
    - `duplicate-head-closure-walk.md:12` cites
      `crates/mokly-compare/src/comparison_resources.rs:43` and `:48` for the
      closure reads of the compared views. They are now at lines 47 and 55,
      `before.closure` and `after.closure` in `comparison_resources::closures`.
      Line 43 reads a retained recipe.
    - `duplicate-head-closure-walk.md:15` cites
      `crates/mokly-server/src/comparison_graph.rs:202-208` for
      `FrozenResources::closure`. It is now at lines 237 to 243.
    - `static-evidence-callback-boundary.md:13` and line 70 cite
      `crates/mokly-graph/src/types.rs:111` for
      `RenderGeneration::prefetch_comparison`. It is now at line 132. Line 111
      is `read_background`.
    - `static-evidence-callback-boundary.md:14` and line 39 cite
      `crates/mokly-graph/src/document_composition.rs:16` for the function
      that composes each document. `document_composition::document` is now at
      line 17. Line 16 is blank.
    - `base-cache-lock-file-growth.md:8` and line 32 cite
      `crates/mokly-platform/src/locks.rs:40` to line 59 for `acquire`. It is
      now at lines 48 to 67.
    - `base-cache-lock-file-growth.md:56` cites
      `crates/mokly-compare/src/cache.rs:38` to line 52 for `DiskCache::lock`.
      It is now at lines 39 to 53.
    - `workspace-pane-mockup-lacks-role.md:6` cites
      `packages/app/src/settings/panes/workspace-pane.tsx:228-241` for the
      role fact of the app. These lines hold the save control and the projects
      section. The role fact is at line 167, and its loading placeholder at
      line 227.
    - The same item line cites
      `docs/mockups/src/screens/product/settings/workspace-pane.tsx:73-100`
      for the drawn facts. These lines hold the error state and the screen
      export. `docs/mockups/src/screens/product/settings/workspace-form.tsx`
      now draws the facts: Plan at line 81, Slug at line 83, and GitHub
      accounts at line 95.
    - `document-other-scheme-change-mark.md:7` cites
      `docs/protocol/mokly-viewer-appearance.md:57-60` for the change mark of
      another scheme. That range never held the whole rule. The rule spans
      lines 55 to 61, and the page did not change since commit `6d4f4f6cf`
      added the item.
  - The workspace orchestrator's call of 2026-11-20: record these pointers,
    so that one later change updates the line references together. A fix in
    the folder evidence branch was rejected, because it adds a scope round
    of about thirty minutes before the final gate. The behaviour prose stays
    correct, and the cited source files resolve.
  - The shared `documentation` skill already holds the wider rule for this
    class: a doc that contradicts the changed code gets fixed, and a change
    that removes or renames a name searches `docs/`, `plans/`, and every
    `README.md` for it.
  - That rule does not cover a line that moves while its name stays.
    `plans/follow-ups/follow-up-pointer-form.md` proposes a rule of the shared
    skills for that case.
- **Problem:** 64 item lines in 21 follow-up items hold a stale reference, as
  the **Location** lists:
  - On 61 lines, a line pointer cites a code or doc place that moved.
  - On 1 line, a range never held its whole rule.
  - On 2 lines, a commit name does not resolve.
  - Before 2026-12-02 the record listed 51 line pointers in 16 items: 38 from
    the earlier checks and 13 from the 2026-12-01 refresh. The branch
    `calummoore/remote-cache-feature-jkjb` fixed 3 of them. Its review and
    its item check added 16 stale references, as the Background records.
- **Impact if no action:** A reader who follows such a pointer opens the
  wrong code and must search for the target. A wrong pointer can also
  mislead a fix.
- **Root question:** How do the affected items get true source pointers again
  after the code moved?
- **Options:**
  - **A.** In a later branch, re-anchor the remaining pointers at that branch's
    commit. Cost: the next move can break them again. Effort: Small.
  - **B.** Apply A, and name the symbol beside each pointer, as #410 did. A
    reader then finds a moved target by its name, and a search for the name
    finds the pointer. Cost: the lines can still drift. Effort: Small.
  - **C.** Leave the pointers. The prose stays correct, and the cited files
    resolve, but a reader opens the wrong lines. Effort: Small.
- **Left out:**
  - A proposal to the shared skills repository, such as anchors on a file
    and a symbol, because `plans/follow-ups/follow-up-pointer-form.md` holds
    it. The `documentation` skill searches `plans/` for a name that a change
    removes or renames, as the Background says, but no rule covers a line
    that moves.
  - A repository check that resolves each line pointer under `plans/`: it is
    a new gate, so it needs the user. It also cannot tell a moved target from
    a line that still exists.
- **Wider fix:** None in this item. For a name that a change removes or
  renames, the `documentation` skill holds the wider rule, as the Background
  says. For a line that moves while its name stays,
  `plans/follow-ups/follow-up-pointer-form.md` holds the wider fix, a rule of
  the shared skills that waits for the user.
- **Previous examples:**
  - Commit `6e02b32dd` of 2026-11-01 re-anchored line pointers in
    `plans/follow-ups/nested-own-preview-matches.md` after code moved.
  - On 2026-11-18, the branch
    `calummoore/fu-linked-renderer-stylesheet-root-crva` re-anchored 27
    pointers that its change shifted in nine items.
  - On 2026-11-19, the branch `calummoore/mokly-return-warmup` re-anchored
    the seven pointers that it moved, with a symbol beside each.
  - On 2026-11-20, #410 re-anchored two stale pointers with a symbol beside
    each.
  - On 2026-12-02, the branch `calummoore/remote-cache-feature-jkjb`
    re-anchored pointers with a symbol beside each. Its own commits had moved
    most of them:
    - Its review fixes re-anchored the pointers that commit `750148f8e` had
      shifted in four items: `early-base-capture-evicted-results.md`,
      `background-walk-records-from-kept-facts.md`,
      `watch-resource-attach-gap.md`, and the `Session::contains_public_file`
      pointer of `authored-asset-generation-race.md`.
    - The fixes of its item check re-anchored 9 pointers in 5 items that
      commit `750148f8e` had written and commit `049aee8d7` had then moved:
      `duplicate-head-closure-walk.md`,
      `serve-pass-rereads-unchanged-pages.md`,
      `static-evidence-callback-boundary.md`,
      `native-html-head-usage-overhead.md`, and
      `removed-detail-usage-restore.md`.
    - The same fixes put the symbol beside the pointers of
      `sidecar-loaded-state-selection.md`. They also re-anchored the render
      writer pointers that the branch had moved in
      `render-writer-test-waits-without-exit.md`,
      `serve-ready-delta-after-snapshot-reads.md`, and
      `render-store-inventory-cancel-drops-fault.md`.
    - They re-anchored two pointers of `base-cache-lock-file-growth.md`: the
      `Lease` pointer, which the branch had moved, and the entry lock of
      `DiskCache::build`, which was already wrong on `main`.
- **Related:**
  - `plans/follow-ups/follow-up-pointer-form.md`: the wider fix of this class.
    Under its option B, a code place has a file and a symbol and no line, so
    the fix of this item drops each stale line in place of a new anchor.
  - `plans/follow-ups/confined-inputs-line-references.md`: the same class. It
    records two line ranges of `docs/protocol/mokly-sidecar-postcss.md` that
    moved under `plans/follow-ups/confined-postcss-inputs.md`. Its option B
    replaces them with links to the section anchors.
- **Recommendation:** B. It fixes the remaining pointers and keeps them
  easy to find after the next move.
- **Action:** fix after merge, apply B, because the workspace orchestrator
  chose on 2026-11-20 to record these pointers instead of a fix in the
  folder evidence branch, to avoid a scope round of about thirty minutes
  before the final gate.
