# Cloud gain of parallel output renders is unmeasured

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the post-merge task of its plan.
- **Location:** None.
- **Reason:** The task needs E2B access, write access to conductive, and
  access to its Mokly Cloud project, which only the team holds.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    with `mokly.config.json` at its root, which the team uses to measure build
    time.
  - E2B: the sandbox service that runs Mokly Cloud builds.
  - Build template: an E2B sandbox image for builds, such as
    `mokly-build-v10` or `mokly-build-v11`, each with 4 vCPU and 8192 MiB.
  - Head capture: the bounded in-memory store of rendered views that a build
    or a publish without Changes filled once before it wrote output, in the
    releases that this task measures.
  - Parallel output renders: from #639 of 2026-12-01, assembly, in
    `assembly_views::write` of `crates/mokly-static`, rendered in parallel
    each view that neither the head capture nor the render cache held.
- **Background:**
  - The head capture had a bound of 256 MiB. A view that did not fit it
    rendered again when assembly wrote it, unless the render cache held it.
  - In those releases, the `output.stage` span holds those second renders,
    the file writes, and the restores of the kept views, so it does not
    measure the renders alone.
  - The head-only view pass took the place of the head capture and of the
    parallel output renders. A build without Changes now reads, validates,
    and writes each view once in the view pass with no base side, under
    `docs/protocol/mokly-build-pass.md`, and its `output.views` span holds
    that pass. So a managed build in step 3 with a release that contains the
    head-only pass measures that pass, not the parallel output renders.
  - The number of sidecars that the pool can run limits how many views render
    at once. Low free memory can lower that number.
  - Since 2026-12-03, a build with Changes runs the view pass of
    `docs/protocol/mokly-build-pass.md` and captures no side.
  - The baseline in `docs/ops/build-template.md` is a standalone run. In a
    one-shot sandbox of `mokly-build-v10`, conductive at `3371d05f2` with
    `@mokly/mokly` 0.21.0 ran `npm ci` in 14.2 s and
    `mokly build --no-changes` in 480.8 s, with a 6802 MiB peak.
  - A managed cloud build is different work. It checks out the tree,
    installs, and runs `mokly publish` with `CI=1` and no `--debug-timings`
    (`crates/mkc-build-sandbox/src/publish.rs:43-68`,
    `crates/mkc-build-sandbox/src/command.rs:36-55`).
  - With `CI=1`, the CLI selects its plain output
    (`crates/mokly-cli/src/output.rs:19-28`). Before 0.25.0, plain output
    printed no phase durations. Since #647 (`cb60de072`), first released in
    0.25.0, it prints each phase with its duration
    (`crates/mokly-cli/src/one_shot/phases.rs:26-38`).
  - A managed build runs the repository's own `node_modules/.bin/mokly`.
    Conductive at `3371d05f2` pins `"@mokly/mokly": "0.21.0"`.
  - Since #646 (`a52bb078a`) of 2026-12-02, a managed build ends as
    `UnsupportedMoklyVersion` when that CLI is below 0.25.0
    (`crates/mkc-build-sandbox/src/versions.rs:6`,
    `docs/protocol/cloud/cloud-build-runner.md:138-141`).
  - On 2026-12-03, npm held `@mokly/mokly` 0.23.0, 0.24.0, and 0.25.1, and
    no 0.25.0. So 0.25.1 is the first published release that a managed build
    accepts.
  - An earlier conductive cloud publish took 10 to 12 minutes, but no build
    record is named for it. Mokly Cloud deletes build records 30 days after
    they finish by default (`docs/protocol/cloud/cloud-builds.md:187-188`).
  - Before the change, assembly rendered 5,898 of 6,884 views again, one at a
    time. On a 4 vCPU, 7.7 GiB development computer,
    `mokly build --no-changes` for conductive at `3371d05f2` fell from 349 s
    and 330 s to 255 s and 272 s with the change.
  - Deploy run 46678585928 released production with `mokly-build-v11` at
    15:55:00Z on 2026-12-01, as `docs/ops/build-template.md` records.
    `mokly-build-v11` has the Dockerfile and the resources of v10. Its start
    command turns on swap, which #631 added.
  - Since 2026-12-03, the `mokly` binary turns off transparent huge pages for
    its process at its start on Linux. A valid `MIMALLOC_ALLOW_THP` value in
    the environment keeps priority. So a run of an `@mokly/mokly` release with
    that switch also includes the effect of the switch in its time.
  - #687 (`68a6f6904`) added that switch after 0.25.1. So 0.23.0, 0.24.0, and
    0.25.1 do not have it.
- **Task:**
  1. Use 0.23.0 as the old CLI and 0.24.0 as the new CLI.
     `packages/mokly/package.json` gives the version on `main`. The old CLI is
     the newest release without the parallel output renders. The first
     release with the change is 0.24.0, from #619 of 2026-12-01. So the old
     CLI is 0.23.0.
  2. In fresh one-shot sandboxes of `mokly-build-v10`, check out conductive at
     `3371d05f2`, install, and run `mokly build --no-changes --debug-timings`
     with the old CLI and the new CLI, two runs each, in turn. Create each
     sandbox with a lifetime longer than the build, at least 30 minutes. The
     360-second lifetime of the template probe in `docs/ops/build-template.md`
     is too short. Install each CLI into the checkout with
     `npm install @mokly/mokly@{version}`. Run the build under
     `/usr/bin/time -v` and record the wall time, the `output.stage` span, and
     the "Maximum resident set size" of each run. `output.stage` is the timing
     span of assembly that `--debug-timings` prints.
  3. Update conductive to pin 0.25.1 or a later release, because a managed
     build rejects an older CLI. Push it to its default branch, and record the
     managed build interval from the `startedAt` and `finishedAt` fields that
     `getBuild` (`GET /v1/projects/{projectId}/builds/{buildId}`,
     `docs/protocol/cloud/cloud-build-api.md:28`) returns
     (`docs/protocol/cloud/cloud-build-api.md:44-45`), as the wait that users
     see. A push build of the default branch runs without Changes
     (`docs/protocol/cloud/cloud-builds.md:63`). Also record the duration of
     the phase `Writing static output` from the build log. Also record the
     build reference of the managed build: the template ID and the build ID of
     its template build. Take it from `builds.template` in the `values.json`
     of the `plan-production` artifact of a Deploy run. Use the last Deploy
     run that released production before the build's `startedAt`. GitHub
     keeps that artifact for 7 days.
  4. Record step 2 beside the 480.8 s baseline and step 3 as a separate cloud
     figure in `docs/ops/build-template.md`. Give each figure with the
     releases, the conductive commits, and the build reference of its
     template.
- **Impact if no action:** Nobody knows the gain on the cloud template, where
  users wait for the build. The gain can differ from the development computer,
  because the sandbox has a different CPU and memory.
- **Needs:**
  - The `@mokly/mokly` releases 0.23.0, 0.24.0, and 0.25.1 or later, which
    npm holds.
  - E2B access to start one-shot `mokly-build-v10` sandboxes.
  - Write access to conductive to update its pin.
  - Access to the conductive project in Mokly Cloud.
  - Read access to the Deploy runs of this repository and their artifacts.
- **Done when:** `docs/ops/build-template.md` records the old and new
  `mokly build --no-changes` runs on `mokly-build-v10` with their
  `output.stage` spans. It also records one managed cloud build interval of
  conductive with a release from 0.25.1 on, and its build reference.
- **Related:**
  - `plans/follow-ups/runner-base-install-not-measured.md` and
    `plans/follow-ups/production-ingest-timing-not-reviewed.md`: the same kind
    of measurement on a real repository build.
  - `plans/follow-ups/index-room-under-file-ceiling.md`: a risk to step 3. The
    conductive index is near the file limit, so a newer conductive commit can
    fail to publish.
  - [default-sidecar-count.md](./default-sidecar-count.md): a shared cost, the
    build time of Conductive at `3371d05f2`. That item compared sidecar counts
    with `@mokly/mokly` 0.21.0 on the 8-vCPU template `mokly-build-v9`.
  - `plans/follow-ups/view-pass-cloud-build-time.md`: the same pin bump. It measures a managed pull request build of Conductive with the view pass, and the merge of its pin-bump pull request starts the push build that step 3 here needs.
