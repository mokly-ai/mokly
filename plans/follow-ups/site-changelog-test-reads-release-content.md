# The site changelog test reads release content

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the release pull request #672 (0.25.1), found by
  the workspace branch `calummoore/mokly-npm-release-f3p9`.
- **Location:** the tests at `apps/site/tests/changelog.test.ts:55-72`,
  `CHANGELOG_FILE` at `apps/site/src/changelog/releases.ts:20`, the heading
  table in `apps/site/src/changelog/groups.ts`, `GROUP_NAMES` at
  `apps/site/src/components/changelog/facts.ts:38`, and its mockup copy at
  `docs/mockups/src/screens/design/site/parts/changelog-facts.ts:34`.
- **Reason:** The release pull request #672 needed a quick fix of one
  assertion, and the assertion that stays can fail only on a release with a
  revert.

- **Source:** Implementation.
- **Category:** Test.
- **Terms:**
  - **Release pull request:** the pull request that Release Please opens with
    the title `chore(main): release X.Y.Z`. It writes the newest section of
    `CHANGELOG.md`, and its merge publishes the release.
  - **`CHANGELOG_FILE`:** the `CHANGELOG.md` of the installed `@mokly/mokly`
    package. `packages/mokly/scripts/build.mjs:62-65` copies the root
    `CHANGELOG.md` there, and `.gitignore:25` ignores the copy, so the tests
    need `npm run build` first. `npm test --workspace @mokly-cloud/site` runs
    them.
- **Background:**
  - The test "the newest release is first and keeps its link and notes" at
    `apps/site/tests/changelog.test.ts:55` reads the newest section of the
    live changelog.
  - Until the 0.25.1 release, it required a Features group in the newest
    release. Release 0.25.1 had only Bug Fixes and Performance Improvements,
    so "Site checks" failed on #672 in run 46977661167 with
    `assert.ok(newest.groups.some((group) => group.kind === "features"))`.
  - #672 replaced that line before its squash merge as `299a98e11`: each
    group of the newest release must have a kind that the page knows, not
    `other`.
  - `apps/site/src/changelog/groups.ts` knows breaking changes, features, bug
    fixes, performance, refactoring, documentation, and dependencies.
  - `release-please-config.json` sets no `changelog-sections`, so the defaults
    of Release Please 17.6.0 apply. They show a "Reverts" section, from
    `DEFAULT_CHANGELOG_SECTIONS` in
    `node_modules/release-please/build/src/util/filter-commits.js`, and
    `scripts/verification/pull-request-title.mjs:13` accepts the `revert`
    type.
- **Problem:** The test checks the content of a release, not only the
  behaviour of the parser. A release with a `revert:` commit writes a
  "Reverts" group, which the page names `other`, so the test fails on that
  release pull request.
- **Impact if no action:** A release pull request that Release Please writes
  correctly fails `Required CI` until someone changes the test. After the
  merge the same test fails on `main` for every pull request.
- **Root question:** How do the site tests prove the changelog parser without
  depending on what each release contains?
- **Options:**
  - **A.** Add a kind `reverts` for the "Reverts" heading. It needs an entry in
    `groups.ts`, in `GROUP_NAMES` at
    `apps/site/src/components/changelog/facts.ts:38`, and in the mockup copy at
    `docs/mockups/src/screens/design/site/parts/changelog-facts.ts:34`, and it
    adds a visible group to the page. A later default section breaks the test
    again. Effort: Small.
  - **B.** Move only the group-kind check to fixed input. A fixture changelog
    with every known heading, in the same way as the parser tests at line 74
    and later, proves that each heading parses to its kind. The live test
    keeps every assertion that holds for each Release Please section: the
    version, the date, the anchor, the compare link, and the groups with
    notes. Effort: Small.
  - **C.** Do B, and add a check that compares the visible default sections of
    the pinned Release Please with the heading table, so that a new section
    fails in the pull request that moves the pin. Effort: Medium.
- **Left out:** Deleting the live test: its other assertions still catch a
  parser defect on real input.
- **Wider fix:** B. No release content reaches the kind check, so no later
  section can break it.
- **Previous examples:** The failure of "Site checks" on #672, the first case
  of this class.
- **Related:** `plans/follow-ups/release-changes-contract-fixture-bytes.md`:
  the same symptom. A check of the release pull request fails `Required CI`
  until someone adds a commit, and Release Please drops that commit on the
  next push to `main`.
- **Recommendation:** B. It keeps each assertion, and the result no longer
  depends on release content.
- **Action:** fix after merge, apply B, because it changes only tests,
  removes no assertion, and changes no requirement.
