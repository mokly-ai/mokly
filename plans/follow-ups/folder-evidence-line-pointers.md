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
  records listed 6 more stale pointers in 4 items. Widened on 2026-12-08 by
  the head-only view pass branch
  `calummoore/build-head-only-builds-in-the-view-pass-a4qm`, whose code
  changes moved 89 more pointers in 39 items, because a fix in that branch
  reaches 39 items outside its diff.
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
  `plans/follow-ups/large-benchmark-sampling-cleanup.md:35`, and the 39 items
  of 2026-12-08: `plans/follow-ups/base-read-cause-unknown.md:85`, `plans/follow-ups/capture-batch-test-ignores-workers.md:17`, `plans/follow-ups/cold-start-base-overlap-memory.md:6`, `plans/follow-ups/compare-readme-copies-lead-read-rules.md:10`, `plans/follow-ups/configured-sidecar-storybook-term-unused.md:53`, `plans/follow-ups/css-bundling-global-pool.md:37`, `plans/follow-ups/css-root-route-diagnostic.md:49`, `plans/follow-ups/eager-base-competes-with-head-usage.md:201`, `plans/follow-ups/eager-base-warm-readiness-cost.md:75`, `plans/follow-ups/early-base-capture-evicted-results.md:19`, `plans/follow-ups/embedded-document-closures.md:79`, `plans/follow-ups/entry-changes-move-every-javascript-key.md:61`, `plans/follow-ups/equal-key-reads-decode-second-copy.md:7`, `plans/follow-ups/finalized-artifact-mutation.md:26`, `plans/follow-ups/follow-up-checks-miss-claim-conditions.md:56`, `plans/follow-ups/follow-up-text-errors-2026-12-03.md:53`, `plans/follow-ups/indexed-results-helper.md:9`, `plans/follow-ups/installed-module-watch-paths.md:154`, `plans/follow-ups/kept-head-view-trace-count.md:10`, `plans/follow-ups/native-html-head-usage-overhead.md:6`, `plans/follow-ups/pass-writer-repeats-equality-check.md:8`, `plans/follow-ups/postcss-request-order-varies.md:7`, `plans/follow-ups/projection-hint-forwarding-untested.md:6`, `plans/follow-ups/rebuild-rehashes-unchanged-resources.md:204`, `plans/follow-ups/removed-detail-usage-restore.md:94`, `plans/follow-ups/render-document-span-counts-cache-hits.md:11`, `plans/follow-ups/scripts-off-flag-record.md:9`, `plans/follow-ups/serve-head-reads-base-renders.md:9`, `plans/follow-ups/serve-keeps-stale-dependency-usage.md:127`, `plans/follow-ups/sidecar-heap-growth-startup-untested.md:36`, `plans/follow-ups/sidecar-watchdog-rejects-v8-flags.md:45`, `plans/follow-ups/signal-fault-plain-mode-parameter.md:6`, `plans/follow-ups/static-evidence-callback-boundary.md:101`, `plans/follow-ups/timing-reason-names-shared-list.md:6`, `plans/follow-ups/unread-comparison-snapshots.md:74`, `plans/follow-ups/validation-identity-holds-input-lock.md:23`, `plans/follow-ups/vite-items-stale-facts.md:100`, `plans/follow-ups/vite-static-build-input-evidence.md:14`, `plans/follow-ups/warning-codes-need-store-entries.md:20`.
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
    - `capture-totals-use-extra-handoff.md:6` cited
      `crates/mokly-cli/src/render_runtime.rs:133` to `:154` for the wiring
      of `Services.counts`. The head-only view pass deleted that wiring and
      that item, so the pointer needs no fix.
    - `package-report-parent-watchdog.md:6` cited
      `scripts/release/package_reports.mjs:34` for `validateCliReport`. The
      function now starts at line 61, and the item points there.
  - On 2026-12-03, the branch
    `calummoore/conductive-core-frees-memory-without-ibql` moved the lines of
    `crates/mokly-platform/src/unix.rs` and re-anchored three recorded
    pointers into that file. `macos-stop-mid-walk-orphans.md:14` and line 77
    now cite line 73 to line 77 for the subreaper call.
    `large-benchmark-sampling-cleanup.md:36` now cites line 70 for `setsid`.
  - On 2026-12-08, the head-only view pass branch
    `calummoore/build-head-only-builds-in-the-view-pass-a4qm` moved lines in
    25 source files of `mokly-cli`, `mokly-compare`, `mokly-graph`, and
    `mokly-static`, and in `tests/static_recovery_signals.test.ts`. The
    pointers below cite those files at their lines on `main` at `c9e86a6cb`.
    Each new value is the line at commit `3a0266b27` that holds the same
    code. Four pointers name a line whose code the branch changed, so the
    fixing branch finds their target by content.
    - `base-read-cause-unknown.md`: line 85, `crates/mokly-cli/src/build_changes.rs:59` names a line whose code changed; find it by content.
    - `capture-batch-test-ignores-workers.md`: line 17, `crates/mokly-compare/src/comparison_capture.rs:109` is now `:81`.
    - `cold-start-base-overlap-memory.md`: line 28, `crates/mokly-cli/src/render_runtime.rs:133` is now `:129`; line 6, `crates/mokly-cli/src/render_runtime.rs:133` is now `:129`.
    - `compare-readme-copies-lead-read-rules.md`: line 10, `crates/mokly-compare/src/pass_lead_buffer.rs:18` is now `:22`; line 36, `pass_lead_buffer.rs:18` is now `:22`.
    - `configured-sidecar-storybook-term-unused.md`: line 53, `crates/mokly-cli/src/serve_services.rs:232` is now `:231`.
    - `css-bundling-global-pool.md`: line 37, `crates/mokly-cli/src/render_runtime.rs:137` is now `:133`; line 79, `crates/mokly-graph/src/workers.rs:184` is now `:179`.
    - `css-root-route-diagnostic.md`: line 49, `crates/mokly-cli/src/build_changes.rs:59-70` names a line whose code changed; find it by content.
    - `eager-base-competes-with-head-usage.md`: line 201, `crates/mokly-cli/src/render_runtime.rs:134` is now `:130`.
    - `eager-base-warm-readiness-cost.md`: line 75, `crates/mokly-cli/src/serve_services.rs:236-238` is now `:235-237`.
    - `early-base-capture-evicted-results.md`: line 19, `crates/mokly-graph/src/workers.rs:125` is now `:120`; line 225, `crates/mokly-graph/src/collection.rs:24-28` is now `:18-22`; line 58, `evaluation.rs:79` is now `:81`; line 62, `evaluation.rs:85` is now `:87`; line 66, `evaluation.rs:119` is now `:121`; line 69, `crates/mokly-cli/src/render_runtime.rs:38-42` is now `:36-40`; line 89, `crates/mokly-cli/src/capture_workers.rs:53` is now `:50`; line 94, `crates/mokly-graph/src/collection_jobs.rs:105-110` is now `:101-106`; line 96, `crates/mokly-graph/src/collection_jobs.rs:155` is now `:151`; line 98, `crates/mokly-graph/src/collection_jobs.rs:191` is now `:187`.
    - `embedded-document-closures.md`: line 79, `crates/mokly-static/src/assembly_pass.rs:85-87` is now `:97-99`.
    - `entry-changes-move-every-javascript-key.md`: line 61, `crates/mokly-graph/src/cache_handle.rs:58-80` is now `:71-93`.
    - `equal-key-reads-decode-second-copy.md`: line 10, `crates/mokly-graph/src/cache_handle.rs:58-80` is now `:71-93`; line 27, `crates/mokly-graph/src/cache_handle.rs:63-78` is now `:76-91`; line 27, `crates/mokly-graph/src/view_validation.rs:104-112` is now `:111-119`; line 29, `view_validation.rs:113-115` is now `:120-122`; line 34, `crates/mokly-graph/src/cache_handle.rs:58-80` is now `:71-93`; line 39, `crates/mokly-graph/src/cache_handle.rs:63-78` is now `:76-91`; line 39, `crates/mokly-graph/src/cache_handle.rs:82-86` is now `:95-99`; line 7, `crates/mokly-graph/src/view_validation.rs:95-117` is now `:102-124`; line 8, `crates/mokly-graph/src/evaluation.rs:78-102` is now `:80-104`.
    - `finalized-artifact-mutation.md`: line 26, `crates/mokly-cli/src/_tests_/static_build/support.rs:64` is now `:58`.
    - `follow-up-checks-miss-claim-conditions.md`: line 56, `crates/mokly-cli/src/cancelled_work.rs:186-189` is now `:182-185`.
    - `follow-up-text-errors-2026-12-03.md`: line 195, `crates/mokly-compare/src/comparison.rs:60` is now `:65`; line 53, `crates/mokly-cli/src/render_runtime.rs:138-140` is now `:134-136`.
    - `indexed-results-helper.md`: line 34, `crates/mokly-graph/src/workers.rs:239-264` is now `:234-259`; line 37, `crates/mokly-cli/src/cancelled_work.rs:198-210` is now `:194-206`; line 9, `crates/mokly-graph/src/workers.rs:239` is now `:234`.
    - `installed-module-watch-paths.md`: line 154, `crates/mokly-cli/src/serve_services.rs:152` is now `:151`.
    - `kept-head-view-trace-count.md`: line 10, `crates/mokly-cli/src/serve_trace_fields.rs:116` is now `:126`.
    - `native-html-head-usage-overhead.md`: line 6, `crates/mokly-graph/src/workers.rs:202` is now `:197`.
    - `pass-writer-repeats-equality-check.md`: line 10, `crates/mokly-cli/src/build_changes.rs:143-152` is now `:207-216`; line 10, `crates/mokly-static/src/assembly_pass.rs:94` is now `:106`; line 11, `crates/mokly-static/src/assembly_pass.rs:85-87` is now `:97-99`; line 29, `crates/mokly-static/src/assembly_pass.rs:85-87` is now `:97-99`; line 34, `crates/mokly-compare/src/comparison_pipeline.rs:115` is now `:123`; line 57, `crates/mokly-compare/src/comparison_pipeline.rs:118-127` is now `:126-135`; line 8, `crates/mokly-compare/src/comparison_pipeline.rs:29-37` is now `:31-45`.
    - `postcss-request-order-varies.md`: line 7, `crates/mokly-graph/src/workers.rs:239` is now `:234`.
    - `projection-hint-forwarding-untested.md`: line 6, `crates/mokly-cli/src/cancelled_work.rs:86` is now `:85`.
    - `rebuild-rehashes-unchanged-resources.md`: line 204, `crates/mokly-graph/src/cache_handle.rs:97-103` is now `:110-116`.
    - `removed-detail-usage-restore.md`: line 94, `crates/mokly-graph/src/session_collection.rs:78-92` is now `:78-91`; line 96, `crates/mokly-graph/src/collection_jobs.rs:89-91` is now `:88-90`.
    - `render-document-span-counts-cache-hits.md`: line 11, `crates/mokly-cli/src/serve_trace_fields.rs:146` is now `:160`; line 24, `crates/mokly-cli/src/render_runtime.rs:44-50` is now `:42-48`; line 38, `serve_trace_fields.rs:146` is now `:160`; line 40, `serve_trace.rs:183-189` is now `:193-199`.
    - `scripts-off-flag-record.md`: line 10, `crates/mokly-compare/src/base_render.rs:118-134` is now `:119-135`; line 11, `crates/mokly-compare/src/base_render.rs:155` is now `:156`; line 9, `crates/mokly-compare/src/base_render.rs:50` is now `:51`.
    - `serve-head-reads-base-renders.md`: line 10, `crates/mokly-graph/src/evaluation.rs:136` is now `:138`; line 12, `crates/mokly-graph/src/session_collection.rs:98-100` is now `:97-99`; line 32, `crates/mokly-graph/src/evaluation.rs:123-125` is now `:125-127`; line 9, `crates/mokly-graph/src/cache_handle.rs:37-95` is now `:50-108`.
    - `serve-keeps-stale-dependency-usage.md`: line 127, `crates/mokly-cli/src/serve_services.rs:199` is now `:198`; line 139, `crates/mokly-compare/src/base_render.rs:123` is now `:124`.
    - `sidecar-heap-growth-startup-untested.md`: line 36, `crates/mokly-cli/src/render_runtime.rs:109` is now `:105`.
    - `sidecar-watchdog-rejects-v8-flags.md`: line 45, `crates/mokly-cli/src/render_runtime.rs:114-117` is now `:110-113`.
    - `signal-fault-plain-mode-parameter.md`: line 6, `tests/static_recovery_signals.test.ts:51` is now `:52`.
    - `static-evidence-callback-boundary.md`: line 101, `crates/mokly-cli/src/static_build.rs:229` names a line whose code changed; find it by content; line 151, `crates/mokly-compare/src/base_render.rs:55` is now `:56`; line 192, `crates/mokly-cli/src/build_changes.rs:118-128` is now `:165-175`; line 199, `crates/mokly-cli/src/static_build.rs:229` names a line whose code changed; find it by content.
    - `timing-reason-names-shared-list.md`: line 22, `crates/mokly-cli/src/serve_trace.rs:75` names a line whose code changed; find it by content; line 6, `crates/mokly-cli/src/serve_trace.rs:75` names a line whose code changed; find it by content.
    - `unread-comparison-snapshots.md`: line 153, `crates/mokly-static/src/assembly.rs:238-243` is now `:210-215`; line 74, `crates/mokly-static/src/assembly_pass.rs:85-87` is now `:97-99`; line 96, `crates/mokly-static/src/assembly.rs:238-243` is now `:210-215`; line 97, `assembly.rs:244-252` is now `:216-224`.
    - `validation-identity-holds-input-lock.md`: line 23, `crates/mokly-graph/src/workers.rs:265-273` is now `:260-268`; line 47, `crates/mokly-graph/src/workers.rs:265-273` is now `:260-268`; line 53, `crates/mokly-compare/src/comparison.rs:60` is now `:65`.
    - `vite-items-stale-facts.md`: line 100, `crates/mokly-cli/src/static_build.rs:207` is now `:205`.
    - `vite-static-build-input-evidence.md`: line 14, `crates/mokly-cli/src/static_build.rs:215` is now `:213`; line 150, `crates/mokly-cli/src/static_build.rs:215` is now `:213`; line 55, `crates/mokly-cli/src/static_build.rs:215` is now `:213`.
    - `warning-codes-need-store-entries.md`: line 20, `crates/mokly-cli/src/build.rs:128` is now `:168`.
  - The workspace orchestrator's call of 2026-11-20: record these pointers,
    so that one later change updates the line references together. A fix in
    the folder evidence branch was rejected, because it adds a scope round
    of about thirty minutes before the final gate. The behaviour prose stays
    correct, and the cited source files resolve.
  - The shared `documentation` skill already holds the wider rule for this
    class: a doc that contradicts the changed code gets fixed, and a change
    that removes or renames a name searches `docs/`, `plans/`, and every
    `README.md` for it.
- **Problem:** This inventory recorded 57 pointers in 20 follow-up items
  that cited wrong source lines, mostly because the code moved. It keeps
  38 of the 52 that this item first recorded. The perf follow-up refresh of
  2026-12-01 found 13 more, and the heap growth follow-up of #662 found the
  other 6. The pointer repairs in `fallback-keys-checkout-folder.md` and
  `package-report-parent-watchdog.md` leave 53 pointers in 18 items. The
  repairs of 2026-12-03 in `macos-stop-mid-walk-orphans.md` and
  `large-benchmark-sampling-cleanup.md` leave 50 pointers in 17 items. The
  head-only view pass deleted `capture-totals-use-extra-handoff.md`, which
  leaves 49 pointers in 16 items. The head-only view pass branch moved 89
  more pointers in 39 items, which gives 138 pointers in 55 items.
- **Impact if no action:** A reader who follows such a pointer opens the
  wrong code and must search for the target. A wrong pointer can also
  mislead a fix.
- **Root question:** How do these 55 items get true source pointers again
  after the code moved?
- **Options:**
  - **A.** In a later branch, re-anchor the 138 pointers that are still wrong
    at that branch's commit. Cost: the next move can break them again.
    Effort: Small.
  - **B.** Apply A, and name the symbol beside each pointer, as #410 did. A
    reader then finds a moved target by its name, and a search for the name
    finds the pointer. Cost: the lines can still drift. Effort: Small.
  - **C.** Leave the pointers. The prose stays correct, and the cited files
    resolve, but a reader opens the wrong lines. Effort: Small.
- **Left out:**
  - A proposal to the shared skills repository, such as anchors on a file
    and a symbol: the `documentation` skill already holds the wider rule for
    docs drift, so this item proposes no other wider fix.
  - A repository check that resolves each line pointer under `plans/`: it is
    a new gate, so it needs the user. It also cannot tell a moved target from
    a line that still exists.
- **Wider fix:** None. The shared `documentation` skill is the wider rule in
  force for this class.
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
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same class, for line pointers into protocol pages. That item asks the
    user for a rule of the shared skills. Under it, an item points to each
    protocol rule with a section link and the opening words of the rule. This
    item proposes no rule for code pointers, because the `documentation`
    skill holds the wider rule. One branch can fix the code pointers here and
    the protocol pointers of the same items under that answer. Neither item
    waits for the other.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md) and
    [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    the same class and the same fix, for 16 other items and more. Their
    recommended option also re-anchors each moved code pointer with a symbol
    beside it. One branch can fix all three items.
- **Recommendation:** B. It fixes the 138 remaining pointers and keeps them
  easy to find after the next move.
- **Action:** fix after merge, apply B, because the workspace orchestrator
  chose on 2026-11-20 to record these pointers instead of a fix in the
  folder evidence branch, to avoid a scope round of about thirty minutes
  before the final gate.
