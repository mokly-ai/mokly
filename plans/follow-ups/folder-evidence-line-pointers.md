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
  its review. Widened on 2026-12-02 by the heap growth follow-up of #662 on
  branch `calummoore/sidecar-heap-growth-follow-up-577u`, whose review and
  records listed 6 more stale pointers in 4 items.
- **Location:** `plans/follow-ups/sequential-evidence-capture-cost.md:10`,
  lines 11, 12, 13, 14, 54, 59, 69, 78, 81, 83, 87, and 218,
  `plans/follow-ups/bundle-recipe-query-suffix.md:7`, line 8, and line 28,
  `plans/follow-ups/jsconfig-resolution-input.md:13`, lines 53, 59, and 70,
  `plans/follow-ups/marked-package-entry-targets.md:10`, lines 11, 78, 79,
  99, and 102,
  `plans/follow-ups/marked-reuse-link-retarget.md:11`, lines 12, 50, and 55,
  `plans/follow-ups/stylesheet-roots-span-parent.md:9`,
  `plans/follow-ups/serve-pause-warm-head.md:10` and line 45,
  `plans/follow-ups/sidecar-loaded-state-selection.md:10` and line 41,
  `plans/follow-ups/serve-postcompile-import-proof-cost.md:14` and line 16,
  `plans/follow-ups/config-repeated-key-evidence.md:6` and line 17,
  `plans/follow-ups/eager-claim-slot-ranking.md:8`,
  `plans/follow-ups/background-walk-records-from-kept-facts.md:9`,
  `plans/follow-ups/release-cleanup-replace-helper.md:7`,
  `plans/follow-ups/render-store-idle-work-owners.md:11`, lines 12, 69, and
  70, `plans/follow-ups/esbuild-memory-after-bundle.md:11` and line 35,
  `plans/follow-ups/large-benchmark-sampling-cleanup.md:35`, and
  `plans/follow-ups/capture-totals-use-extra-handoff.md:6`.
- **Reason:** The workspace orchestrator chose on 2026-11-20 to record these
  pointers and not to fix them in the folder evidence branch, because the
  fix adds a scope round of about thirty minutes before the final gate.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Line pointer:** a `path:line` code span in a follow-up item under
    `plans/follow-ups/` that names a place in the code.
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
      72, and 74 moved to lines 70, 72, 74, and 76. The refresh of 2026-12-01
      below re-anchored them, so the **Location** no longer lists that item.
    - The plan reuse change edited `ancestor-churn-disables-durable-capture.md`
      and `marked-package-entry-targets.md`, and it moved no cited line. It
      changed the text at the cited lines 10, 11, and 99 of
      `marked-package-entry-targets.md`, and no cited line of the other item.
    - Nobody checked the cited source lines after these edits.
  - Resolved on 2026-12-02: #667, commit `deb0bcc13`, re-anchored the three
    recorded pointers of `fallback-keys-checkout-folder.md`. At `7701d9834`
    its line 10 cites `packages/mokly/src/sidecar/bundle-recipe.ts:217`, its
    line 73 cites `generationId` at `packages/mokly/src/sidecar/compiled.ts:33`,
    and its line 75 cites lines 217 to 229 of `bundle-recipe.ts`, the
    compilation identity. Each holds its target, so the **Location** no
    longer lists them.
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
    it. Their targets at the head of #465:
    - `flaky-warm-bundle-cache-no-record.md:13` cites lines 41 to 150 for
      the bundle cache code of the pool. That code was at lines 17 to 187,
      from `BundleAttempt` to the end of `complete_bundle`.
    - `flaky-warm-bundle-cache-no-record.md:70` cites lines 131 to 143 for
      the save of `complete_bundle`. It was at lines 173 to 185.
    - `flaky-warm-bundle-cache-no-record.md:72` cites line 62 for the load
      in `seed_bundle`, and its next sentence cites line 63 for the cause.
      They were at lines 107 and 108.
    - Resolved on 2026-11-25: the flaky-test branch deleted
      `flaky-warm-bundle-cache-no-record.md`, because it fixed that flake.
      Its three pointers above need no fix.
    - `serve-pause-warm-head.md:10` and line 45 cite line 62 for the load in
      `seed_bundle`. It was at line 107, and it is there at `7701d9834` too.
    - `sequential-evidence-capture-cost.md:14` and line 87 cite lines 111 to
      123 for the save of `complete_bundle`. It was at lines 173 to 185. At
      `7701d9834` it is at lines 168 to 180.
  - The warm edit bundle change of 2026-11-22 added the source digest
    boundary to `crates/mokly-sidecar/src/pool.rs`. Its review found 4
    pointers into that file, in 2 items, that were already wrong at its merge
    base `249fa1aa5` and moved further with it. Their targets at the head of
    that change:
    - `serve-sidecar-prestart.md:7` and line 26 cite lines 75 and 119 for
      `acquire` and `spawn`. `Pool::acquire` is now at
      `crates/mokly-sidecar/src/pool_leases.rs:16`, and `Pool::spawn` at
      `crates/mokly-sidecar/src/pool.rs:122`.
    - `sidecar-loaded-state-selection.md:10` and line 41 cited line 171 for
      the slot that goes back to the idle queue when its request ends. That
      push was then in `Pool::release`, at line 215. Since #662 on
      2026-12-02, both lines cite `pool.rs:173`. On `main` at `ddb4bd310` and
      on the serial-work branch, the push `state.available.push_back(index)`
      is at line 220 of `Pool::release`.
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
  - On 2026-12-02, the review of the heap growth follow-up of #662 and its
    finding checks found 4 more stale pointers, and the records of that
    review found 2 more. Their targets at `main` commit `deb0bcc13`:
    - `esbuild-memory-after-bundle.md:11` and line 35 cite
      `docs/protocol/mokly-sidecar-memory.md:4` for the 1 GiB memory limit.
      Line 4 is now in the page introduction. The sentence "The memory limit
      is 1 GiB of resident memory" is at line 9.
    - `large-benchmark-sampling-cleanup.md:35` cites
      `crates/mokly-sidecar/src/process_factory.rs:107` for the call of
      `ProcessGroups::configure`. #662 wrote line 107, but the call
      `self.groups.configure(&mut command)` was already at line 121 then.
    - `large-benchmark-sampling-cleanup.md:36` cites
      `crates/mokly-platform/src/unix.rs:63-64` for `setsid`. The call
      `libc::setsid()` is now at line 67.
    - `capture-totals-use-extra-handoff.md:6` cites
      `crates/mokly-cli/src/render_runtime.rs:133` to `:154` for the wiring
      of `Services.counts`. #662 edited that line, but it kept `:133` to
      `:154` while the code was at lines 150 to 175. The call
      `capture_reporting(workers, phases)` is now at line 150, the `counts`
      field of the returned `Services` at line 156, and
      `fn capture_reporting` at lines 161 to 175.
    - `package-report-parent-watchdog.md:6` cited
      `scripts/release/package_reports.mjs:34` for `validateCliReport`. The
      function now starts at line 61, and the item points there.
  - On 2026-12-03, the branch
    `calummoore/conductive-core-frees-memory-without-ibql` moved the lines of
    `crates/mokly-platform/src/unix.rs` and re-anchored three recorded
    pointers into that file. `macos-stop-mid-walk-orphans.md:14` and line 77
    now cite line 73 to line 77 for the subreaper call.
    `large-benchmark-sampling-cleanup.md:36` now cites line 70 for `setsid`.
  - The workspace orchestrator's call of 2026-11-20: record these pointers,
    so that one later change updates the line references together. A fix in
    the folder evidence branch was rejected, because it adds a scope round
    of about thirty minutes before the final gate. The behaviour prose stays
    correct, and the cited source files resolve.
  - The shared `documentation` skill fixes a doc that contradicts the
    changed code, and a change that removes or renames a name searches
    `docs/`, `plans/`, and every `README.md` for it. No rule covers a cited
    line that only moved, as `follow-up-pointers-anchor-on-symbols.md`
    records.
- **Problem:** This inventory recorded 57 pointers in 20 follow-up items
  that cited wrong source lines, mostly because the code moved. Of the first
  52 pointers, 41 came from the original inventory, 7 from #465, and 4 from
  the warm edit change. Of those 52, 38 remained before the fallback repair.
  The perf follow-up refresh of 2026-12-01 found 13 more, and the heap growth
  follow-up of #662 found the other 6. The repairs in
  `fallback-keys-checkout-folder.md` and `package-report-parent-watchdog.md`
  leave 53 pointers in 18 items. The repairs of 2026-12-03 in
  `macos-stop-mid-walk-orphans.md` and `large-benchmark-sampling-cleanup.md`
  leave 50 pointers in 17 items.
- **Impact if no action:** A reader who follows such a pointer opens the
  wrong code and must search for the target. A wrong pointer can also
  mislead a fix.
- **Root question:** How do these 17 items get true source pointers again
  after the code moved?
- **Options:**
  - **A.** In a later branch, re-anchor the 50 pointers that are still wrong
    at that branch's commit. Cost: the next move can break them again.
    Effort: Small.
  - **B.** Apply A, and name the symbol beside each pointer, as #410 did. A
    reader then finds a moved target by its name, and a search for the name
    finds the pointer. Cost: the lines can still drift. Effort: Small.
  - **C.** Leave the pointers. The prose stays correct, and the cited files
    resolve, but a reader opens the wrong lines. Effort: Small.
- **Left out:**
  - A proposal to the shared skills repository, such as anchors on a file
    and a symbol: `follow-up-pointers-anchor-on-symbols.md` holds that
    decision for the whole class.
  - A repository check that resolves each line pointer under `plans/`: it is
    a new gate, so it needs the user. It also cannot tell a moved target from
    a line that still exists.
- **Wider fix:** None in this item.
  `plans/follow-ups/follow-up-pointers-anchor-on-symbols.md` holds the wider
  fix of this class, symbol anchors in the shared `plans` skill, and it
  waits for the user.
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
- **Related:**
  - [follow-up-pointers-anchor-on-symbols.md](./follow-up-pointers-anchor-on-symbols.md):
    the same class. It proposes symbol anchors in the shared `plans` skill,
    so that new items stop adding hand-written lines.
  - [serial-work-moved-pointers.md](./serial-work-moved-pointers.md): the
    same class and the same fix. It records the pointers whose targets the
    serial-work change, as narrowed on 2026-12-06, moves. Its first record
    started in this item. One branch can fix both items.
  - [confined-inputs-line-references.md](./confined-inputs-line-references.md):
    the same class and the same fix, an item that cites lines that a later
    change moved. Its option B replaces line ranges with section links.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md):
    the same class of stale item text. Its option D lists the items whose
    **Location** names a file that a change edits, so it finds such moves
    when the moving change runs it.
  - [follow-up-text-errors-2026-11-22.md](./follow-up-text-errors-2026-11-22.md):
    the same class. It records one more stale pointer:
    `serve-watch-candidate-plan-cost.md:23` cites
    `crates/mokly-cli/src/serve_rebuild_action.rs:75`, and the call is at
    line 78. One branch can fix that pointer with the pointers here.
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md):
    the same class for protocol pages. Its option B lists the items that cite
    a changed line range of a protocol page, such as the pointers of
    `esbuild-memory-after-bundle.md` into `docs/protocol/mokly-sidecar-memory.md`.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same class, for line pointers into protocol pages. That item asks the
    user for a rule of the shared skills. Under it, an item points to each
    protocol rule with a section link and the opening words of the rule.
    `follow-up-pointers-anchor-on-symbols.md` holds the rule proposal for
    code pointers. One branch can fix the code pointers here and
    the protocol pointers of the same items under that answer. Neither item
    waits for the other.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md) and
    [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    the same class and the same fix, for 16 other items and more. Their
    recommended option also re-anchors each moved code pointer with a symbol
    beside it. One branch can fix all three items.
  - [closure-read-items-stale-facts.md](./closure-read-items-stale-facts.md)
    and [follow-up-text-errors-2026-12-03.md](./follow-up-text-errors-2026-12-03.md):
    the same class and the same fix, for the stale facts and line pointers of
    other items. One branch can fix all three items.
- **Recommendation:** B. It fixes the 50 remaining pointers and keeps them
  easy to find after the next move.
- **Action:** fix after merge, apply B, because the workspace orchestrator
  chose on 2026-11-20 to record these pointers instead of a fix in the
  folder evidence branch, to avoid a scope round of about thirty minutes
  before the final gate.
