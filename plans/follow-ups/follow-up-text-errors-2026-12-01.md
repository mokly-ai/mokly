# Eight items and two docs need text fixes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from rounds 1 and 2 of the review of `calummoore/perf-follow-ups-uoil`, their finding checks, and their fixes: problems outside the scope.
- **Location:**
  - `plans/follow-ups/marked-scope-read-reuse.md:29` to line 31, line 94, and line 114
  - `plans/follow-ups/package-tsconfig-extends-reuse.md:37` to line 38, line 57 to line 59, and line 72 to line 74
  - `plans/follow-ups/in-process-resolution-coherence.md:63` to line 64
  - `plans/follow-ups/jsconfig-resolution-input.md:87`
  - `plans/follow-ups/sidecar-loaded-state-selection.md:142` to line 146
  - `plans/follow-ups/ci-timing-optional-field-parsers.md:11`
  - `plans/follow-ups/actions-cache-budget-failing-mode.md:12`
  - `plans/follow-ups/actions-cache-replaced-entry-cleanup.md:12`, line 14, and line 20
  - `docs/protocol/ci-duration-budgets.md:129` to line 131, and the comment at `scripts/verification/ci-timing-shards.mjs:74`
  - `docs/ops/build-template.md:674-688`
- **Reason:** Each line to fix is an unchanged line of the branch that found it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Frame probe:** the script that the static build adds to each published page, from `packages/frame/src/probe/index.ts`.
  - **Marked Serve edit compile:** a head compile that Serve requests with `capture: "serveEdit"` after it publishes its first state.
  - **Private lookup files:** the files that the reuse evidence of a marked compilation records, so that a later reuse can check them again.
  - **Build template:** the E2B sandbox image in which a Mokly Cloud build runs, such as `mokly-build-v11`.
  - **Main-preview:** the Mokly Cloud environment beside production, which a Deploy run releases before production.
- **Background:**
  - The free probe bytes:
    - `docs/protocol/mokly-frame-probe.md` capped the frame probe at 12,288 bytes when this problem was found.
    - #634 at 10:45:39Z on 2026-12-01 left the probe at 12,285 bytes. That left 3 bytes free.
    - #633 at 11:26:58Z on the same day cut the probe to 12,251 bytes, as `crates/mkc-mokly-contract/fixtures/inventory.json` at `b267fde0e` records. That left 37 bytes free at the time.
    - Option **A** of `canvas-touch-pinch-over-frames.md:24` had said "The probe needs about 300 more bytes, and it has 3 bytes free under its cap, so the cap rises again."
    - The active frame change in #642 raised the cap to 13,312 bytes. The pinch item now records the 732 bytes free after that change, measured on 2026-12-01.
  - The reuse of a marked Serve edit compile:
    - Before #413, "Capture Modes" in `docs/protocol/mokly-sidecar-recipes.md` said that a `serveEdit` request "records no reuse evidence and no capture witnesses".
    - #413 on 2026-11-20 and #501 on 2026-11-24 changed that rule. The section now says that a `serveEdit` request "records no capture witnesses".
    - A marked compilation now records reuse evidence with the marker `uncaptured: "serveEdit"`. Its `complete` and `durable` fields are false. It keeps only its private lookup files.
    - "Private Folder Files" in `docs/protocol/mokly-sidecar-folder-reuse.md` defines these files. A later `serveEdit` request in the same process can reuse the compile while a check of each file finds no change.
    - The files never reach the disk. So the compile gives no durable evidence. "Plan Records" in `docs/protocol/mokly-sidecar-plans.md` says that a `serveEdit` compile returns no plan.
    - Five sentences in four items still give the rule from before #413:
      - `marked-scope-read-reuse.md:29` to line 31, in the **Terms** entry "Marked Serve edit compile": "It records no reuse evidence, and a later `serveEdit` request of the same process can reuse it under live checks alone."
      - `package-tsconfig-extends-reuse.md:37` to line 38, in the **Terms** entry of the same name: "It records no reuse evidence, and its evidence carries the marker `uncaptured: "serveEdit"`."
      - `package-tsconfig-extends-reuse.md:72` to line 74, in the **Background**: "That edit compile records no reuse evidence, so its `extends` chain cannot make it incomplete, and it is reused in the same process as above."
      - `in-process-resolution-coherence.md:63` to line 64: "Such an edit compile records no reuse evidence."
      - `jsconfig-resolution-input.md:87`: "Since 2026-11-18, a marked Serve edit compile records no reuse evidence."
  - The reads of a chain with a package `extends`:
    - `ConfigChain.inherited` in `packages/mokly/src/sidecar/config-inputs.ts`
      throws "unsupported configuration extends" for an `extends` value that
      does not start with `.`.
    - `ConfigInputs` builds its `ConfigChain` with no `unreadableOptions`
      fallback. The chain throws the error again, which ends the read.
    - Since #501 on 2026-11-24, `WorkspaceSources.configuredLayout` in
      `packages/mokly/src/sidecar/workspace-sources.ts` gives `ConfigChain`
      unreadable options as the fallback. The local `rootDir` and `outDir`
      of the chain then still apply.
    - [package-tsconfig-layout-extends.md](./package-tsconfig-layout-extends.md) records this fallback of the layout reader.
    - `package-tsconfig-extends-reuse.md:57` to line 59 says "It throws before it reads the local `compilerOptions`, so the sidecar reads no setting of such a chain, local or inherited." That sentence holds only for `ConfigInputs`.
  - The `extends` bases in the live inputs:
    - `marked-scope-read-reuse.md:114` says "The live inputs of a marked compile hold no `extends` base file today".
    - The live inputs hold a base that is also a `tsconfig.json` candidate of the chain. They also hold the layout files of a workspace build target.
    - `resolutionInputs`, at `packages/mokly/src/sidecar/resolution-inputs.ts:47`, writes these inputs. It adds only the `package.json` and the `tsconfig.json` of each ancestor folder, at lines 84-90. It also adds the lookup files, at lines 74-78. Among them are the layout files that `WorkspaceSources` records at `packages/mokly/src/sidecar/workspace-sources.ts:98`.
    - They miss `jsconfig.json` bases and other bases, such as `tsconfig.base.json`.
  - The parser files:
    - `ci-timing-optional-field-parsers.md:11` says "`ci-timing.mjs` parses each one in its own function."
    - `parseCacheBudget` is at `scripts/verification/ci-timing-cache.mjs:14`. `parseShardGroups` is at `scripts/verification/ci-timing-shards.mjs:12`.
  - The preload attempts:
    - `sidecar-loaded-state-selection.md:142` to line 146 holds a **Related** entry that #345 wrote on 2026-11-19.
    - Its first sentence says that `serve-head-generation-preload.md` "records two measured attempts to prepare a new head generation on idle head processes before its renders".
    - Its second sentence says "Its recommended next attempt disposes the old generation on those processes first, which changes the loaded state that this item ranks."
    - On 2026-11-21, experiment D became the third measured attempt of that record. D disposed the older head generations of a process first.
    - The user rejected experiment D on 2026-11-21. Since then, the record recommends option A, change nothing.
  - The budget word:
    - `docs/protocol/ci-duration-budgets.md:129` to line 131 says "The total can then pass the budget and the 10 GB limit before the report reads the list, and GitHub can evict entries before the warning shows."
    - The comment at `scripts/verification/ci-timing-shards.mjs:74` says "One warning for each group whose spread passes its budget."
    - Lines 96 and 119 of the same page say "above its budget" and "above the budget". The warning text at `ci-timing-shards.mjs:80` says "above the" budget.
    - Line 93 of the page uses "passed" for a shard that passed. So "pass the budget" can read as "stay within the budget".
    - Two items use "passes" in the same way. `actions-cache-budget-failing-mode.md:12` says "when the cache total passes the cache budget".
    - `actions-cache-replaced-entry-cleanup.md:12` says "when the cache total passes it". Its line 14 says "The total then passes 10 GB", and its line 20 says "when that projection passes 10 GB".
  - The rollout record:
    - `docs/ops/build-template.md:674-688` records the main-preview rollout to the build template `mokly-build-v11`.
    - It gives the configuration change at 23:46Z on 2026-11-30. It gives a v11 build check from 00:10:56Z to 00:11:07Z on 2026-12-01.
    - It names Deploy run 46539590924. It gives no time for the main-preview release of that run.
    - The runbook dates other releases by the end of the workloads job. Line 672 gives 15:15:24Z for Deploy run 46443872111. Line 700 gives 15:55:00Z for Deploy run 46678585928.
    - `gh run view 46539590924` shows that its job "Deploy main-preview workloads" ended at 00:05:54Z on 2026-12-01.
  - The parallel second renders:
    - The user chose the parallel second render on 2026-11-30. #639, commit `d2155653a`, merged it at 13:49:40Z on 2026-12-01.
    - This item recorded four sentences about these renders, in the deleted item `head-capture-overflow-renders-twice.md` and in `conductive-cloud-build-time-check.md`. On 2026-12-03, the branch `calummoore/screen-capture-optimization-dtjg` corrected all four, so this item no longer lists them.
    - Earlier fixes of the same sentences:
      - #645 on 2026-12-01 corrected `conductive-cloud-build-time-check.md`.
        It had said that every view outside the head capture renders again
        during assembly. It now names the render cache. It had also said
        that `output.stage` "gives the cloud cost of the second renders".
        The span includes file writes and restores, so it bounds that cost.
      - On 2026-12-02, `head-capture-overflow-renders-twice.md` got its
        fixes. It had dated parallel second renders to the choice on
        2026-11-30 and said they used every sidecar. The corrected text
        dated the merge, stated that available sidecar capacity limits
        concurrent renders, and said that the smaller of the worker count
        and the sidecar capacity limits the head capture window. Low memory
        can lower the sidecar capacity. The rule moved from "Base And Head
        Capture" of `mokly-comparison-serving.md` to
        `mokly-comparison-capture.md`.
  - The profile of the configuration reads:
    - Step 1 of the **Task** of `marked-scope-read-reuse.md` asks for the time of the configuration reads of each Serve edit. Its evidence, at line 94, gives only the deltas of `catalogue.bundle`.
    - `marked-request-walk-allocation.md:151` and line 152 record an owner profile of 2026-11-20 of one marked edit. In a profiled mapped span of 65.24 ms, "the `paths` recorder" had 3 samples and 0.47 ms. "configuration" had 2 samples and 0.32 ms.
    - Those figures are exclusive owner weights of the arm of the branch of #413. That profile ran on a local `mokly-ai/mokly-cloud` checkout at `55972c860`.
    - The profile ran before the final allocation round of that branch. So the owner shares after that round are unknown. The profile also predates #501 of 2026-11-24 and #596.
    - #596, commit `c345aa04a` of 2026-11-27, added the `moduleResolution.sourcePackages` override and the `ignored-module` warning.
    - Its sample weights estimate time. The sampling also perturbs the durations.
- **Problem:** Six items keep ten sentences that the code, later merges, or experiment D made false. A budget page, a script comment, and two items say "pass" for a value above a limit. The runbook gives no time for the main-preview release of `mokly-build-v11`, and one item leaves out a profile that another item records.
- **Impact if no action:** A reader of the items plans with facts that the fixture, the code, or the preload record no longer holds. A reader of the docs can misread a budget result or the date of the v11 switch of main-preview.
- **Root question:** How do these items and docs give the facts that the code and the runs hold today?
- **Options:**
  - **A.** Correct each line in one branch, as the list below says. Cost: the next change of a protocol section can leave new stale copies, because no tool lists them. Effort: Small.
    - Say what a marked compilation records and keeps since #413 and #501.
    - Limit the `extends` sentence to `ConfigInputs`.
    - Name the fallback of `configuredLayout`.
    - Give three measured preload attempts.
    - Say that the preload record recommends option A since the user rejected experiment D.
    - Name the `extends` bases that the live inputs hold, and the bases that they miss.
    - Name `ci-timing-cache.mjs` and `ci-timing-shards.mjs` as the files of the two parsers.
    - Write "goes above" for "passes" in the two actions-cache items.
    - At `ci-duration-budgets.md:129`, write "The total can then go above the budget and the 10 GB limit before the report reads the list, and GitHub can evict entries before the warning shows."
    - At `ci-timing-shards.mjs:74`, write "One warning for each group whose spread is above its budget."
    - In the "Environments" section of `build-template.md`, after the
      sentence that names Deploy run 46539590924, add "It released
      main-preview at 00:05:54Z on 2026-12-01."
    - In the evidence of `marked-scope-read-reuse.md`, add the owner profile of 2026-11-20, with its date, its limits, and the item that records it.
  - **B.** Do A. Also apply option B of [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md) in the same branch. Cost: on 2026-12-05 Cal chose option C of that item in place of its option B, so B here has no rule to apply. Effort: Medium.
- **Left out:** Change nothing. It fails the goal, because the false facts stay. Fewer than three approaches are real, because each line is right or wrong.
- **Wider fix:** None here. For the copies of protocol sections, option C of [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md), which Cal chose on 2026-12-05, holds the wider fix: an item links to the protocol section on `main` and does not copy its rule. The copies of the code and of the preload record still need review. For the docs, the `documentation` skill already holds the wider fix.
- **Previous examples:**
  - [follow-up-text-errors-2026-11-22.md](./follow-up-text-errors-2026-11-22.md) and [follow-up-text-errors-2026-11-26.md](./follow-up-text-errors-2026-11-26.md) hold earlier sets of text errors in follow-up items.
  - On 2026-12-01 the review of the same branch found "passed" for "above its budget" in `shard-spread-budget-values.md`. The branch fixed it.
- **Related:**
  - [follow-up-copies-of-changed-protocol-sections.md](./follow-up-copies-of-changed-protocol-sections.md): a shared wider fix. Its option B would report three of the four items here that copy the old rule, the three that name `docs/protocol/mokly-sidecar-recipes.md`. On 2026-12-05 Cal chose its option C in place of B, so items link to the protocol section on `main` and do not copy its rule.
  - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md): the same cause. With no release time in the runbook, two items dated the main-preview switch to `mokly-build-v11` by its configuration change.
  - [shard-spread-budget-values.md](./shard-spread-budget-values.md): the same code. Its option D changes the spread warning of `ci-timing-shards.mjs`, whose comment at line 74 this item rewords.
  - [actions-cache-budget-failing-mode.md](./actions-cache-budget-failing-mode.md): the same page. It names the section "Actions Cache" of `docs/protocol/ci-duration-budgets.md`, whose line 129 this item rewords.
  - [actions-cache-replaced-entry-cleanup.md](./actions-cache-replaced-entry-cleanup.md): the same page. It names the section "Actions Cache" of `docs/protocol/ci-duration-budgets.md`, whose line 129 this item rewords.
  - [viewer-browser-job-budgets-above-shard-rule.md](./viewer-browser-job-budgets-above-shard-rule.md): the same code and the same page. Its option D adds a warning beside `shardWarnings` in `ci-timing-shards.mjs`, whose comment at line 74 this item rewords, and it edits `docs/protocol/ci-duration-budgets.md`. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): the same class, for other items, and neither item waits for the other.
  - [base-sidecar-index-items-stale-facts.md](./base-sidecar-index-items-stale-facts.md): the same class and fix, text errors in other follow-up items. One branch can fix both. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): the same class, from a later item check. It records other text problems of some of the items that this item names, so one branch can fix both. Neither item waits for the other.
- **Recommendation:** A. A short branch makes all the listed sentences and both docs true now, without the wait for a shared rule.
- **Action:** fix after merge, apply A, because these lines are unchanged lines of the branch that found them.
