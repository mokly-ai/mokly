# App shard 1 runs logic tests that placement ignores

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-25, from branch `calummoore/ci-speed-shard-balance-tooling-nnht`, outside its review scope.
- **Location:** `packages/app/src/_tests_/browser-shards.ts`, `xtask/src/check/cloud_shards.rs` (`app_commands`).
- **Reason:** The problem is in the app shard placement, outside the scope of the branch that found it.

- **Background:** CI runs the app browser suite as seven `App checks {n}/7` jobs. On 2026-11-26, #594 cut them from eight to seven. Whole spec files go to the shard with the least measured seconds. Shard 1 also runs `test:logic` before its browser specs.
- **Problem:** The placement does not count the logic tests, so shard 1 gets the same browser load as the other shards plus the logic tests. `App checks 1/8` was the slowest App shard in run 45710272091 of 2026-11-25, at 7m 51s against 5m 31s for the fastest.
- **Impact if no action:** Shard 1 stays heavier than the placement plans, by the time of the logic tests. In the green `main` runs 46636536739, 46660510502, and 46673217387 of 2026-12-01, shard 1 was the slowest of the seven App shards only in the second.
- **Root question:** How does the app placement balance the extra work of shard 1?
- **Options:**
  - **A.** Charge the measured logic-test seconds to shard 1 before the placement starts. No weight file holds these seconds yet. `packages/app/src/_tests_/browser-shard-weights.json` keys only spec files. Effort: Small.
  - **B.** Move the logic tests to their own job or to the lightest shard. Effort: Small.
- **Left out:** A third approach adds nothing that A and B do not cover.
- **Wider fix:** None.
- **Previous examples:** The Rust and mockup shards keep their extra work on dedicated shards, as `xtask/src/check/rust_commands.rs` and `cloud_shards.rs` show.
- **Related:**
  - [shard-spread-budget-values.md](./shard-spread-budget-values.md), work that waits for this item. This fix changes the App spread, so that item sets the App budget from runs after this fix.
  - [measure-ci-after-app-shards.md](./measure-ci-after-app-shards.md): the same code, `packages/app/src/_tests_/browser-shards.ts` and `app_commands` in `xtask/src/check/cloud_shards.rs`. That task measures the App shard jobs whose placement this fix changes.
- **Recommendation:** A. It keeps the job count and adds one measured value to the existing weights.
- **Action:** fix after merge, apply A, because it is outside the scope of the branch that found it.
