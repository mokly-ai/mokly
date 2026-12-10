# Dev cloud build fails while Serve runs

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-25, from the review of branch `calummoore/testing-locally-dev-jkf5` (finding 3).
- **Location:** `xtask/src/artifacts.rs:42`, `packages/app/scripts/dev.mjs`, `docs/protocol/mokly-watch.md:222-227` ([Watch Targets And Readiness](../../docs/protocol/mokly-watch.md#watch-targets-and-readiness): from "A change to Mokly's own sources does ..." to the end of the decision, "... the binary that another Serve runs.").
- **Reason:** A Medium product bug with the likelihood Rare. The fix also reaches the Rust `xtask` and a protocol decision outside the diff.
- **Category:** product bug.

- **Terms:**
  - **`mokly connect`:** the hidden command of the `mokly` CLI that links a checkout to a host and starts its own Serve. Its grammar is `Connect` in `crates/mokly-cli/src/grammar.rs`.
- **Background:** `npm run dev:cloud` always runs `npm run build`, which starts with `cargo xtask build-native`. That step copies the native `mokly` binary into `packages/native-{host}/bin/mokly` with `fs::copy`, which writes in place. `npm run dev` runs Serve from that same path. A `mokly connect` from the workspace build also runs that file, because the shim loads the package `@mokly/native-{suffix}` (`packages/mokly/src/platform.mjs:15`).
- **Problem:** On Linux, the copy over a running binary fails with `Text file busy`, also when Cargo has nothing to rebuild. So `npm run dev:cloud` stops at the build while `npm run dev`, or a `mokly connect` from the workspace build, runs in the same checkout. On macOS, an in-place overwrite of a signed binary can kill the running Serve (not tested).
- **Impact if no action:** A developer must stop the example server, or the `mokly connect` of the workspace build, before starting the cloud stack, or start the cloud servers one at a time.
- **Root question:** How can one checkout rebuild the native binary while another process runs it, and should `dev:cloud` rebuild that binary at all?
- **Options:**
  - **A.** Give `dev:cloud` a build that covers only the workspace packages that the app uses (`@mokly/ui`, `model`, `frame` and `viewer`), and keep the install check. Effort: Medium.
  - **B.** On Unix, stage the binary beside its destination and rename it into place. A running Serve keeps the old file, and a new process gets the new one. Update the reason of the decision at `docs/protocol/mokly-watch.md:222-227` ([Watch Targets And Readiness](../../docs/protocol/mokly-watch.md#watch-targets-and-readiness): from "A change to Mokly's own sources does ..." to the end of the decision, "... the binary that another Serve runs.") in the same change. Effort: Medium.
  - **C.** Skip the copy when the destination already has the same bytes. A Mokly source change while Serve runs still fails. Effort: Small.
- **Left out:** Warning and continuing on `Text file busy`. `npm run build` would then succeed with an old binary, which is wrong output.
- **Wider fix:** B. Every caller of the native build gets a complete binary without overwriting the one in use.
- **Previous examples:** Commit `e9c20225a` recorded the same Linux failure as the reason why `npm run dev` builds only when stale. On 2026-12-07 the live proof of `mokly connect` met it again: while `mokly connect` ran from `packages/native-linux-x64-gnu/bin/mokly`, a restart of `npm run dev:cloud` stopped with `[xtask/filesystem] copy native binary ... failed: Text file busy (os error 26)` and `build: failed: native`, so the API restarted alone with `scripts/cloud/dev-api.sh`.
- **Related:**
  - `plans/follow-ups/dev-preparation-partial-build.md`: its options and **Left out** depend on the same `Text file busy` limit and the same decision at `docs/protocol/mokly-watch.md:224-227`. Option B of this item removes that limit, so decide the two items together.
  - `plans/follow-ups/fixture-outputs-written-one-by-one.md`: a weak link, the same remedy. Its option C stages the contract fixtures and renames them into place, as B here does for the binary. Neither item waits for the other.
- **Recommendation:** B. It fixes the class for every builder, also a plain `npm run build` while Serve runs.
- **Action:** fix after merge, apply B, because the fix rule defers a Medium Rare product bug and the fix reaches the Rust `xtask` outside this diff.
