# Measure the conductive cloud build after parallel renders

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the post-merge task of its plan.
- **Location:** None.
- **Reason:** Step 3 needs a release that writes catalogue index version 10,
  the only version that the Mokly Cloud receiver in this repository accepts,
  and no release writes it yet.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    with `mokly.config.json` at its root. The team uses it to measure build
    time.
  - E2B: the sandbox service that runs Mokly Cloud builds. The build template
    is `mokly-build-v11`, as `infra/e2b/build/e2b.toml:1` says: 4 vCPU,
    8192 MiB, and a start command that turns on a 4 GiB swap file.
    `mokly-build-v10` has the same Dockerfile, CPU and memory, without that
    start command.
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
  `crates/mkc-build-sandbox/src/command.rs:36`). Its plain output prints no
  phase durations (`crates/mokly-cli/src/output.rs:19`). It runs the
  repository's own `node_modules/.bin/mokly`; conductive pins
  `"@mokly/mokly": "0.21.0"`. An earlier conductive cloud publish took 10 to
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
     sandbox with a lifetime longer than the build, at least 30 minutes; the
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
     `mokly-build-v11`. Main-preview moved to it on 2026-11-30 at 23:46Z, and
     production moves to it at the merge of #631 on 2026-12-01, which
     `plans/follow-ups/verify-builds-after-swap-template-merge.md` still has
     to confirm.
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
  - `plans/follow-ups/verify-builds-after-swap-template-merge.md`: the same
    file and the same template. Both tasks record into
    `docs/ops/build-template.md`, and that task checks the `mokly-build-v11`
    builds with swap that the managed build of step 3 runs on.
