# Release desktop before the index 11 CLI

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from the plan of the branch
  `calummoore/comparison-copies-by-reference-nvrk`: an unchecked post-merge
  task of the plan that the branch deleted. Updated on 2026-12-10, from the
  plan [`plans/smaller-catalogue-json.md`](https://github.com/mokly-ai/mokly/blob/fa38118049878def224a704d901dd907fba9f4d6/plans/smaller-catalogue-json.md) of the branch
  `calummoore/json-optimisation-plan-4bg8`, which its pull request deletes:
  its first two unchecked post-merge tasks, "Release the format change" and
  the merge of the desktop release pull request that holds the merge commit.
- **Location:** None.
- **Reason:** The order of two releases matters, and both releases come
  after the merge.

- **Terms:**
  - **Comparison generation layout:** the set of files that a comparison
    generation holds and their paths.
  - **Desktop release pull request:** the pull request of the `desktop`
    component of `release-please-config.json`, path `packages`, with the
    title "chore(main): release desktop X.Y.Z".
  - **npm release pull request:** the pull request of the `mokly` component
    of `release-please-config.json`, path `.`, with the title
    "chore(main): release X.Y.Z".
- **Background:**
  - Since the branch merged, a build with Changes writes a new comparison
    generation layout: no "after" copies, and no "before" copy of a view or
    page whose before bytes equal its current page.
  - `docs/protocol/mokly-format-versions.md:97-119` (Comparison Generation
    Layout) gives the rule. The layout has no number of its own, so an
    earlier viewer reads the new layout. It requests an after snapshot for
    each view that is not removed, and it shows "The comparison could not be
    loaded.". Only its comparisons of removed components and variants still
    load.
  - The failure also hits an unmodified view that a changed component
    affects, because such a view can compare, under
    `docs/guides/catalogue/changes.md:140-143`.
  - On 2026-12-02 #646 moved the catalogue index to version 10. The npm
    release 0.25.1 shipped that index and the new comparison layout. Desktop
    0.4.1 reads index 9 and rejects those catalogues.
  - The index 11 merge keeps the comparison layout and adds entry detail 5.
    Its npm release and desktop release both need the merge commit.
    [Index 11 cutover](../../docs/ops/mokly-release-cutover.md#index-11-cutover)
    describes that rollout.
  - The index 11 merge is the pull request of the branch
    `calummoore/json-optimisation-plan-4bg8`. It changes every format of the
    smaller catalogue JSON work at once: catalogue index 11, entry detail 5,
    one family detail file for each parent and its variants, one release and
    one cutover. On 2026-11-28 the user chose one pull request for every
    milestone, then one release: "we're not live yet".
  - On 2026-12-01 the plan of that branch made this call: the cutover
    includes a desktop release that holds the merge commit. Its reason: the
    desktop shell ships the web export inside its package, so an installed
    shell keeps the viewer of its own release. It opens the version error for
    every index 11 publication until it updates.
  - The Deploy run of the merge commit deploys the receiver and the app with
    the merge, with no package release. From then on the receiver accepts
    only catalogue index 11, and the app's viewer reads only entry detail 5.
    Step 2 of the Index 11 Cutover at
    `docs/ops/mokly-release-cutover.md:18-23` merges the desktop release pull
    request that holds the merge commit.
  - Until the first npm release that writes index 11 ships, the receiver
    refuses every upload from a released CLI with HTTP 426, at
    `docs/ops/mokly-release-cutover.md:24-30`. So the first index 11
    publications of customers and of cloud builds come with that release.
    The preview capture of a labelled pull request publishes with the
    workspace CLI, under `docs/ops/preview.md`, so it writes index 11 from
    the merge.
  - On 2026-12-10 the latest release of the feed `mokly-ai/mokly-desktop`
    was `v0.5.0`, of 2026-12-03, which reads index 10. The newest npm release
    was 0.27.0, which writes index 10. `.release-please-manifest.json` gave
    `"packages": "0.5.0"` for the desktop component and `".": "0.27.0"` for
    the npm component.
  - Release Please sets `bump-minor-pre-major: true` for the npm component in
    `release-please-config.json`. So the breaking format change gives the
    npm release 0.28.0, unless another release comes first.
  - A tag does not prove an npm release. On 2026-12-02 the tag of 0.25.0
    came at 20:30 UTC, and its npm publish failed at 21:04 UTC. npm has no
    0.25.0, and 0.25.1 was the first npm release of index 10.
  - `docs/guides/start/upgrade.md` ("Upgrade to comparisons that reuse
    current pages") tells embedders to upgrade `@mokly/viewer` with the CLI.
  - Customers and cloud builds publish with released CLIs. A cloud build runs
    the CLI that the lockfile of the project installs, under
    `docs/protocol/cloud/cloud-build-runner.md:96-97`. So the new layout
    reaches Mokly Cloud publications with the npm release, not with the
    merge.
  - The Electron desktop shell under `packages/desktop` bundles the app
    export with the viewer of its own release. So a desktop install reads the
    new layout correctly only after a desktop release built from a commit
    that holds the merge.
  - The updater of an installed app follows the latest release of the public
    feed `mokly-ai/mokly-desktop`, under `packages/desktop/README.md:24-26`.
  - The Mokly Cloud app hosts the workspace viewer and updates with each
    deploy.
  - Release Please opens the two release pull requests apart, because
    `release-please-config.json` sets `separate-pull-requests: true`. Each
    push to `main` updates them.
  - The release flow of the desktop app, under
    `packages/desktop/README.md:175-187`:
    - The merge of the desktop release pull request creates the tag
      `desktop-v{version}`.
    - `.github/workflows/release.yml` checks the tag and calls
      `.github/workflows/desktop-release.yml`. It runs these jobs only while
      the repository variable `MKC_CLOUD_CUTOVER_ENABLED` is `true`, at
      `.github/workflows/release.yml:48`.
    - The desktop workflow builds the macOS and Linux packages in sequence,
      signs and notarizes them on macOS, and uploads them to the draft
      release `v{version}` of `mokly-ai/mokly-desktop`.
    - Its job **Promote desktop release** then makes the draft the latest
      release, unless a higher version is latest.
  - Before 20:30 UTC on 2026-12-02, the latest releases were
    `desktop-v0.4.1` and `v0.24.0`. Both came from 2026-12-01, before the
    merge.
  - The merge is pull request #667, "write comparison copies by reference",
    merged on 2026-12-02 at 17:44 UTC.
  - The npm release pull request of 0.25.0 merged on 2026-12-02 at 20:30
    UTC. Its release notes list #667 and the move to catalogue index 10,
    #646. npm has no 0.25.0. The first npm release with the new layout is
    0.25.1, which npm got on 2026-12-02 at 23:40 UTC.
  - The desktop release pull request of 0.5.0 merged on 2026-12-03 at 04:14
    UTC. Its release notes list #667 and #646 too. The feed
    `mokly-ai/mokly-desktop` got its release `v0.5.0` on 2026-12-03 at 04:38
    UTC. On 2026-12-03 it was the latest release of the feed.
  - So the npm release with the new layout shipped about five hours before
    the desktop release with the merged viewer. This is the order that the
    task had to prevent. That release pair is past, and the task below holds
    the same order for the releases of the index 11 merge.
- **Task:** Merge the desktop release pull request before the npm release
  pull request, not together with it. When both merge at the same time, the
  npm release can finish first, because the desktop release builds both
  platforms in sequence, signs and notarizes on macOS, and then promotes its
  draft.
  1. After the merge, do the hand smoke test of **Needs**. Then merge the
     desktop release pull request.
  2. Wait until that desktop release is the latest release of the feed. The
     job **Promote desktop release** of the Release run then passes, and
     `gh api repos/mokly-ai/mokly-desktop/releases/latest --jq .tag_name`
     prints its `v{version}`.
  3. Then merge the npm release pull request, whose CLI writes the new
     index 11 format. This merge releases the format change. The user merges
     both release pull requests.
  4. Check that npm got the release: `npm view @mokly/mokly dist-tags`
     prints it as `latest`. Check that `crates/mokly-model/src/versions.rs`
     at its tag `v{version}` gives catalogue index 11. When the npm publish
     failed, the next release that npm gets is the first release of index
     11, as 0.25.1 was for index 10.
  5. The later steps of the Index 11 Cutover, from the raise of the CLI
     floor on, use that release. `plans/follow-ups/index-11-cutover-after-release.md`
     holds them.
- **Impact if no action:** An older desktop app shows the version error
  when it opens a publication built with index 11. This lasts until the
  desktop app updates. Once the npm release ships
  first, no later step can restore the order, so the task gets harder later.
  Without the npm release, every upload from a released CLI, cloud builds
  included, gets HTTP 426, and no later step of the cutover can run.
- **Needs:** The merge of the index 11 change into `main`. The desktop release pull request and the npm release pull
  request after the merge, and the right to merge them. A Mac for the hand
  smoke test that `docs/protocol/cloud/desktop-distribution.md:247-250`
  requires before a desktop release pull request merges: install from the
  `dmg`, sign in through the browser, open a project, and run **Check for
  updates**.
- **Done when:** The desktop release with the merged viewer is the latest
  release of `mokly-ai/mokly-desktop` before the npm release pull request
  whose CLI writes index 11 merges. Then npm lists that npm release as
  `latest`.
- **Related:**
  - [index-11-cutover-after-release.md](./index-11-cutover-after-release.md):
    the next steps of the same cutover. It raises the CLI floor to the npm
    release of step 3 here, publishes new commits with it and records the
    capture again. It waits for that release.
  - [conductive-index-11-cloud-sizes.md](./conductive-index-11-cloud-sizes.md):
    it measures conductive in the cloud with the npm release of step 3 here.
    It waits for that release.
  - [stable-publish-proof-incomplete.md](./stable-publish-proof-incomplete.md)
    and [publish-proof-needs-compatible-release.md](./publish-proof-needs-compatible-release.md):
    the publish proof needs the npm release of step 3 here, because every
    released CLI gets HTTP 426 until then. Both wait for that release.
  - [publish-smoke-switch-waits-for-floor.md](./publish-smoke-switch-waits-for-floor.md):
    its smoke switch comes after the floor raise, which comes after the npm
    release of step 3 here.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    the same section, `docs/protocol/mokly-format-versions.md` (Comparison
    Generation Layout), and the same cause. The layout has no number, so an
    earlier viewer requests files that the layout omits. That item names the
    viewer that a desktop app bundles as such a viewer. Neither item waits
    for the other.
  - [desktop-update-path-not-proven.md](./desktop-update-path-not-proven.md):
    this task reaches installed apps only through the updater, which follows
    the latest release. That item records that the install and update path
    has no proof yet. Neither item waits for the other.
  - [viewer-frames-refuse-desktop-host.md](./viewer-frames-refuse-desktop-host.md):
    a weak link with the same class of cause: a viewer change reaches
    desktop installs only through a desktop release. Its proof needs the
    cloud's version 6 probe and a desktop release with a version 6 adapter,
    and it merges no npm release pull request. Neither item waits for the
    other.
  - [cloud-comparison-check-after-deploy.md](./cloud-comparison-check-after-deploy.md):
    a weak link with the same cause, the new layout. The pull-request package
    of the desktop app targets main-preview, under
    `docs/protocol/cloud/desktop-distribution.md:14-16`. So the macOS hand
    smoke test can open the main-preview publication of that task before the
    npm release. Neither item waits for the other.
  - [upgrade-guide-passes-300-lines.md](./upgrade-guide-passes-300-lines.md):
    a weak link, the same file. This task cites the section "Upgrade to
    comparisons that reuse current pages" of `docs/guides/start/upgrade.md`.
    Option B of that item keeps the section on that page. Its option D can
    retire the section when it is older than the baseline release that the
    user chooses, and the section then stays only at a pinned GitHub link.
    Neither item waits for the other.
