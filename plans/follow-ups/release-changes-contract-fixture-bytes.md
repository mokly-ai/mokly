# Each release changes the contract fixture bytes

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the 0.25.0 release pull request #653, found by
  the workspace branch `calummoore/mokly-npm-release-f3p9`.
- **Location:** `xtask/scripts/mokly-fixtures.mjs:151-156` (the version check)
  and `:176-180` (the drift message), `xtask/scripts/mokly-fixture-normalize.mjs:5`
  and `:11-71`, `crates/mokly-cli/build.rs:40-60`,
  `crates/mokly-graph/src/config_key.rs:9-24`,
  `docs/protocol/ci-verification.md:131-133`, and
  `docs/protocol/cloud/mokly-fixture-regeneration.md:63-66`, `:78-79`, and
  `:106-107`.
- **Reason:** Each option changes the release procedure, a fixture
  requirement, or the build of the fixture binary, and no option is clearly
  best before a check shows that a placeholder build is possible.

- **Source:** Implementation.
- **Category:** Process.
- **Terms:**
  - **Contract fixtures:** the golden archives and JSON files under
    `crates/mkc-mokly-contract/fixtures`. `cargo xtask mokly-fixtures` builds
    them from the workspace Mokly build, and the cloud contract tests read
    them.
  - **Drift check:** `cargo xtask mokly-fixtures --check`. The `cloud-fixtures`
    suite runs it in the CI job `Workspace checks (contracts)`. It rebuilds
    the fixtures in temporary storage and fails when one byte or one file name
    differs.
  - **Release pull request:** the pull request that Release Please opens with
    the title `chore(main): release X.Y.Z`. It raises the version of every
    published package. Its merge tags and publishes the release.
  - **`Required CI`:** the CI job that `main` requires before a merge. It
    fails when any verification job, `Workspace checks (contracts)` included,
    fails (`.github/workflows/ci.yml:1051`).
- **Background:**
  - `crates/mokly-cli/build.rs` embeds the npm package version of
    `packages/mokly/package.json` into the native binary as `MOKLY_VERSION`.
    The sidecar reads the same file when it runs, and its hello requires the
    exact version.
  - The build graph hashes that version into its configuration key in
    `crates/mokly-graph/src/config_key.rs`. Every document key, deployment ID,
    inventory, and archive checksum of a build depends on that key.
  - The fixture generator replaces `moklyVersion` in the upload envelope with
    the placeholder `0.0.0`, fixes `exportedAt`, and writes the new digest and
    size of the envelope into the export marker. It changes no other producer
    byte.
  - So a version change alone changes ten fixture files: `checksums.json`,
    `dogfood.tar.gz`, `index-v10.json`, `inventory.json`,
    `moves-checksums.json`, `moves-export.tar.gz`, `moves-index-v10.json`,
    `moves-inventory.json`, `moves-plan.tar.gz`, and `plan.tar.gz`.
  - `docs/protocol/ci-verification.md` says: "Fixed placeholder versions keep
    release numbers out of fixture drift."
    `docs/protocol/cloud/mokly-fixture-regeneration.md` says: "A release alone
    changes no fixture." It also forbids normalizing content "beyond the
    client time and release attribution".
- **Problem:** The requirement says that a release number does not change the
  fixtures, but each release changes ten fixture files. The drift check fails
  on each release pull request with "Mokly fixture drift: checksums.json,
  dogfood.tar.gz, index-v10.json, [...]. Run cargo xtask mokly-fixtures and
  review the changes." `Required CI` stays red until a person or an agent adds
  a regeneration commit.
- **Impact if no action:** Each release waits for a manual commit. Each push
  to `main` makes Release Please rewrite the release branch and drop that
  commit, so the commit must follow the last Release Please update.
- **Root question:** How does a release pull request pass the drift check with
  no manual step?
- **Options:**
  - **A.** Keep the manual step. Change the two requirements in
    `docs/protocol/ci-verification.md` and
    `docs/protocol/cloud/mokly-fixture-regeneration.md` to say that each
    release pull request regenerates the fixtures after the last Release Please
    update. The manual step and its wait stay. Effort: Small.
  - **B.** Add a job to the Release workflow that regenerates the fixtures on
    the release branch after each Release Please update. It needs a full
    workspace build in that job. It must push with `RELEASE_PLEASE_TOKEN`,
    because a commit pushed with the fallback `github.token` starts no CI.
    Effort: Medium.
  - **C.** Make the generator build its own fixture binary and sidecar with the
    placeholder version `0.0.0`, so that no release number reaches a fixture
    byte. Three places must agree on `0.0.0`: the version that
    `crates/mokly-cli/build.rs` embeds, the `package.json` that the sidecar
    reads, and the native package version that the shim requires. Today the
    generator runs the `npm run build` output through
    `packages/mokly/bin/mokly.mjs`, so C adds a second native and sidecar build
    to each fixture run, or a version override in `build.rs`. The generator
    then checks the captured version against the placeholder. Effort: Medium.
- **Left out:**
  - Normalizing the hashed fields after the build: the generator would
    recompute every document key and deployment ID, which copies the producer,
    and the regeneration contract forbids it.
  - Removing the version from the configuration key: the key must change when
    a new Mokly release can render differently.
  - Skipping the drift check on release pull requests: the fixtures on `main`
    would then go stale, and the next pull request would fail.
- **Wider fix:** C. It removes the cause for every later release.
- **Previous examples:** The release commits of 0.23.0 (`fe43e4a04`, #601) and
  0.24.0 (`66b35ddd8`, #619) each hold the same ten fixture changes, from a
  regeneration commit on the release branch.
- **Related:**
  - `plans/follow-ups/release-please-shared-token-rate-limit.md`: its options
    change or remove `RELEASE_PLEASE_TOKEN`, which option B needs to start CI.
    The options conflict.
  - `plans/follow-ups/tar-audit-exceptions-end.md`: it changes the fixture
    packer, and its drift check uses the same generator and archives.
- **Recommendation:** C. It meets the requirement in force and removes the
  manual step from every later release.
- **Action:** ask the user, because no option is clearly best until a check
  shows that the shim, the sidecar handshake, and the fixture consumers accept
  a binary built with the placeholder version.
