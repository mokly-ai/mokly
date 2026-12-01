# Measure the conductive cloud publish after parallel renders

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-01, from branch `calummoore/cpu-performance-issue-59gf`,
  the post-merge task of its plan.
- **Location:** None.
- **Reason:** A cloud build runs the Mokly CLI that the repository pins, so
  the change reaches it only after an npm release and a conductive update.

- **Terms:**
  - Conductive: the repository `Firna-AI/conductive`, a large Mokly catalogue
    with `mokly.config.json` at its root. The team uses it to measure build
    time.
  - E2B: the sandbox service that runs Mokly Cloud builds.
    `mokly-build-v10` is the build template, 4 vCPU and 8192 MiB.
  - Head capture: the bounded in-memory store of rendered views that
    `mokly build` and `mokly publish` fill once before they write output.
    Views that do not fit its 256 MiB bound render again when assembly writes
    them.
  - Parallel output renders: since 2026-11-30, assembly in
    `crates/mokly-static/src/assembly_views.rs` renders those dropped views on
    every sidecar, instead of one at a time.
- **Background:** A Mokly Cloud build runs the repository's own
  `node_modules/.bin/mokly` (`crates/mkc-build-sandbox/src/publish.rs:43-68`,
  `docs/protocol/cloud/cloud-build-runner.md:132-147`). Only a repository
  without one runs `@mokly/mokly@latest` from npm. Conductive pins
  `"@mokly/mokly": "0.21.0"` in its `package.json`. The baseline is in
  `docs/ops/build-template.md`: on `mokly-build-v10`, conductive at
  `3371d05f2` with 0.21.0 ran `mokly build --no-changes` in 480.8 s, with a
  6802 MiB peak. Before the change, assembly rendered 5,898 of 6,884 views
  again, one at a time. On a 4 vCPU, 7.7 GiB development computer,
  `mokly build --no-changes` for conductive at `3371d05f2` fell from 349 s and
  330 s to 255 s and 272 s with the change. Nobody measured the change in E2B.
  The first release with the change also holds every change after 0.21.0,
  including the streamed output of PR #629, so the comparison measures them
  together.
- **Task:**
  1. Wait for an `@mokly/mokly` release that contains the parallel output
     renders. `packages/mokly/package.json` gives the version on `main`.
  2. Update conductive to pin that release, and push it to its default
     branch. A push build of the default branch runs without Changes, like
     `--no-changes` (`docs/protocol/cloud/cloud-builds.md:63`). A
     `requestBuild` call (`docs/protocol/cloud/cloud-build-api.md:30`) on the
     default branch also works.
  3. Read the build time from the `startedAt` and `finishedAt` fields of the
     build record (`docs/protocol/cloud/cloud-build-api.md:44-45`), and the
     `mokly build` time from the build log.
  4. Record both, with the release, the conductive commit, and the peak
     memory when the log gives it, in `docs/ops/build-template.md` beside the
     480.8 s baseline.
- **Impact if no action:** Nobody knows the gain in the cloud, where users wait
  for the build. The gain can differ from the development computer, because the
  sandbox has a different CPU and memory.
- **Needs:** An `@mokly/mokly` release with the change, write access to
  conductive to update its pin, and access to the conductive project in Mokly
  Cloud.
- **Done when:** `docs/ops/build-template.md` records one `mokly-build-v10`
  build time of conductive with a release that contains the change, beside
  the 480.8 s baseline.
- **Related:**
  - `plans/follow-ups/head-capture-overflow-renders-twice.md`: this run gives
    the cloud cost of the second renders that its option A keeps.
  - `plans/follow-ups/plan-reservation-round-trips.md`: the same conductive
    publish can record the production round-trip time that it lacks.
  - `plans/follow-ups/runner-base-install-not-measured.md` and
    `plans/follow-ups/production-ingest-timing-not-reviewed.md`: the same kind
    of measurement on a real repository build.
  - `plans/follow-ups/index-room-under-file-ceiling.md`: a risk to this task.
    The conductive index is near the file limit, so a newer conductive commit
    can fail to publish.
