# Release the desktop viewer before the new layout

- **Severity:** Medium. **Effort:** Small. **Confidence:** Low. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from the plan of the branch
  `calummoore/comparison-copies-by-reference-nvrk`: an unchecked post-merge
  task of the plan that the branch deleted.
- **Location:** None.
- **Reason:** Both releases shipped, the npm release first, so no step is
  left and the item waits for the user to drop it.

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
  - `main` also moved the catalogue index to version 10, in #646
    (2026-12-02). A viewer that reads only index version 9 rejects an index
    10 catalogue as a whole, with the version failure, under the section
    "Upgrade to catalogue index 10" of `docs/guides/start/upgrade.md`. So
    when the npm release carries both changes, an older desktop app cannot
    open a publication of the new CLI at all.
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
    task had to prevent.
- **Task:** No step is left, because both releases shipped, the npm release
  first. Ask the user to drop this item. Merge no release pull request for
  it. The text below records the task as it was. Merge the desktop release
  pull request before the npm release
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
     layout.
- **Impact if no action:** A desktop user cannot open a publication that the
  new CLI built, when the desktop app reads only index version 9. When the app
  already reads index version 10, the user sees "The comparison could not be
  loaded." for each view that is not removed. This lasts until the desktop app
  updates. The npm release shipped first, and no later step can restore the
  order. After desktop 0.5.0 became the latest release on 2026-12-03, the
  problem stays only in an install that has not updated.
- **Needs:** Nothing now, because no step is left. Before both releases
  shipped, the task needed the two release pull requests, the right to merge
  them, and a Mac for the hand smoke test that
  `docs/protocol/cloud/desktop-distribution.md:247-250` requires before a
  desktop release pull request merges.
- **Done when:** The user drops this item, because its release order can no
  longer hold. The old condition: a desktop release with the merged viewer is
  the latest release of `mokly-ai/mokly-desktop` before the npm release pull
  request merges. The npm release pull request merged first. The desktop
  release `v0.5.0`, with the merged viewer, has been the latest release of
  the feed since 2026-12-03.
- **Related:**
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
    and it merges no npm release pull request. This task has no step left,
    so neither item waits for the other.
  - [cloud-comparison-check-after-deploy.md](./cloud-comparison-check-after-deploy.md):
    a weak link with the same cause, the new layout. This task has no step
    left, so neither item waits for the other.
