# The code-suggester override breaks the shared glob

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from finding 2 of the review of the dependency update
  pull request #624, branch `dependency-audit/main`.
- **Location:** the `code-suggester` scope at `package.json:130-132`, the entry
  `node_modules/glob/node_modules/minimatch` at `package-lock.json:17118`, the
  `minimatch` override entry at `docs/protocol/dependency-security.md:208-212`,
  and the override rule of the Update Policy at
  `docs/protocol/dependency-security.md:178-182`.
- **Reason:** The fix deletes an override that the protocol lists as a reviewed
  choice, and the removal condition of that entry does not hold.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **npm override:** an entry under `overrides` in the root `package.json`
    that forces the version of a nested package.
  - **ASAR:** the archive format of Electron apps. `@electron/asar` 3.4.1 packs
    a directory with the crawler `crawl(dir + '/**/*', { dot: true })` of
    `lib/crawlfs.js`, which uses `glob` 7.
  - **Strict audit:** the default mode of `npm run dependencies:check`. It
    fails on each advisory with no valid exception record.
  - **Daily dependency workflow:** `.github/workflows/dependency-audit.yml`. It
    runs the strict audit on `main` each day and maintains the dependency
    update pull request through `scripts/verification/dependency-audit-pr*.mjs`.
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
    `minimatch` override entry from `docs/protocol/dependency-security.md`.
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
  - **D.** Do A, and make the daily dependency workflow report each override
    scope whose removal keeps the strict audit clean. It reports only, so it
    adds no gate. Effort: Large.
- **Left out:** An exact `minimatch` 3 override: A gives the same tree with no
  rule. A newer `glob` major: it breaks the declared ranges of its three
  callers. `@electron/asar` 4: `app-builder-lib` 26.18.0 requires 3.4.1
  exactly. A test that the shared `glob` finds files: the behaviour of a
  third-party tool gets no test.
- **Wider fix:** C. It reads the lockfile, so it catches the next override that
  leaks into a shared install, for any package.
- **Previous examples:** The scope came with `21c86638f` on 2026-11-01, when
  `code-suggester` was the only user of `glob` 7. The squash commit
  `5cba4dc4b` of #350, which combined Mokly Cloud into the repository on
  2026-11-20, added `@electron/asar` and `rimraf` as users of the same install,
  and no check saw it.
- **Related:**
  - `plans/follow-ups/compatible-fixes-need-a-manual-search.md`: both are about
    overrides that stay after their reason is gone. Option D here and option A
    there change the same daily workflow. Option C here and option C there both
    change `npm run dependencies:check`. One change can serve both.
  - `plans/follow-ups/tar-audit-exceptions-end.md`: its Task allows a narrowly
    scoped `tar` 8 override, which options B and C govern. Both items change
    `package.json`, the lockfile, and the same maintenance list.
  - `plans/follow-ups/upgrade-expo-sdk-58.md`: it changes the next `minimatch`
    entry of the same maintenance list and the `@electron/universal`
    `minimatch` records.
- **Recommendation:** A. It gives `glob` 7 its declared `minimatch` 3.1.5, which
  has no advisory, and it removes the defect with no new gate. C protects the
  codebase best.
- **Action:** ask the user, because A deletes an override that
  `docs/protocol/dependency-security.md` lists as a reviewed choice, and the
  removal condition of that entry does not hold.
