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
  records listed 6 more stale pointers in 4 items. Updated on 2026-12-02 on
  the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: a history
  mention in **Previous examples** links the deleted item at the commit that
  it names, and **Related** names the item that lists the overlay's
  leftovers, the item of older text errors, the item of the merge step, and
  the item of the confined inputs. Widened on 2026-12-05 by
  the branch `calummoore/mokly-connect-181-c-settlements-pqsm`, whose checks
  found 11 more stale pointers into `crates/mokly-cli/src/entry.rs` in 4
  items. Widened on 2026-12-08 by the branch
  `calummoore/mokly-connect-526-c-serve-lifeline-pipe-3fz8`, whose review
  found 11 more stale pointers in 8 items. They were already wrong at its
  base `205ef13e7`.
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
  `plans/follow-ups/render-store-idle-work-owners.md:11`, lines 12, 69, 70,
  and 103, `plans/follow-ups/esbuild-memory-after-bundle.md:11` and line 35,
  `plans/follow-ups/large-benchmark-sampling-cleanup.md:35`,
  `plans/follow-ups/capture-totals-use-extra-handoff.md:6`,
  `plans/follow-ups/default-sidecar-count.md:9`, lines 24, 221, and 246,
  `plans/follow-ups/sidecar-limit-named-core-count.md:11`, lines 21, 38, and
  47, `plans/follow-ups/follow-up-text-errors-2026-12-03.md:54`, and
  `plans/follow-ups/rich-width-source-stream.md:9` and line 26,
  `plans/follow-ups/compact-payload-doubled-blocks.md:14`,
  `plans/follow-ups/core-rss-retained-free-pages.md:8`,
  `plans/follow-ups/eager-base-warm-readiness-cost.md:12` and line 87,
  `plans/follow-ups/serve-ready-delta-after-snapshot-reads.md:6`, line 10,
  and line 20, `plans/follow-ups/timing-reason-names-shared-list.md:39`,
  `plans/follow-ups/serve-sidecar-prestart.md:58`, and
  `plans/follow-ups/vite-replaced-settings-act-as-inputs.md:110`.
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
      `jsconfig-resolution-input.md:55` cites `reuse` at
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
    - `capture-totals-use-extra-handoff.md:6` cites
      `crates/mokly-cli/src/render_runtime.rs:133` to `:154` for the wiring
      of `Services.counts`. #662 edited that line, but it kept `:133` to
      `:154` while the code was at lines 150 to 175. The call
      `capture_reporting(workers, phases)` is now at line 150, the `counts`
      field of the returned `Services` at line 156, and
      `fn capture_reporting` at lines 161 to 175.
    - `package-report-parent-watchdog.md:6` cited
      `scripts/release/package_reports.mjs:34` for `validateCliReport`. The
      function now starts at line 62, and the item points there.
  - On 2026-12-03, the branch
    `calummoore/conductive-core-frees-memory-without-ibql` moved the lines of
    `crates/mokly-platform/src/unix.rs` and re-anchored three recorded
    pointers into that file. `macos-stop-mid-walk-orphans.md:14` and line 77
    now cite line 73 to line 77 for the subreaper call.
    `large-benchmark-sampling-cleanup.md:36` now cites line 70 for `setsid`.
  - On 2026-12-05, the checks of the branch
    `calummoore/mokly-connect-181-c-settlements-pqsm` found 11 more stale
    pointers into `crates/mokly-cli/src/entry.rs`, in 4 items. They already
    pointed at other text at `46e5e47e0`, before that branch, and its edits
    of `entry.rs` moved the code further. The true lines are those of the
    branch head:
    - `default-sidecar-count.md` lines 9, 24, 221, and 246,
      `sidecar-limit-named-core-count.md` lines 11, 21, 38, and 47, and
      `follow-up-text-errors-2026-12-03.md` line 54 cite line 77 for
      `Environment.cores`, which `std::thread::available_parallelism()`
      sets. Line 77 held a closing brace. The field was set at line 100 at
      that branch head. The lifeline change of 2026-12-08 moved it to
      line 102. The
      pointers at lines 38 and 47 of `sidecar-limit-named-core-count.md`
      give `entry.rs:77` without the path.
    - `rich-width-source-stream.md` lines 9 and 26 cite line 43 to line 46
      for the width from `terminal_size()`. Line 43 read the `CI` variable.
      The width code was at line 61 to line 64 at that branch head. The
      lifeline change of 2026-12-08 moved it to line 63 to line 66.
  - On 2026-12-08, the review of the branch
    `calummoore/mokly-connect-526-c-serve-lifeline-pipe-3fz8` found 11 more
    stale pointers in 8 items, one of which this item already holds. They
    already pointed at other text at its base `205ef13e7`, and its edits of
    `main.rs`, `entry_serve.rs` and `serve_process_tests.rs` moved some
    targets further. The true lines
    are those of that branch head:
    - `compact-payload-doubled-blocks.md:14` cites
      `crates/mokly-cli/src/main.rs:103-104`, and
      `core-rss-retained-free-pages.md:8` cites line 103, for the mimalloc
      global allocator. `#[global_allocator]` and
      `static GLOBAL: MiMalloc = MiMalloc;` are at lines 107 and 108.
    - `eager-base-warm-readiness-cost.md:12` cites
      `crates/mokly-cli/src/entry_serve.rs:191` to line 237. The range ends
      at `services.head_published()`, now at line 236. Line 191 holds
      `let base = snapshot.index.base...`, two lines after the snapshot
      `states.create` at line 189.
    - `eager-base-warm-readiness-cost.md:87` cites `entry_serve.rs:236` for
      `timing.ready()` and line 237 for `head_published`. They are at lines
      235 and 236. Its line 266 for the start of the usage pass, the spawn
      of `background.run`, is right.
    - `serve-ready-delta-after-snapshot-reads.md:6` and line 10 cite
      `entry_serve.rs:43` for `ServeTiming::start` and line 236 for
      `timing.ready()`. They are at lines 47 and 235. Its line 20 says that
      renders start after line 237 of `entry_serve.rs`. The readiness latch
      `services.head_published()` is at line 236.
    - `timing-reason-names-shared-list.md:39` cites
      `crates/mokly-cli/tests/serve_process_tests.rs:203` for the test of
      the `no-record` reason. Line 203 is the `#[tokio::test]` of another
      test. The assertion `bundle["cache"] == "no-record"` was at line 146
      at the base. The branch added two lines above it, so it is at line
      148, in `debug_timings_keep_plain_stdout_and_emit_safe_json` at
      line 96.
    - `render-store-idle-work-owners.md:103` cites `entry_serve.rs:121` as
      the line of `ServeGit::new`. Line 121 held other code at the base. The
      call `ServeGit::new(Arc::new(SystemRunners))` is at line 124.
    - `serve-sidecar-prestart.md:58` cites `entry_serve.rs:86` for
      `ServeServices::new`. The call `ServeServices::new(` is at line 90.
    - `vite-replaced-settings-act-as-inputs.md:110` cites `entry_serve.rs:42`
      for the render cache that lives for the whole command. The line
      `let cache = render_runtime::cache();` is at line 46.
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
  widening of 2026-12-05 adds 11 pointers in 4 items, and the widening of
  2026-12-08 adds 11 pointers in 8 items, 7 of them new here, so 72
  pointers in 28 items stay wrong.
- **Impact if no action:** A reader who follows such a pointer opens the
  wrong code and must search for the target. A wrong pointer can also
  mislead a fix.
- **Root question:** How do these 28 items get true source pointers again
  after the code moved?
- **Options:**
  - **A.** In a later branch, re-anchor the 72 pointers that are still wrong
    at that branch's commit. Cost: the next move can break them again.
    Effort: Small.
  - **B.** Apply A, and name the symbol beside each pointer, as #410 did. A
    reader then finds a moved target by its name, and a search for the name
    finds the pointer. Cost: the lines can still drift. Effort: Small.
  - **C.** Leave the pointers. The prose stays correct, and the cited files
    resolve, but a reader opens the wrong lines. Effort: Small.
- **Left out:**
  - A proposal to the shared skills repository, such as anchors on a file
    and a symbol: `follow-up-protocol-pointers-by-section.md` asks the user
    for the class rule, its option G, so this item proposes no other wider
    fix.
  - A repository check that resolves each line pointer under `plans/`: it is
    a new gate, so it needs the user. It also cannot tell a moved target from
    a line that still exists.
- **Wider fix:** None in this item, because
  `follow-up-protocol-pointers-by-section.md` asks the user for the class
  rule, its option G.
- **Previous examples:**
  - Commit `6e02b32dd` of 2026-11-01 re-anchored line pointers in
    [`plans/follow-ups/nested-own-preview-matches.md`](https://github.com/mokly-ai/mokly/blob/6e02b32ddb88f3db6bf0ae1b9da44cba2a11e038/plans/follow-ups/nested-own-preview-matches.md)
    after code moved.
  - On 2026-11-18, the branch
    `calummoore/fu-linked-renderer-stylesheet-root-crva` re-anchored 27
    pointers that its change shifted in nine items.
  - On 2026-11-19, the branch `calummoore/mokly-return-warmup` re-anchored
    the seven pointers that it moved, with a symbol beside each.
  - On 2026-11-20, #410 re-anchored two stale pointers with a symbol beside
    each.
- **Related:**
  - `plans/follow-ups/private-comparison-overlay-leftovers.md`, same kind of
    fix: it re-anchors the line pointers that later changes moved in eight
    open items. Its **Left out** and **Previous examples** rely on this item.
  - `plans/follow-ups/follow-up-fact-and-link-errors-2026-12-02.md`, same kind
    of fix: it re-anchors moved line pointers in other open items. The cost of
    its option A and its **Left out** rely on this item.
  - [`merge-step-misses-moved-pointers.md`](https://github.com/mokly-ai/mokly/blob/949e2ccf992860633bd42a6c3be7f7c823b6733a/plans/follow-ups/merge-step-misses-moved-pointers.md), an item that this branch deleted on 2026-12-04 when Firna-AI/skills#115 added its option B to the `git-merge` skill, same class: its
    option C lists, after each merge commit, the lines that the merging
    branch changed and that name a file that the merge changed. It would not
    list the pointers recorded here, which sit in items that the moving
    changes did not edit.
  - `plans/follow-ups/confined-inputs-line-references.md`, same kind of fix:
    it re-anchors the line pointers that later changes moved in another open
    item, the item of the confined PostCSS inputs.
  - [follow-up-protocol-pointers-by-section.md](./follow-up-protocol-pointers-by-section.md):
    the same class, for line pointers into protocol pages and into code. That
    item asks the user for a rule of the shared skills. Under it, an item
    points to each protocol rule with a section link and the opening words of
    the rule. That item now also holds G for code pointers: an item names code
    by path and symbol with no line number, which conflicts with B here. This
    item proposes no rule of its own. One branch can fix the code pointers here and
    the protocol pointers of the same items under that answer. Neither item
    waits for the other.
  - [vite-items-stale-facts.md](./vite-items-stale-facts.md) and
    [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md):
    the same class and the same fix, for 16 other items and more. Their
    recommended option also re-anchors each moved code pointer with a symbol
    beside it. One branch can fix all three items.
- **Recommendation:** B. It fixes the 72 remaining pointers and keeps them
  easy to find after the next move.
- **Action:** fix after merge, apply B, because the workspace orchestrator
  chose on 2026-11-20 to record these pointers instead of a fix in the
  folder evidence branch, to avoid a scope round of about thirty minutes
  before the final gate.
