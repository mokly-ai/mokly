# The code-suggester override breaks the shared glob

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from finding 2 of the review of the dependency update
  pull request #624, branch `dependency-audit/main`.
- **Location:** the `code-suggester` scope in `package.json`, the entry
  `node_modules/glob/node_modules/minimatch` in `package-lock.json`, the
  `minimatch` override entry at `docs/protocol/dependency-maintenance-choices.md:19-23`,
  and the override rule of the Update Policy at
  `docs/protocol/dependency-security.md:176-180`.
- **Reason:** The fix deletes an override that the protocol lists as a reviewed
  choice, and the removal condition of that entry does not hold.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **npm override:** an entry under `overrides` in the root `package.json`
    that forces the version of a nested package.
  - **ASAR:** the archive format of Electron apps. `@electron/asar` 3.4.1 packs
    a directory through `crawl` of `lib/crawlfs.js:49`, which uses `glob` 7.
    `lib/asar.js:71` calls it with the pattern of the directory and its
    `globOptions`.
  - **Strict audit:** the default mode of `npm run dependencies:check`. It
    fails on each advisory with no valid exception record.
  - **Daily dependency workflow:** `.github/workflows/dependency-audit.yml`. It
    runs the strict audit on `main` each day and maintains the dependency
    update pull request through `scripts/verification/dependency-audit-pr.mjs`
    and its `dependency-audit-pr-*.mjs` modules.
- **Background:**
  - `package.json` forces `minimatch` 11.0.10 under `code-suggester`, a
    dependency of Release Please 17.6.0. The scope dates from 2026-11-01. Then
    GHSA-g3hv-75wg-m249 covered every `minimatch` release before 11.0.1, also
    `minimatch` 3. Since 2026-11-04 its range starts at 7.0.0, and no current
    advisory covers `minimatch` 3.1.5.
  - npm installs one shared `glob` 7.2.3 at `node_modules/glob`. Three packages
    use it: `code-suggester`, `@electron/asar`, and `rimraf` 2.6.3, which comes
    through `temp` 0.9.4 of `electron-winstaller` 5.4.0. `glob` declares
    `minimatch` `^3.1.1`, but the scope puts 11.0.10 at
    `node_modules/glob/node_modules/minimatch`.
  - `glob` 7 cannot use `minimatch` 11. `code-suggester` never loads `glob`.
  - The protocol entry says: "Remove the scope when, without it, every
    `minimatch` under `code-suggester` resolves to 11.0.8 or newer."
- **Problem:** The ASAR directory crawler finds nothing through this `glob`. A
  check ran it on `packages/desktop` in temporary installs of `@electron/asar`
  3.4.1 and `glob` 7.2.3. It returned 0 entries with `minimatch` 11.0.10 and
  with 11.0.3, and 82 entries, 77 files and 5 directories, with 3.1.5.
  `createPackage` with 11.0.10 writes a 28-byte archive with no entry and no
  error.
- **Impact if no action:** A directory-based ASAR pack writes an empty archive
  from a full directory. `@electron/universal` 2.0.3 calls the crawler, for a
  universal macOS build. `app-builder-lib` 26.18.0 packs from streams, and
  `packages/desktop/electron-builder.yml` builds no universal app, so the
  current desktop builds do not use the crawler.
- **Root question:** How do the tools that share `glob` 7 get a compatible
  matcher that passes the audit?
- **Options:**
  - **A.** Delete the `code-suggester` scope. Regenerate the lockfile with npm
    11.21.0 and `npm install`. The expected lockfile diff is three entries
    under `node_modules/glob/node_modules/`: `minimatch` 3.1.5,
    `brace-expansion` 1.1.22, and `balanced-match` 1.0.2. Delete the
    `minimatch` override entry from `docs/protocol/dependency-maintenance-choices.md`.
    The strict audit then exits 0 with 29 accepted risks, and the crawler finds
    the 82 entries. Effort: Small.
  - **B.** Do A, and change the override rule of the Update Policy: an override
    must not change an install that a package outside its scope loads, and
    each removal condition is "the strict audit passes without the scope". No
    check enforces a written rule. Effort: Small.
  - **C.** Do A, and add a lockfile check to `npm run dependencies:check` that
    fails the audit for each override that forces a version outside a declared
    range on an install that a package outside the scope also loads. It can
    reuse `resolveDependency` of
    `scripts/verification/dependency-audit-lockfile.mjs`. It is a new gate,
    which only the user can approve. Effort: Medium.
  - **D.** Update Release Please to 17.9.0 or newer, and delete the scope in
    the same change. Release Please 17.9.0, published on 2026-06-09, has no
    `code-suggester` dependency, so the scope then has no target. The pin moves
    only with the action and the schema (`docs/protocol/dependency-maintenance-choices.md:45-48`),
    so the change also moves the `release-please` pin in `package.json`, the action at
    `.github/workflows/release.yml:41`, the `$schema` at
    `release-please-config.json:2`, and the v17.6.0 link at
    `docs/protocol/npm-release-management.md:208`. It deletes the `minimatch`
    entry at `docs/protocol/dependency-maintenance-choices.md:19-23` and updates the
    `release-please` entry. The latest action release, v5.0.0 of 2026-04-22,
    bundles Release Please 17.6.0, and no release of the action bundles 17.9.0
    yet, so the wait has no known end. Effort: Medium.
  - **E.** Do A, and make the daily dependency workflow report each override
    scope whose removal keeps the strict audit clean. It reports only, so it
    adds no gate. Effort: Large.
  - **F.** Give the release tools a separate npm install with its own
    lockfile, so that their overrides cannot change the desktop dependency
    tree. The release tools are the `release-please` pin, which
    `scripts/release/version_updates.mjs:5` imports and
    `tests/release_config.test.ts` tests. F changes the one-lockfile rule at
    `docs/protocol/repository-layout.md:62-63` and adds an install and an audit
    to maintain. Effort: Large.
- **Left out:** An exact `minimatch` 3 override: A gives the same tree with no
  rule. A newer `glob` major: it breaks the declared ranges of its three
  callers. `@electron/asar` 4: `app-builder-lib` 26.18.0 requires 3.4.1
  exactly. A test that the shared `glob` finds files: the behaviour of a
  third-party tool gets no test. An upstream release of `code-suggester`
  without `glob`: its latest release 5.0.1 still declares `glob` `^7.1.6`,
  and D removes `code-suggester` instead. Moving the npm `release-please` pin
  to 17.9.0 before the action moves: it breaks the rule at
  `docs/protocol/dependency-maintenance-choices.md:45-48`, which keeps the
  configuration checks on the parser of the release. Running Release Please
  through its npm command line in place of the action: the release workflow
  reads the outputs of the action at `.github/workflows/release.yml:32-37`,
  and a rewrite of that workflow is larger than D.
- **Wider fix:** C. It reads the lockfile, so it catches the next override that
  leaks into a shared install, for any package. F is structural, but it
  protects only the release tools.
- **Previous examples:** The scope came with `21c86638f` on 2026-11-01, when
  `code-suggester` was the only user of `glob` 7. The squash commit
  `5cba4dc4b` of #350, which combined Mokly Cloud into the repository on
  2026-11-20, added `@electron/asar` and `rimraf` as users of the same install,
  and no check saw it.
- **Related:**
  - `plans/follow-ups/compatible-fixes-need-a-manual-search.md`: both are about
    overrides that stay after their reason is gone. Option E here and option A
    there change the same daily workflow. Option C here and option C there both
    change `npm run dependencies:check`. One change can serve both.
  - `plans/follow-ups/tar-audit-exceptions-end.md`: its Task allows a narrowly
    scoped `tar` 8 override, which options B and C govern. Both items change
    `package.json`, the lockfile, and the same maintenance list.
  - `plans/follow-ups/upgrade-expo-sdk-58.md`: it changes the next `minimatch`
    entry of the same maintenance list and the `@electron/universal`
    `minimatch` records.
  - `plans/follow-ups/release-please-shared-token-rate-limit.md`: option D here
    changes the action at `.github/workflows/release.yml:41`, and its option B
    adds a token step before the same step.
  - `plans/follow-ups/dependency-and-rust-updates.md`: its Task keeps the exact
    `release-please` pin, which option D here moves. Both change
    `package-lock.json`.
- **Recommendation:** A. It gives `glob` 7 its declared `minimatch` 3.1.5, which
  has no advisory, and it removes the defect with no new gate. C protects the
  codebase best.
- **Action:** ask the user, because A deletes an override that
  `docs/protocol/dependency-maintenance-choices.md` lists as a reviewed choice, and the
  removal condition of that entry does not hold.
