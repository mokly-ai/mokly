# Stable publish proof is incomplete

- **Severity:** Medium (estimate). **Effort:** Small (estimate). **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-10-30, from post-merge tasks of the deleted plans `mokly-cloud-initial-scope.md`, `publication-delta-upload.md`, `publication-storage-scaling.md` and `mokly-dependencies-upgrade.md`, on the branch `calummoore/plans-skill-update`.
- **Location:** `docs/ops/deploy.md`, sections "Publish Proof" at line 728 and "Mokly Release Cutover" at line 798, and `docs/ops/mokly-release-cutover.md`, which holds the cutover steps.
- **Reason:** The proof needs a deployed stable environment, real project tokens and the published CLI.
- **Checked:** 2026-11-01, on the branch `calummoore/mokly-cli-upgrade` at commit `62e623ca`, with its uncommitted Mokly 0.18.0 docs. The proof is still open. The recorded proof used 0.11.0 and the old layout, and no 0.14.0 or 0.18.0 result is recorded.

- **Terms:**
  - **Publish proof:** The runbook procedure in `docs/ops/deploy.md` that publishes with the published CLI and checks the result through the deployed edge.
  - **User-content domain:** The separate registrable domain that serves each publication from its own sandbox origin.
  - **CLI floor:** `MIN_MOKLY_VERSION` at `crates/mkc-build-sandbox/src/versions.rs:6`, now 0.25.0, the oldest Mokly release that a cloud build may run.
- **Background:** The list below gives the history.
  - The publish proof first ran on 2026-09-20 against `main-preview`, with `@mokly/mokly@0.11.0`. Its catalogue checks were left for after the merge.
  - The storage scaling change of 2026-09-28 and the delta upload change of 2026-10-02 each asked for the proof again after a reset.
  - The 0.14.0 adoption of 2026-10-10 asked for a credentialed proof with the new CLI.
  - On 2026-10-26, reset release 40253545142 recreated both stable databases from empty. That removed the 2026-09-20 publication. It does not show whether newer publications exist now.
  - `docs/ops/deploy.md` said to republish with the pinned 0.14.0 CLI after that rollout. No republish is recorded. An absent record does not prove that nobody republished.
  - The Mokly 0.18.0 upgrade of the cloud asks to reset each stable database that still holds 0.14.0 publications after its deploy. `plans/follow-ups/mokly-018-release-cutover.md` holds the check and those steps, from `docs/ops/mokly-release-cutover.md`. They deploy, reset, republish the dogfood catalogue and recreate the labelled PR previews. A later step of the same runbook runs the publish proof and records it.
  - The Index 11 Cutover of `docs/ops/mokly-release-cutover.md:11-46` belongs to the change that raises the catalogue index to version 11. It keeps every publication. After that change deploys, every upload from a released CLI gets HTTP 426 until the first release that writes catalogue index 11 ships, at lines 24-25. Its last step runs the publish proof again with that release, at lines 44-45.
  - On 2026-11-17 Mokly Cloud moved into this repository. It uses the workspace Mokly packages and has no Mokly pin of its own. The publish proof installs the published CLI `@mokly/mokly@latest`, at `docs/ops/deploy.md:798` and `:816`, in step 3 of [Publish Proof](../../docs/ops/deploy.md#publish-proof).
  - A repeat upload at the same revision returns early as already published. It does not prove that a publish of unchanged content uploads nothing.
- **Task:** Wait until the first release that writes catalogue index 11 ships, so that `@mokly/mokly@latest` is that release. Then, on `main-preview`, run the publish proof of `docs/ops/deploy.md` with it, and record each result below in `docs/ops/deploy.md`.
  - The publication opens in the app. Record its ID, address and UTC time.
  - A fetch of its catalogue with the app `Origin` shows host isolation and the security headers of the smoke contract.
  - A repeat upload at the same revision shows the documented idempotency.
  - A publish of unchanged content at a new revision uploads no file. Record the upload counts.
  - `smoke.py` passes with the deployed origins.
  - Check the production publication inventory. Repeat the proof on production, if production holds publications.
- **Impact if no action:** The first real catalogue on the user-content domain after the reset is a customer's. A serving or isolation defect would reach them first.
- **Needs:** A project token on the environment, the first release that writes catalogue index 11, and the deployed origins.
- **Done when:** `docs/ops/deploy.md` records each result with its date and revision.
- **Related:**
  - [mokly-018-release-cutover.md](./mokly-018-release-cutover.md): its step 7 runs the same publish proof.
  - [publish-proof-needs-compatible-release.md](./publish-proof-needs-compatible-release.md): the proof with the newest npm release gets HTTP 426 until a release writes the formats that the deployed receiver reads. That item proposes a rule for when the proof can run.
  - [hosted-upload-reuse-check.md](./hosted-upload-reuse-check.md): it also publishes with the first release that writes catalogue index 11, and its second publication checks the same upload of changed files only. One pair of publications can serve both items.
  - [viewer-frames-refuse-desktop-host.md](./viewer-frames-refuse-desktop-host.md): a weaker link, the same wait. Its second proof of the desktop frames, after the index 11 cutover, also waits for the first Mokly release that writes catalogue index 11, so it can run in the same window as this proof.
  - [conductive-cloud-build-time-check.md](./conductive-cloud-build-time-check.md): a weaker link, the same wait. Its step 3 records a managed conductive build with the first Mokly release that writes catalogue index 11, so it can run in the same window as this proof.
  - [cloud-comparison-check-after-deploy.md](./cloud-comparison-check-after-deploy.md):
    that task also publishes to main-preview. It uses the workspace CLI until
    an npm release writes the new comparison layout, and the receiver needs
    index 11 while npm releases still write index 10. Neither item waits for
    the other.
  - [publish-smoke-switch-waits-for-floor.md](./publish-smoke-switch-waits-for-floor.md):
    the same proof of the published package. That item asks how each format
    change passes the required publish smoke before its release, and then
    proves the published package after that release. Under option A there,
    for this format change, the smoke keeps the workspace CLI until the CLI
    floor rises after the first release that writes index 11. Until then, the
    publish proof here is the only test of the published package against the
    receiver. Its option B raises the floor before that release, and its
    option C switches the smoke at that release. Neither item waits for the
    other.
  - [index-11-cutover-after-release.md](./index-11-cutover-after-release.md): the steps of the Index 11 Cutover before its publish proof. It raises the CLI floor, republishes each active branch and records the capture with the first release that writes index 11. Neither item waits for the other.

Source: [the initial scope post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/mokly-cloud-initial-scope.md?plain=1#L2824-L2856) and [the delta upload post-merge tasks](https://github.com/mokly-ai/mokly-cloud/blob/06320e4f484905567fa9e06bea1a87350b59abb3/plans/publication-delta-upload.md?plain=1#L514-L524) of the deleted plans.
