# Cloud build check waits for the cache upload

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 2 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 2 of the remote render cache:
  a new problem that the check of finding 200 found.
- **Location:**
  - `crates/mkc-publications/src/build_worker/execution.rs`,
    `DatabaseBuildWorker::execute_owned`, which finalizes an attempt only
    after `self.runner.run` returns, so after the publish process exits.
  - `crates/mkc-publications/src/build_worker/finalize.rs`,
    `Finalizer::finish`, which settles a running build whose
    `publication_id` is set as `published`.
  - `crates/mkc-publications/src/build_check_summary.rs`, `render`, which
    gives a `running` build the check title `Publishing`.
  - `packages/app/src/viewer/build-copy.ts`, the titles of the build card.
  - `crates/mkc-api/src/builds/projection.rs`, `build`, which sets
    `can_cancel` only while `publication_id` is none.
  - `packages/app/src/viewer/build-action.ts`, `buildAction`, and
    `packages/app/src/viewer/build-state.ts`, `buildSlot` and
    `referenceRowState`.
  - `docs/protocol/cloud/changes-check-builds.md`, section "Build States".
  - `docs/protocol/cloud/viewer-builds.md`, section "Build Card", and
    `docs/protocol/cloud/viewer-build-navigation.md`, sections "Build Route"
    and "History And Switcher".
  - `docs/protocol/cloud/render-cache.md`, section "Authorization", the rule
    of a build grant.
  - `docs/protocol/cloud/publication-ingest-lifecycle.md`, section "Build
    Uploads", where a Complete answer sets the build's `publication_id`.
  - `docs/architecture/cloud-data-flows.md`, section "Publishing", steps 7
    and 8.
  - `docs/protocol/mokly-render-cache-exchange.md`, section "Upload".
- **Reason:** Each option changes a requirement of the cloud build pages, such
  as the rows of the build check or the rule of the build grant, and no
  recorded user decision covers that change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Build check:** the GitHub check run of one cloud build. Its
    `build_checks` outbox writes it from the build state, under
    `docs/protocol/cloud/changes-check-builds.md`.
  - **Build grant:** the `mkb_` bearer token that Mokly Cloud gives one build
    attempt for its uploads and its cache requests.
  - **Ready commit:** the transaction of a successful Complete answer of the
    upload exchange. It makes the publication ready, and for a build it also
    consumes the grant and sets the build's `publication_id`.
  - **Cache upload:** the last part of the planned render cache exchange.
    After the Complete answer, `mokly publish` uploads the rendered documents
    that no lookup found.
- **Background:**
  - Stage 2 plans the cache upload inside the same `mokly publish` process,
    after the Complete answer. The whole upload, from the upload request to
    the end of the commit, stops after 300 seconds. `publish` prints its
    result lines before the upload starts. The exchange page rejected result
    lines after the upload, because the upload could then delay the result by
    300 seconds.
  - For a build attempt, the ready commit sets the build's `publication_id`,
    and the build stays `running`. The worker records the build `published`
    only when it finalizes the attempt.
  - `DatabaseBuildWorker::execute_owned` finalizes the attempt only after the
    runner returns, so after the publish process exits. `Finalizer::finish`
    then settles a build whose `publication_id` is set as `published`, for
    every runner outcome.
  - The build check renders the build state at each delivery. A `running`
    build gives `in_progress` with the title `Publishing`, naming the step. A
    `published` build gives the Changes result of its publication, with a
    link to it. The ready commit changes no state, so the check stays at
    `Publishing`.
  - The build card of the viewer reads "Publishing this branch" for a
    `running` build, with the Publish step Running. The card offers Cancel
    only while `canCancel` is true. `build` in
    `crates/mkc-api/src/builds/projection.rs` sets `canCancel` only while
    `publication_id` is none. `buildAction` in
    `packages/app/src/viewer/build-action.ts` offers Open catalogue only for
    a `published` build. So after the ready commit, the card offers no
    action.
  - The viewer pill, from `buildSlot`, and the switcher row, from
    `referenceRowState`, read "Publishing now" for a `running` build. Both
    functions are in `packages/app/src/viewer/build-state.ts`. The history
    panel already lists the ready publication, because
    `crates/mkc-store-pg/src/viewer/build_history.sql` lists a build only
    while its `publication_id` is null.
  - A build grant authorizes the cache while it is unexpired, and while its
    build is `running` on the grant's attempt with a live lease. This holds
    also after the ready commit consumed the grant. The cloud render cache
    page decided this, because the CLI uploads cache entries after its
    Complete answer.
  - A running build holds one of the two build slots of its workspace until
    its attempt ends (`docs/protocol/cloud/cloud-build-lifecycle.md`,
    "Claims, Leases And Retries").
  - The "Publishing" flow of `docs/architecture/cloud-data-flows.md` puts the
    check, step 7, before the cache upload, step 8. That order holds for CI
    uploads, whose check follows the ready event of the publication. A cloud
    build writes its check only through its `build_checks` outbox.
  - Nothing of the exchange is built yet. While `plans/remote-render-cache.md`
    exists, its Milestone 8 gives the exchange to cloud builds.
- **Problem:** In a cloud build, the cache upload keeps the build `running`
  after its publication is ready. So the build check and the build card say
  "Publishing" for as long as the upload takes, up to 300 seconds. The data
  flow shows the check before the upload, which holds only for CI uploads.
- **Impact if no action:** The author of a pull request waits up to 300
  seconds longer for the Changes result of a ready publication, and the card
  offers no action, neither Cancel nor Open catalogue. The build also keeps a
  build slot of its
  workspace for that time, so the next build of the workspace can wait.
- **Root question:** How does a cloud build show its result as soon as its
  publication is ready, while its cache upload still runs?
- **Options:**
  - **A.** Accept and document the delay. Correct steps 7 and 8 of the data
    flow for cloud builds. State in "Build States" that a build check gets
    its result when the publish process exits, up to 300 seconds after the
    publication is ready. Cost: the delay, the card with no action, and the
    held slot stay. Effort: Small.
  - **B.** Show the result at the ready commit. The ready commit also bumps
    the check outbox of the build. The check, the card, the pill, and the
    switcher row treat a `running` build whose `publication_id` is set as
    published. The history panel already does. The check then gives the
    Changes
    result of that publication, and the card reads "Published this branch"
    with Open catalogue. The build state stays `running` until the process
    exits, so the cache grant, cancellation, supersession, and finalization
    keep their rules. Cost:
    - The check and the card show a published build while the sandbox still
      uploads cache entries.
    - It changes `render` in `build_check_summary.rs`, the card copy in
      `build-copy.ts`, `buildAction` in `build-action.ts`, `buildSlot` and
      `referenceRowState` in `build-state.ts`, their tests, and the three
      viewer and check pages.
    - It needs no API change. The switcher row reads a `BuildSummary`, which
      has no `publicationId`. It can compare the `buildId` of its newest
      publication with the `id` of its newest build.
    - The build slot stays held during the upload.
    - Effort: Medium.
  - **C.** Move the build to `published` at the ready commit. Cost:
    - The grant rule must authorize the cache of a `published` build on the
      grant's attempt while its lease is live.
    - Lease renewal must accept such a build until its process exits.
      Otherwise the worker destroys the sandbox at the next renewal.
    - Finalization must accept a build that is already `published`, and
      still record `log_complete`. `finish_build` in
      `crates/mkc-store-pg/src/build/queries.rs` runs that update, through
      `finish` in `crates/mkc-store-pg/src/build/lifecycle.rs`.
    - It changes the state rules of `docs/protocol/cloud/cloud-build-lifecycle.md`,
      and the slot rule must say whether such a build still counts.
    - Effort: Large.
  - **D.** Run the cache upload as a separate runner step after the build
    ends. `mokly publish` skips its cache upload in a cloud build, the worker
    finalizes the build when `publish` exits, and then the runner runs a
    cache upload command in the same sandbox. Cost:
    - It needs a new CLI command or mode in the open exchange, which an older
      repository CLI lacks.
    - The first process must hand the second the list of the keys that it
      rendered and that no lookup found.
    - The grant and the sandbox must outlive the end of the build.
    - Effort: Large.
- **Left out:**
  - The cache upload before the Complete request, because it delays the
    publication by up to 300 seconds, which the exchange page rejects.
  - No cache upload from cloud builds, because it breaks the user decision of
    2026-12-01 that cloud builds read and write the cache.
  - A shorter upload limit for cloud builds, because it shortens the delay
    but does not remove it, and it changes the limits of the open exchange.
  - A detached upload process that outlives `mokly publish`, because the
    runner destroys the sandbox after every outcome
    (`docs/protocol/cloud/cloud-build-sandbox.md`, "Sandbox").
- **Wider fix:** B. The check and the card then follow the publication, for
  any work that the sandbox does after the ready commit.
- **Previous examples:** None found. Four rules already treat a set
  `publication_id` as the end of the work of a build:
  - Finalization settles every outcome with it as `published`.
  - Cancellation and supersession leave such a build unchanged
    (`docs/protocol/cloud/cloud-builds.md`, "Supersession And
    Cancellation").
  - The viewer projection gives such a build no Cancel (`can_cancel`).
  - The build history lists the publication in place of the build
    (`build_history.sql`).
- **Related:**
  - `plans/follow-ups/render-cache-waits-and-build-deadline.md`: the same
    planned exchange in cloud builds. That item covers the waits before the
    renders.
  - `plans/follow-ups/render-cache-ended-reference-scopes.md`: the same rule
    of the build grant. Its **Background** copies the rule that a build grant
    authorizes the cache while its build runs, which C here changes.
  - `plans/follow-ups/centralized-build-titles-escape-reverse-parity.md`:
    the same file. It owns the card titles in `build-copy.ts`, which B
    changes.
  - `plans/follow-ups/plan-refusal-outlives-upgrade.md`: the same file. It
    changes `build-action.ts`, which B changes.
  - `plans/follow-ups/build-warning-lost-when-attempt-task-stops.md` and
    `plans/follow-ups/token-mint-422-retries-as-infrastructure.md`: the same
    code. They change `execute_owned` and `finalize_attempt` in
    `execution.rs`, which D changes.
- **Recommendation:** B. It shows the result at the ready commit with no change
  to the build states, the cache grant, or the open exchange.
- **Action:** ask the user, because B changes the rows of
  `docs/protocol/cloud/changes-check-builds.md` and of the viewer build pages,
  and no recorded user decision covers that change.
