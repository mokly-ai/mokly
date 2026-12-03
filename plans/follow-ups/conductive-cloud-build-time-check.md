# Measure the conductive cloud build after parallel renders

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the post-merge task of its plan.
- **Location:** `docs/ops/build-template.md:555-569`, the `mokly-build-v10`
  entry of "Template Releases" in the section "Live Evidence". It holds the
  480.8 s baseline, and step 4 records the results there.
- **Reason:** The Mokly Cloud receiver accepts only index 11 after the
  cutover. Mokly releases through 0.25.1 write an older index. The managed
  build in step 3 needs a newer release.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    with `mokly.config.json` at its root. The team uses it to measure build
    time.
  - E2B: the sandbox service that runs Mokly Cloud builds.
  - Build template: an E2B sandbox image for builds. `mokly-build-v10` and
    `mokly-build-v11` use the same Dockerfile and have 4 vCPU and 8192 MiB.
    `infra/e2b/build/e2b.toml:1-4` configures v11. Its `START` command in
    `infra/e2b/build/build-template.mjs:26-37` turns on a 4 GiB swap file.
    #631 added that command to v11.
  - Build reference: the template ID and the build ID of one template build.
    The `builds.template` value selects that build for an environment.
  - Head capture: the in-memory store of rendered views that `mokly build`
    and `mokly publish` fill before they write output. It holds at most
    256 MiB.
  - Parallel output renders: #639 merged on 2026-12-01. It makes assembly in
    `crates/mokly-static/src/assembly_views.rs` render views in parallel when
    neither the head capture nor the render cache holds them. The number of
    sidecars that the pool can run limits how many views render at once.
    Low free memory can lower that number.
  - `output.stage`: the timing span of assembly that
    `mokly build --debug-timings` prints.
- **Background:** The baseline in `docs/ops/build-template.md` is a standalone
  run: in a one-shot sandbox of `mokly-build-v10`, conductive at `3371d05f2`
  with `@mokly/mokly` 0.21.0 ran `npm ci` in 14.2 s and
  `mokly build --no-changes` in 480.8 s, with a 6802 MiB peak. A managed cloud build is
  different work: it checks out the tree, installs, and runs `mokly publish`
  with `CI=1` and no `--debug-timings`
  (`crates/mkc-build-sandbox/src/publish.rs:43-68`,
  `crates/mkc-build-sandbox/src/command.rs:36`). A non-empty `CI` selects the
  plain output (`crates/mokly-cli/src/output.rs:26-27`). That output prints no
  phase durations, because `mokly publish` starts its timing trace only with
  `--debug-timings` (`crates/mokly-cli/src/entry_publish.rs:47`). The build
  runs the repository's own `node_modules/.bin/mokly`. Conductive `main` pins
  `"@mokly/mokly": "0.23.0"` since `9d94cdcca` of 2026-11-30, conductive pull
  request #705. The pin is `0.21.0` at `3371d05f2`, the commit of the baseline
  and of step 2. An earlier conductive cloud publish took 10 to
  12 minutes, but no build record is named for it, and Mokly Cloud deletes
  build records 30 days after they finish by default
  (`docs/protocol/cloud/cloud-builds.md:184-186`). Before the change,
  assembly rendered 5,898 of 6,884 views again, one at a time. On a 4 vCPU,
  7.7 GiB development computer, `mokly build --no-changes` for conductive at
  `3371d05f2` fell from 349 s and 330 s to 255 s and 272 s with the change.
  Production builds moved to `mokly-build-v11` at 15:55:00Z on 2026-12-01.
  The job "Deploy production workloads" of Deploy run 46678585928 finished
  at that time. The production setting had changed at 15:12:35Z.
  Main-preview moved to v11 when the job "Deploy main-preview workloads"
  of Deploy run 46539590924 finished at 00:05:54Z on 2026-12-01.
  Its setting had changed at 23:46Z on 2026-11-30. The "Live Evidence"
  section of `docs/ops/build-template.md` records the rollouts and the build
  checks.
  `mokly-build-v11` has the Dockerfile and the resources of v10. Its start
  command turns on swap, which #631 added. Since 2026-12-03, the `mokly`
  binary turns off transparent huge pages for its process at its start on
  Linux, and a valid `MIMALLOC_ALLOW_THP` value in the environment keeps
  priority. So a run of an `@mokly/mokly` release with that switch also
  includes the cost of that change in its time. #687 closed the earlier
  transparent huge pages item. Its build and publish measurements covered
  the same cloud runner command.
- **Task:**
  1. Use `@mokly/mokly` 0.23.0 as the old CLI and 0.24.0 as the new CLI.
     Release 0.24.0 from #619 on 2026-12-01 is the first release with parallel
     output renders. Step 2 runs `mokly build` and uploads nothing. It can
     run before or after the index 11 change deploys.
  2. In fresh one-shot sandboxes of `mokly-build-v10`, check out conductive at
     `3371d05f2`, install, and run `mokly build --no-changes --debug-timings`
     with the old CLI and the new CLI, two runs each, in turn. Create each
     sandbox from the `mokly-build-v10` build reference
     `8qnsulmlnusbrzsrknvd:5eee4395-f51a-405c-b0cc-91addaa81d2b` of the E2B
     team `firna`, which `docs/ops/build-template.md:555-558` records. Give
     each sandbox a lifetime longer than the build, at least 30 minutes. The
     360-second lifetime of the template probe in `docs/ops/build-template.md`
     is too short. Install each CLI into the checkout with
     `npm install @mokly/mokly@{version}`. Run the build under
     `/usr/bin/time -v` and record the wall time, the `output.stage` span, and
     the "Maximum resident set size" of each run. Step 2 keeps
     `mokly-build-v10`, the template of the 480.8 s baseline, so that its runs
     compare with that baseline.
  3. Wait for the first `@mokly/mokly` release newer than 0.25.1 that writes
     catalogue index version 11. `crates/mokly-model/src/versions.rs:4` at its
     tag gives 11. The Mokly Cloud receiver accepts only that index version
     (`crates/mkc-mokly-contract/src/index.rs:15`). It refuses an older index
     with HTTP 426 and the message "Update Mokly to a release newer than
     0.25.1, then publish again." (`crates/mkc-api/src/upload_error.rs:23`,
     `docs/protocol/cloud/rest-api-surface.md:145-148`). Update conductive
     to pin that release and push to its default branch. A push build of
     the default branch runs without Changes
     (`docs/protocol/cloud/cloud-builds.md:63`). Get the build from `getBuild`
     (`GET /v1/projects/{projectId}/builds/{buildId}`,
     `docs/protocol/cloud/cloud-build-api.md:28`). Use its `startedAt` and
     `finishedAt` fields to record the interval that users wait
     (`docs/protocol/cloud/cloud-build-api.md:44-45`). Also record the
     managed build's build reference. Find `builds.template` in `values.json`
     in the `plan-production` artifact. Use the last Deploy run that
     released production before the build's `startedAt`. GitHub keeps that
     artifact for 7 days.
  4. Record step 2 beside the 480.8 s baseline and step 3 as a separate cloud
     figure in `docs/ops/build-template.md`. Give each figure with its CLI
     release, conductive commit, template name, and build reference.
- **Impact if no action:** Nobody knows the gain on the cloud template, where
  users wait for the build. The gain can differ from the development computer,
  because the sandbox has a different CPU and memory.
- **Needs:**
  - For step 3, the first `@mokly/mokly` release that writes catalogue index
    version 11.
  - E2B access to start one-shot `mokly-build-v10` sandboxes.
  - Write access to conductive to update its pin.
  - Access to the conductive project in Mokly Cloud.
  - Read access to the Deploy runs of this repository and their artifacts.
- **Done when:** `docs/ops/build-template.md` records the 0.23.0 and 0.24.0
  `mokly build --no-changes` runs on `mokly-build-v10` with their
  `output.stage` spans. It also records one managed cloud build interval of
  conductive with the first release that writes catalogue index version 11
  and the build reference of its template.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the
    `output.stage` span of step 2 sets an upper bound on the time that the
    second renders of option A add. The span also includes file writes and
    reads of kept views.
  - The 2026-12-02 reservation change (#651) replaced the repeated upload Plan
    file reservation statements. The earlier production round-trip
    measurement item predates that change.
  - `plans/follow-ups/runner-base-install-not-measured.md` and
    `plans/follow-ups/production-ingest-timing-not-reviewed.md`: the same kind
    of measurement on a real repository build.
  - `plans/follow-ups/stable-publish-proof-incomplete.md`,
    `plans/follow-ups/hosted-upload-reuse-check.md` and
    `plans/follow-ups/viewer-frames-refuse-desktop-host.md`: a shared wait
    for the first `@mokly/mokly` release that writes catalogue index 11.
    Only the frame proof after the cutover shares that wait. Desktop 0.5.0
    introduced wire version 5 and reads index 10.
  - `plans/follow-ups/stream-forwarders-untested.md`: a weaker link, the same
    measurement. A dropped forwarder turns off the parallel output reads that
    the `output.stage` span of step 2 measures. On conductive, assembly took
    93 to 110 s with parallel reads and 185 to 193 s with serial reads. So a
    slow `output.stage` in step 2 can come from that defect.
  - [default-sidecar-count.md](./default-sidecar-count.md): a shared cost, the
    build time of Conductive at `3371d05f2`. That item compared sidecar counts
    with `@mokly/mokly` 0.21.0 on the 8-vCPU template `mokly-build-v9`.
