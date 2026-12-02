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
    Assembly reads a view that does not fit its 256 MiB bound from the render
    cache, the in-memory cache of rendered documents. With a CLI whose `build`
    and `publish` read the render store, it then reads the render store.
    Releases from 0.20.0 to 0.24.0 read that store only in Serve. The view
    renders again only when none of them holds it.
  - Render store: the on-disk store of rendered documents in the user's cache
    directory, under `docs/protocol/mokly-render-store.md`. A fresh sandbox
    starts with an empty store.
  - Parallel output renders: since #639 of 2026-12-01, assembly in
    `crates/mokly-static/src/assembly_views.rs` reads its head views in
    parallel, and renders again each view that it cannot read. The number of
    sidecars that the pool can run limits how many of them render at once.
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
  `crates/mkc-build-sandbox/src/command.rs:36`). It runs the repository's own
  `node_modules/.bin/mokly`; conductive pins `"@mokly/mokly": "0.21.0"`. With
  `CI=1`, the CLI selects its plain output
  (`crates/mokly-cli/src/output.rs:19`). The pinned 0.21.0 prints no phase
  durations there. Since #647 of 2026-12-02, plain output prints the duration
  of each phase when the next phase starts
  (`crates/mokly-cli/src/one_shot/phases.rs:29-41`). No release contained
  #647 on 2026-12-02: the newest release, 0.24.0, predates it. An earlier
  conductive cloud publish took 10 to 12 minutes, but no build record is named
  for it, and Mokly Cloud deletes build records 30 days after they finish by
  default (`docs/protocol/cloud/cloud-builds.md:184-186`). Before the change,
  assembly rendered 5,898 of 6,884 views again, one at a time. On a 4 vCPU,
  7.7 GiB development computer, `mokly build --no-changes` for conductive at
  `3371d05f2` fell from 349 s and 330 s to 255 s and 272 s with the change.
  These figures were measured before stage 1 of `plans/remote-render-cache.md`.
  Stage 1 makes `build` and `publish` read the render store after a render
  cache miss, and offer each document that they render to the store as soon as
  its checks allow. In a fresh sandbox, a view that the head capture drops then
  comes back from the store that the same build fills. It renders again only
  when the store does not hold it, for example because the writer dropped its
  offer. So with a release that contains stage 1, `output.stage` can hold far
  fewer second renders. No release contained stage 1 on 2026-12-02. On that
  day, runs on a development computer with 4 vCPU and 7.76 GiB compared
  release builds of mokly `main` at `0af02ed9a` and of the stage 1 branch
  before its last fixes, on conductive at `9c2f1198a`. A cold
  `mokly build --no-changes`, with an empty store, took 283.69 s with 98.9 s
  of `output.stage` before stage 1, and 206.40 s with 30.9 s of
  `output.stage` with stage 1. The stage 1 run made 7,158 sidecar renders in
  place of 12,783, and its store dropped 349 offers. Nobody has measured
  stage 1 on the cloud template. Deploy run 46678585928 released production
  with `mokly-build-v11` at 15:55:00Z on 2026-12-01, as
  `docs/ops/build-template.md` records.
  `mokly-build-v11` has the Dockerfile and the resources of v10. Its start
  command turns on swap, which #631 added.
- **Task:**
  1. Wait for an `@mokly/mokly` release that contains the parallel output
     renders. `packages/mokly/package.json` gives the version on `main`. The
     old CLI is the newest release without it. The first release with the
     change is 0.24.0, from #619 of 2026-12-01. So the old CLI is 0.23.0.
     The new CLI is the newest release when the task runs. Find out whether
     it contains stage 1, which **Background** describes: with stage 1, its
     `mokly build --debug-timings` writes `render.store` records. When it
     contains stage 1, step 2 measures the parallel output renders and the
     render store reads together, because each fresh sandbox starts with an
     empty store that the build fills as it renders.
  2. In fresh one-shot sandboxes of `mokly-build-v10`, check out conductive at
     `3371d05f2`, install, and run `mokly build --no-changes --debug-timings`
     with the old CLI and the new CLI, two runs each, in turn. Give each run
     an empty render store: a sandbox of its own, or `XDG_CACHE_HOME` set to a
     new empty directory. Otherwise a run with stage 1 reads the documents that
     an earlier run stored, in place of rendering them. Create each sandbox
     with a lifetime longer than the build, at least 30 minutes; the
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
     template. Say whether the new release contains stage 1.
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
  `output.stage` spans, and says whether the new release contains stage 1. It
  also records one managed cloud build interval of conductive with the new
  release and its build reference.
- **Related:**
  - `plans/follow-ups/render-cache-downloads-cost-egress.md`: the sandbox time of this cloud build sets the saving that the render cache download must beat.
  - `plans/follow-ups/cloud-progress-folding-unproven.md`: the same wait for
    a release, and the same update of the conductive pin and push build. When
    the new release contains #647, the managed build of step 3 can also serve
    its check of the progress lines on the build card.
  - `plans/follow-ups/page-write-window-head-of-line.md`: a shared cost. The
    page-write stream whose window that item changes runs inside the
    `output.stage` span that step 2 records.
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: the
    `output.stage` span of step 2 holds the second renders of the views that
    the render store does not hold, which its option E accepts. The span also
    holds the file writes and the restore of the kept views, so it bounds
    their cloud cost and does not measure it alone.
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
