# The tar audit exceptions end on 2027-01-02

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-12-02, from the dependency update pull request #624, branch
  `dependency-audit/main`.
- **Location:** the `tar` records of
  `scripts/verification/dependency-audit-exceptions.json` (lines 150 to 387),
  the `tar` pin in `package.json`, `package-lock.json`, `packages/desktop/package.json:25`,
  the `tar` bullet of `docs/protocol/dependency-maintenance-choices.md` (line 40), the
  `tar` row of `docs/protocol/cloud/repository-layout.md:65`, and the archives
  under `crates/mkc-mokly-contract/fixtures/`.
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
    through two parents. `packages/desktop/package.json:25` pins
    `electron-builder` 26.18.0, which pins `app-builder-lib` 26.18.0, which
    declares `tar` `^7.5.7`. `app-builder-lib` also needs `@electron/rebuild`
    `^4.2.1`, and `@electron/rebuild` 4.2.1 needs `node-gyp` `^12.2.0`, which
    declares `tar` `^7.5.4`.
  - The newest releases still accept only `tar` 7: `app-builder-lib` 26.18.1
    and 27.0.0-alpha.15, `@electron/rebuild` 4.2.1, and `node-gyp` 13.1.0.
  - GitHub published 18 advisories against `tar` 7 between 2026-12-01 and
    2026-12-02. `tar` 7.5.24 fixes one of them, GHSA-ph3c-p786-j4rp. Of the
    other 17, `tar` 8.0.0 fixes 16, and 8.0.2 fixes GHSA-7c32-79xj-j3jp. The
    newest release is 8.0.5.
  - 17 private-app records through `packages/desktop` accept them until
    2027-01-02 UTC. The audit rejects an end date more than 31 days ahead, so
    a renewal needs a new risk review.
  - Six other files import the root `tar`:
    `scripts/verification/rust-audit-tool.mjs`,
    `scripts/release/packed_manifest.mjs`, `scripts/release/packed_docs.mjs`,
    `tests/release_packed_docs.test.ts`,
    `tests/installed_receiver_fixtures.test.ts`, and
    `tests/helpers/cold_base_fixture.ts`.
- **Task:** Before 2027-01-02, check whether `app-builder-lib`,
  `@electron/rebuild`, and `node-gyp` accept `tar` 8.0.2 or newer.
  - When they do, update them, move the root pin and the pinned-toolchains row
    to that release, and check the six other `tar` users. Run
    `cargo xtask mokly-fixtures`, review each changed archive byte, commit the
    changed fixtures, and delete the `tar` records.
  - When they do not, a narrowly scoped override can select `tar` 8 for these
    parents, but only after desktop packaging and `node-gyp` work with it.
  - Otherwise write a new risk review and new end dates in a reviewed change.
    Never extend a record automatically.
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
