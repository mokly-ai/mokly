# The tar audit exceptions end on 2027-01-02

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from the dependency update pull request #624, branch
  `dependency-audit/main`. Refreshed after #673 added two records,
  after #735 added GHSA-9239-v992-p74f, and after #755 added
  GHSA-5qxq-cgm8-6j7r and GHSA-343g-5v7x-x325.
- **Location:** the records with `"package": "tar"` in
  `scripts/verification/dependency-audit-exceptions.json`, the `tar` entry at
  `package.json:126`, `package-lock.json`, `electron-builder` at
  `packages/desktop/package.json:25`, the `tar` entry at
  `docs/protocol/dependency-maintenance-choices.md:40-43`, the `tar` row at
  `docs/protocol/cloud/repository-layout.md:65`, and the archives under
  `crates/mkc-mokly-contract/fixtures/`.
- **Reason:** Only `tar` 8 fixes these advisories, and no release of the
  desktop packaging parents accepts `tar` 8 yet.

- **Terms:**
  - **Fixture packer:** the root `tar` development dependency that
    `xtask/scripts/mokly-fixtures.mjs` uses to write the contract fixture
    archives. The pinned-toolchains table of
    `docs/protocol/cloud/repository-layout.md` pins its exact version, and
    `cargo xtask toolchain-pins` compares that row with `package.json`.
  - **Private-app exception:** a dated record in
    `scripts/verification/dependency-audit-exceptions.json` that accepts one
    advisory at one install location reached from a private cloud workspace,
    here `packages/desktop`.
  - **Strict audit:** the default mode of `npm run dependencies:check`. It
    fails on each advisory with no valid record and on each expired record.
    It runs on Release Please and dependency update pull requests, in release
    preparation, and in the daily Dependency Audit workflow.
- **Background:**
  - The root pins `tar` 7.5.24. Desktop packaging reaches the same install
    through two parents. `packages/desktop/package.json` pins
    `electron-builder` 26.18.0, which pins `app-builder-lib` 26.18.0, which
    declares `tar` `^7.5.7`. `app-builder-lib` also needs `@electron/rebuild`
    `^4.2.1`, and `@electron/rebuild` 4.2.1 needs `node-gyp` `^12.2.0`, which
    declares `tar` `^7.5.4`.
  - On 2026-12-02 the newest releases still accepted only `tar` 7:
    `app-builder-lib` 26.18.1 and 27.0.0-alpha.15, `@electron/rebuild` 4.2.1,
    and `node-gyp` 13.1.0.
  - The `tar` records are every record with `"package": "tar"`. All of them
    take the same private-app path through `packages/desktop`,
    `electron-builder`, and `app-builder-lib`, and the end date 2027-01-02.
    Each reason names the fixing release: `tar` 8.0.0, or 8.0.2 for
    GHSA-7c32-79xj-j3jp. This command lists them:
    `node -e 'for (const r of require("./scripts/verification/dependency-audit-exceptions.json")) if (r.package === "tar") console.log(r.advisory, r.until)'`
  - `tar` 7.5.24 fixes GHSA-ph3c-p786-j4rp, so that advisory has no record.
  - The audit rejects an end date more than 31 days ahead, so a renewal needs
    a new risk review.
  - Six other files import the root `tar`:
    `scripts/verification/rust-audit-tool.mjs`,
    `scripts/release/packed_manifest.mjs`, `scripts/release/packed_docs.mjs`,
    `tests/release_packed_docs.test.ts`,
    `tests/installed_receiver_fixtures.test.ts`, and
    `tests/helpers/cold_base_fixture.ts`.
  - Two later `tar` advisories stopped the v0.25.0 release. GitHub published
    GHSA-9hmx-4f52-v64x and GHSA-xm6h-2993-3ch9 at 18:28Z and 18:33Z on
    2026-12-02. The strict audit of the CI of the release pull request #653
    still passed at 20:09:46Z, because `npm audit` did not report them yet.
    Release preparation reported them at 21:04:27Z in run 46964053526 and
    failed. It audits the checkout of the immutable tag, so a record added
    later cannot help that tag. The tags `v0.25.0` and `viewer-v0.25.0` and
    the GitHub release v0.25.0 exist, but npm has no 0.25.0 package. #673
    added the two records, and the release continued as 0.25.1. Cal decides
    later whether to mark the v0.25.0 release.
- **Task:** Before 2027-01-02, check whether `app-builder-lib`,
  `@electron/rebuild`, and `node-gyp` accept `tar` 8.0.2 or newer.
  - When they do, update them, move the root pin and the pinned-toolchains row
    to that release, and check the six other `tar` users. Run
    `cargo xtask mokly-fixtures`, review each changed archive byte, commit the
    changed fixtures, and delete every `tar` record.
  - When they do not, a narrowly scoped override can select `tar` 8 for these
    parents, but only after desktop packaging and `node-gyp` work with it.
  - Otherwise write a new risk review and new end dates in a reviewed change.
    Never extend a record automatically.
  - When `npm audit` reports a new `tar` advisory before then, add its record
    on `main` at once. A record for an advisory that `npm audit` does not
    report yet fails the strict audit as stale, so the record cannot come
    earlier.
- **Impact if no action:** From 2027-01-03 the strict audit fails, so no
  release pull request can pass `Required CI`, the CI job that `main` requires,
  and release preparation stops.
- **Needs:** Parent releases that accept `tar` 8, a tested override, or a new
  risk review.
- **Done when:** A fresh strict `npm run dependencies:check` passes with no
  `tar` record, or with reviewed new records, and
  `cargo xtask mokly-fixtures --check` and `cargo xtask toolchain-pins` pass.
- **Related:**
  - `plans/follow-ups/upgrade-expo-sdk-58.md`: the same exceptions file, the
    same expiry rule, and the same parent `app-builder-lib`, which also keeps
    the hoisted `minimatch` 10.2.6. Its records end first, on 2026-12-18.
  - `plans/follow-ups/release-changes-contract-fixture-bytes.md`: the same
    fixture generator and archives.
  - `plans/follow-ups/dependency-and-rust-updates.md`: its `npm update` step
    must keep the exact `tar` pin.
  - `plans/follow-ups/compatible-fixes-need-a-manual-search.md`: its options B
    and C would automate the search for parent releases that accept `tar` 8.
  - `plans/follow-ups/code-suggester-override-breaks-shared-glob.md`: its
    options B and C govern a narrowly scoped `tar` 8 override.
