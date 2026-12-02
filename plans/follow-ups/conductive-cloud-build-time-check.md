# Measure the conductive cloud build after parallel renders

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the post-merge task of its plan.
- **Location:** None.
- **Reason:** A cloud build runs the Mokly CLI that the repository pins, so a
  like-for-like cloud run needs a published release that contains the change.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    with `mokly.config.json` at its root. The team uses it to measure build
    time.
  - E2B: the sandbox service that runs Mokly Cloud builds.
  - Build template: an E2B sandbox image for builds, such as
    `mokly-build-v10` or `mokly-build-v11`, each with 4 vCPU and 8192 MiB.
  - Build reference: the template ID and the build ID of one template build,
    which the `builds.template` value of an environment names.
  - Head capture: the bounded in-memory store of rendered views that
    `mokly build` and `mokly publish` fill once before they write output.
    Views that do not fit its 256 MiB bound render again when assembly writes
    them.
  - Parallel output renders: since #639 of 2026-12-01, assembly in
    `crates/mokly-static/src/assembly_views.rs` renders in parallel each view
    that neither the head capture nor the render cache holds. The
    number of sidecars that the pool can run limits how many of them render
    at once. Low free memory can lower that number.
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
  Deploy run 46678585928 released production with `mokly-build-v11` at
  15:55:00Z on 2026-12-01, as `docs/ops/build-template.md` records.
  `mokly-build-v11` has the Dockerfile and the resources of v10. Its start
  command turns on swap, which #631 added.
- **Task:**
  1. Wait for an `@mokly/mokly` release that contains the parallel output
     renders. `packages/mokly/package.json` gives the version on `main`. The
     old CLI is the newest release without it. The first release with the
     change is 0.24.0, from #619 of 2026-12-01. So the old CLI is 0.23.0.
  2. In fresh one-shot sandboxes of `mokly-build-v10`, check out conductive at
     `3371d05f2`, install, and run `mokly build --no-changes --debug-timings`
     with the old CLI and the new CLI, two runs each, in turn. Create each
     sandbox with a lifetime longer than the build, at least 30 minutes; the
     360-second lifetime of the template probe in `docs/ops/build-template.md`
     is too short. Install each CLI into the checkout with
     `npm install @mokly/mokly@{version}`. Run the build under
     `/usr/bin/time -v` and record the wall time, the `output.stage` span, and
     the "Maximum resident set size" of each run.
  3. Update conductive to pin the new release, push it to its default branch,
     and record the managed build interval from the `startedAt` and
     `finishedAt` fields that `getBuild`
     (`GET /v1/projects/{projectId}/builds/{buildId}`,
     `docs/protocol/cloud/cloud-build-api.md:28`) returns
     (`docs/protocol/cloud/cloud-build-api.md:44-45`), as the wait that users
     see. A push build of the default branch runs without Changes
     (`docs/protocol/cloud/cloud-builds.md:63`). Also record the build
     reference of the managed build. Take it from `builds.template` in the
     `values.json` of the `plan-production` artifact of a Deploy run. Use the
     last Deploy run that released production before the build's `startedAt`.
     GitHub keeps that artifact for 7 days.
  4. Record step 2 beside the 480.8 s baseline and step 3 as a separate cloud
     figure in `docs/ops/build-template.md`. Give each figure with the
     releases, the conductive commits, and the build reference of its
     template.
- **Impact if no action:** Nobody knows the gain on the cloud template, where
  users wait for the build. The gain can differ from the development computer,
  because the sandbox has a different CPU and memory.
- **Needs:**
  - An `@mokly/mokly` release with the change.
  - E2B access to start one-shot `mokly-build-v10` sandboxes.
  - Write access to conductive to update its pin.
  - Access to the conductive project in Mokly Cloud.
  - Read access to the Deploy runs of this repository and their artifacts.
- **Done when:** `docs/ops/build-template.md` records the old and new
  `mokly build --no-changes` runs on `mokly-build-v10` with their
  `output.stage` spans. It also records one managed cloud build interval of
  conductive with the new release and its build reference.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the
    `output.stage` span of step 2 gives the cloud cost of the second renders
    that its option A keeps.
  - `plans/follow-ups/plan-reservation-round-trips.md`: the same conductive
    publish can record the production round-trip time that it lacks.
  - `plans/follow-ups/runner-base-install-not-measured.md` and
    `plans/follow-ups/production-ingest-timing-not-reviewed.md`: the same kind
    of measurement on a real repository build.
  - `plans/follow-ups/index-room-under-file-ceiling.md`: a risk to step 3. The
    conductive index is near the file limit, so a newer conductive commit can
    fail to publish.
  - [default-sidecar-count.md](./default-sidecar-count.md): a shared cost, the
    build time of Conductive at `3371d05f2`. That item compared sidecar counts
    with `@mokly/mokly` 0.21.0 on the 8-vCPU template `mokly-build-v9`.
  - [build-publish-transparent-huge-pages.md](./build-publish-transparent-huge-pages.md):
    the same Conductive cloud build and runner code at
    `crates/mkc-build-sandbox/src/command.rs:36`, so a time cost of turning off
    transparent huge pages would show in the times of this task.
