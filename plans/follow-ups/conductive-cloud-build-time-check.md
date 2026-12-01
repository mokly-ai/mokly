# Measure the conductive cloud build after parallel renders

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the post-merge task of its plan.
- **Location:** `docs/ops/build-template.md:555-569`, the `mokly-build-v10`
  entry of "Template Releases" in the section "Live Evidence". It holds the
  480.8 s baseline, and step 4 records the results there.
- **Reason:** Step 3 needs a release that writes catalogue index version 10,
  the only version that the Mokly Cloud receiver in this repository accepts,
  and no release writes it yet.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    with `mokly.config.json` at its root. The team uses it to measure build
    time.
  - E2B: the sandbox service that runs Mokly Cloud builds.
    `infra/e2b/build/e2b.toml:1` names the build template `mokly-build-v11`,
    and lines 3-4 give it 4 vCPU and 8192 MiB. Its start command, `START` in
    `infra/e2b/build/build-template.mjs:26-37`, turns on a 4 GiB swap file at
    lines 28-31. `mokly-build-v10` has the same Dockerfile, CPU and memory,
    without that start command.
  - Head capture: the bounded in-memory store of rendered views that
    `mokly build` and `mokly publish` fill once before they write output.
    Views that do not fit its 256 MiB bound render again when assembly writes
    them.
  - Parallel output renders: #639, merged on 2026-12-01 and first released in
    0.24.0, makes assembly in `crates/mokly-static/src/assembly_views.rs`
    render those dropped views on every sidecar, instead of one at a time.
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
- **Task:**
  1. Use `@mokly/mokly` 0.23.0 as the old CLI and 0.24.0 as the new CLI.
     0.24.0 is the first release with the parallel output renders, and 0.23.0
     is the newest release without them. Step 2 runs `mokly build`, which
     uploads nothing, so it can run now, before or after the index 10 change
     deploys.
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
  3. Wait for the first `@mokly/mokly` release newer than 0.24.0 that writes
     catalogue index version 10. `crates/mokly-model/src/versions.rs:4` at its
     tag gives 10. The Mokly Cloud receiver accepts only that index version
     (`crates/mkc-mokly-contract/src/index.rs:15`). It refuses an older index
     with HTTP 426 and the message "Update Mokly to a release newer than
     0.24.0, then publish again." (`crates/mkc-api/src/upload_error.rs:23`,
     `docs/protocol/cloud/rest-api-surface.md:145-148`). So 0.24.0 cannot run
     this step once that receiver deploys. Update conductive to pin that
     release, push it to its default branch, and record the managed build
     interval from the `startedAt` and `finishedAt` fields that `getBuild`
     (`GET /v1/projects/{projectId}/builds/{buildId}`,
     `docs/protocol/cloud/cloud-build-api.md:28`) returns
     (`docs/protocol/cloud/cloud-build-api.md:44-45`), as the wait that users
     see. A push build of the default branch runs without Changes
     (`docs/protocol/cloud/cloud-builds.md:63`). The managed build runs on
     `mokly-build-v11`. Each environment moved to it when a Deploy run deployed
     its workloads with the new setting. Main-preview builds moved when the job
     "Deploy main-preview workloads" of Deploy run 46539590924 finished, on
     2026-12-01 at 00:05:54Z. Its setting had changed on 2026-11-30 at 23:46Z.
     Production builds moved when the job "Deploy production workloads" of
     Deploy run 46678585928 finished, on 2026-12-01 at 15:55:00Z. Its setting
     had changed at 15:12:35Z. The "Live Evidence" section of
     `docs/ops/build-template.md` records both rollouts and the build checks.
  4. Record step 2 beside the 480.8 s baseline and step 3 as a separate cloud
     figure in `docs/ops/build-template.md`, with the releases, the templates,
     and the conductive commits.
- **Impact if no action:** Nobody knows the gain on the cloud template, where
  users wait for the build. The gain can differ from the development computer,
  because the sandbox has a different CPU and memory.
- **Needs:** For step 3, the first `@mokly/mokly` release newer than 0.24.0
  that writes catalogue index version 10. E2B access to start one-shot
  `mokly-build-v10` sandboxes, write access to conductive to update its pin,
  and access to the conductive project in Mokly Cloud.
- **Done when:** `docs/ops/build-template.md` records the 0.23.0 and 0.24.0
  `mokly build --no-changes` runs on `mokly-build-v10` with their
  `output.stage` spans, and one managed cloud build interval of conductive with
  the first release newer than 0.24.0 that writes catalogue index version 10.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the
    `output.stage` span of step 2 gives the cloud cost of the second renders
    that its option A keeps.
  - `plans/follow-ups/plan-reservation-round-trips.md`: the same conductive
    publish can record the production round-trip time that it lacks.
  - `plans/follow-ups/runner-base-install-not-measured.md` and
    `plans/follow-ups/production-ingest-timing-not-reviewed.md`: the same kind
    of measurement on a real repository build.
  - `plans/follow-ups/stable-publish-proof-incomplete.md`,
    `plans/follow-ups/hosted-upload-reuse-check.md` and
    `plans/follow-ups/viewer-frames-refuse-desktop-host.md`: a weaker link,
    the same wait. Step 3 waits for the first `@mokly/mokly` release that
    writes catalogue index version 10, as those proofs do, so they can run in
    the same window. The frames item waits only with its proof after the
    index 10 cutover.
  - `plans/follow-ups/stream-forwarders-untested.md`: a weaker link, the same
    measurement. A dropped forwarder turns off the parallel output reads that
    the `output.stage` span of step 2 measures. On conductive, assembly took
    93 to 110 s with parallel reads and 185 to 193 s with serial reads. So a
    slow `output.stage` in step 2 can come from that defect.
