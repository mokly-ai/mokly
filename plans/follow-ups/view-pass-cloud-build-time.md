# Cloud gain of the view pass is unmeasured

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-04, from branch `calummoore/screen-capture-optimization-dtjg`, the unchecked post-merge task of its plan `plans/per-view-build-pass.md`, which the pull request of that branch deletes. The task followed item 15 of the performance orchestrator.
- **Location:** None.
- **Reason:** The task needs a published `@mokly/mokly` release that contains the view pass, and that release exists only after the change merges.

- **Terms:**
  - **View pass:** the flow of a `mokly build` or `mokly publish` with Changes since 2026-12-03, under `docs/protocol/mokly-build-pass.md`. Each view goes through its head read, its base read, its comparison, and its writes in a sliding window.
  - **Conductive:** the repository `Firna-AI/conductive`, a large Mokly catalogue with `mokly.config.json` at its root, which the team uses to measure build time.
  - **E2B and build template:** the sandbox service that runs Mokly Cloud builds, and its sandbox image for builds. Production builds use `mokly-build-v11`, with 4 vCPU and 8 GiB.
  - **Managed build:** a build that Mokly Cloud runs in an E2B sandbox for a push or a pull request of a connected repository. It checks out the tree, installs, and runs `mokly publish`.
- **Background:**
  - On 2026-12-03 the performance check of the view pass measured commit `2b0010e33` against `main` at `584b8cb1a`, on Conductive pull request #709 on E2B `mokly-build-v11`. Three untimed pairs of standalone `mokly build` runs gave 19.0 % less time on the mean, the output digests were equal in all pairs, and one timed build made 9,596 sidecar renders. These were not managed builds.
  - A managed build runs the repository's own `node_modules/.bin/mokly` when it finds one. Otherwise it runs `@mokly/mokly@latest` through `npm exec` (`crates/mkc-build-sandbox/src/publish.rs:13-26` and `:40-67`).
  - A pull request build passes `--base origin/{base branch}`, so it runs with Changes and uses the view pass. A push build of the default branch passes `--no-changes`, so it does not (`crates/mkc-build-sandbox/src/publish.rs:75-80`, and the Triggers table at `docs/protocol/cloud/cloud-builds.md:59-69`).
  - A managed build ends as `UnsupportedMoklyVersion` when that CLI is below 0.25.0 (`crates/mkc-build-sandbox/src/versions.rs:6`).
  - On 2026-12-03, npm held `@mokly/mokly` 0.25.1 as its newest release, and `packages/mokly/package.json` gave 0.25.1. That release does not contain the view pass. The first release after the merge of the view pass carries it.
  - Release 0.26.0 of 2026-12-06 is the first release with the view pass. It writes catalogue index 10. After the index 11 change of `plans/smaller-catalogue-json.md` deploys, the Mokly Cloud receiver accepts only index 11 and refuses an upload of 0.26.0 with HTTP 426 and "Update Mokly to a release newer than 0.26.0, then publish again." Then a managed build of 0.26.0 cannot publish, so step 4 needs the first release that writes index 11, and that release also holds the changes of that plan.
  - Since `v0.25.1`, `main` also holds other runtime changes that affect build time: #664, the Storybook support, and the performance changes #674, #680, #681, #684, #687, and #698. A comparison of 0.25.1 with the first release that has the view pass measures all of them together.
  - Conductive at `1788673b1` pins `"@mokly/mokly": "0.25.1"` in its `package.json`.
  - `requestBuild` (`POST /v1/projects/{projectId}/builds`, `docs/protocol/cloud/cloud-build-api.md:30`) starts a build of a named pull request. `getBuild` (`GET /v1/projects/{projectId}/builds/{buildId}`, `:28`) returns `startedAt` and `finishedAt` (`:44-45`). `listBuildLog` (`:29`) returns the build log. Mokly Cloud deletes build records 30 days after they finish by default (`docs/protocol/cloud/cloud-builds.md:188`).
  - A managed build runs `mokly publish` with `CI=1` (`crates/mkc-build-sandbox/src/command.rs:38`). With `CI=1`, the CLI selects its plain output (`select` in `crates/mokly-cli/src/output.rs`), which prints each phase with its duration and the Changes line with its duration.
  - `docs/ops/build-template.md` records the measured build times under "Live Evidence".
- **Task:**
  1. Wait for the first `@mokly/mokly` release that contains the view pass. `packages/mokly/package.json` on `main` and the npm registry give its version. Use as the baseline the newest release without the view pass.
  2. Choose one open Conductive pull request with a typical diff, such as #709, and use it for both builds, so that both builds compare the same views.
  3. Before the pin changes, start a managed build of that pull request with `requestBuild`, as the baseline. Record its interval from the `startedAt` and `finishedAt` fields of `getBuild`, the durations of its phases and of its Changes line from `listBuildLog`, and the build reference of its template. The build reference is the template ID and the build ID of the template build. Take it from `builds.template` in the `values.json` of the `plan-production` artifact of the last Deploy run that released production before the build's `startedAt`. GitHub keeps that artifact for 7 days.
  4. Push a commit that bumps the pin of `@mokly/mokly` to the new release and updates the lockfile, to that pull request or to a copy of its branch in a new pull request. Its managed pull request build runs the view pass. Record the same figures for it.
  5. Record both builds as one cloud figure in `docs/ops/build-template.md`, with the releases, the Conductive commits, and the build reference of each template. When the baseline is 0.25.1, say that the difference also holds the other runtime changes since `v0.25.1`.
- **Impact if no action:** Nobody knows the gain of the view pass on the cloud template, where users wait for pull request builds. The gain can differ from the standalone runs, because a managed build also checks out, installs, and uploads.
- **Needs:**
  - A published `@mokly/mokly` release that contains the view pass.
  - Write access to Conductive to push the pin bump.
  - Access to the Conductive project in Mokly Cloud.
  - Read access to the Deploy runs of this repository and their artifacts.
- **Done when:** `docs/ops/build-template.md` records a managed pull request build of Conductive with the first release that contains the view pass, beside a managed build of the same pull request with the baseline release, each with its interval, its release, its Conductive commit, and its template build reference.
- **Related:**
  - `plans/follow-ups/consumer-thread-css-analysis.md`: the same Conductive build time on `mokly-build-v11`. That item speeds up builds with many added views.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: the same pin bump. It measures a managed push build of the default branch, which runs without Changes. A merge of the pin bump into the default branch of Conductive starts that push build, so one pin bump can serve both tasks.
  - `plans/follow-ups/runner-base-install-not-measured.md`: the same build. It needs a comparison build of a real repository in the runner template, and the managed pull request builds of step 3 and step 4 are such builds.
  - The deleted item `index-room-under-file-ceiling.md` had named a risk to step 4: the catalogue index of Conductive was near the 64 MiB file ceiling of a publication. Index 11 of `plans/smaller-catalogue-json.md` moves the large fields to one detail file for each family, and the plan measured the index of Conductive at 1.33 MB, so that item closed. Each family file must still fit the ceiling, and `mokly build` fails on a family file above 64 MiB, so a newer Conductive commit can still fail to publish.
  - `plans/follow-ups/cloud-progress-folding-unproven.md`: the same pin bump. It also makes a large catalogue such as Conductive build with the first release after a change, and watches its build card.
  - `plans/follow-ups/head-only-builds-view-pass.md`: when head-only builds join the view pass, push builds of the default branch run it too, and a later push build then measures that gain.
  - `plans/follow-ups/view-pass-progress-and-timings.md`: the same phases. Steps 3 and 4 record the phase durations and the Changes line duration. That work changes the phases of a build with Changes to the four phases that Cal chose on 2026-12-04: `Preparing catalogues`, `Rendering catalogue` with one count of both sides, `Comparing with origin/main` with the step `finding changes` and the Changes line, and `Writing static output`. The Changes line duration then measures only the work after the view pass. The baseline release of step 1 predates the view pass and prints the phases from before it. Each release with the view pass prints the interim phases or the four phases above. So steps 3 and 4 cannot compare their phases one to one, and only the build intervals compare directly.
  - `plans/follow-ups/conductive-index-11-cloud-sizes.md`: the same pin bump. It records the bytes, the files and the request sizes of a managed pull request build of conductive with the first release that writes index 11, so the build of step 4 here can serve both items when its release writes index 11.
