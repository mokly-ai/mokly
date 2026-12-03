# The registry check is shorter than npm propagation

- **Severity:** High. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the publish of 0.25.1 in Release run 46982587392,
  found by the workspace branch `calummoore/mokly-npm-release-f3p9`.
- **Location:** `DEFAULT_RETRY_DELAYS` at
  `scripts/release/registry_verifier.mjs:11-17`, `publishPackages` in
  `scripts/release/publication.mjs` for the native packages, the publish and
  verify steps of the five JS packages at `.github/workflows/release.yml:283-334`
  with `scripts/release/registry.mjs`, the test "default propagation retries
  span five minutes" at `tests/release_registry.test.ts:109`, and the retry
  sentence at `docs/protocol/npm-release.md:154-157`.
- **Reason:** The fix changes the release workflow and a release requirement,
  and both releases finished with the documented reruns.

- **Source:** Implementation.
- **Category:** Process.
- **Terms:**
  - **Registry check:** the verification that the publish job runs after each
    `npm publish`. It downloads the registry metadata and tarball and rechecks
    them. It retries a missing version after 2, 4, 8, and 16 seconds, then
    nine times every 30 seconds: 14 attempts in 300 seconds of waiting.
  - **Publication order:** the rule of `docs/protocol/npm-release.md` that each
    package completes its registry check before the next package publishes,
    so that every installable package finds its dependencies.
- **Background:**
  - The publish job publishes the five native packages, then `@mokly/ui`,
    `@mokly/model`, `@mokly/frame`, `@mokly/viewer`, and `@mokly/mokly`. When
    the registry check of one package fails with `RegistryNotReadyError`, the
    job stops, and the later packages wait for a rerun.
  - A rerun skips each package that is already visible with the checked bytes.
    It publishes again only a package that npm reports as missing. It continues
    until the next slow package.
  - The publish job sets no `timeout-minutes`, so the GitHub default of 360
    minutes applies.
  - 0.24.0, Release run 46678585898, on 2026-12-01:
    - Attempt 1, publish job 142776591571, ran from 15:56:08Z to 16:08:15Z UTC.
      It failed because the metadata of `@mokly/native-darwin-x64@0.24.0` was
      not visible on npm. npm recorded that version at 16:09:23Z.
    - Attempt 2, publish job 142786568755, ran from 16:09:54Z to 16:30:35Z.
      It published six packages and failed because the metadata of
      `@mokly/viewer@0.24.0` was not visible. npm recorded that version at
      16:30:36Z.
    - Attempt 3 was cancelled before its publish job. The manual retry run
      46697866324, 16:59:46Z to 17:10:21Z, published the rest.
  - 0.25.1, Release run 46982587392, on 2026-12-02:
    - Attempt 1, publish job 143843151529, failed at 22:44:42Z because the
      tarball of `@mokly/native-linux-x64-gnu@0.25.1` was not visible. npm
      recorded that version at 22:41:43Z, and its metadata was visible from
      about 22:42Z. `npm view` showed the version at 22:45:18Z.
    - Attempt 2, publish job 143848268424, failed at 22:53:15Z because the
      metadata of `@mokly/native-linux-arm64-gnu@0.25.1` was not visible. Its
      `npm publish` returned at about 22:48:05Z. npm recorded that version at
      23:06:28Z, and `npm view` showed it at about 23:10Z, about 22 minutes
      after the publish.
    - Attempt 3, publish job 143861597733, 23:10:32Z to 23:41:03Z, published
      the other eight packages and passed.
  - The npm status page showed all systems operational at 23:04Z, while
    `@mokly/native-linux-arm64-gnu@0.25.1` was still missing.
- **Problem:** On slow days npm shows a new version later than the five
  minutes of the registry check, up to about 22 minutes. Then the publish job
  fails with a half-published release, and a rerun continues only until the
  next slow package.
- **Impact if no action:** Each slow release needs manual reruns and leaves
  some packages at the new version and others at the old one until then.
  Users of the old CLI are not affected, because it pins its native packages
  exactly.
- **Root question:** How does the publish job finish a release when npm
  shows a new version later than the current window?
- **Options:**
  - **A.** Raise the window of the registry check, for example to 30 minutes
    with retries every 60 seconds after the first backoff, and keep the
    publication order. Change the retry sentence of
    `docs/protocol/npm-release.md:154-157` and the five-minute test at
    `tests/release_registry.test.ts:109` in the same change. A slow day makes
    the publish job long: ten packages at 30 minutes fit the 360-minute
    default, and a longer window needs an explicit `timeout-minutes`.
    Effort: Small.
  - **B.** Do A, and publish by dependency level: the five native packages,
    `@mokly/ui`, and `@mokly/model` first, then `@mokly/frame`, then
    `@mokly/viewer`, then `@mokly/mokly`. Each level waits once for all its
    packages, so the waits of one level overlap. A package publishes only after
    its dependencies are visible, so the order rule keeps its purpose, but its
    words change. B changes `publishPackages` and the JS package steps of
    `.github/workflows/release.yml`. Effort: Medium.
  - **C.** Do A, and publish every package first, then verify all of them at
    the end. The waits overlap fully, but the CLI can become installable
    before its native packages are visible, which breaks the publication
    order. Effort: Medium.
- **Left out:** More manual reruns: that is the state today. A cache-busting
  request alone: in attempt 2 of 0.25.1, npm recorded the version 18 minutes
  after the publish returned, so no request could find it earlier.
- **Wider fix:** B. It keeps the dependency guarantee and shortens the job on
  slow days.
- **Previous examples:** The 0.24.0 release on 2026-12-01 and the 0.25.1
  release on 2026-12-02 above.
- **Recommendation:** A. It is the smallest change that would have finished
  both releases in one run. B protects the codebase best.
- **Action:** fix after merge, apply A, because Cal's parent session decided on
  2026-12-02 that this is a fix after merge and named a longer window. The
  branch that applies A changes the five-minute requirement in the same change
  and names the new window in its pull request, so that Cal can check the
  value before the merge.
