# Each release changes the contract fixture bytes

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from the 0.25.0 release pull request #653, found by
  the workspace branch `calummoore/mokly-npm-release-f3p9`.
- **Location:** `xtask/scripts/mokly-fixtures.mjs:164-169` (the version check)
  and `:204-208` (the drift message), `xtask/scripts/mokly-fixture-normalize.mjs:5`
  and `:11-72`, `crates/mokly-cli/build.rs:40-60`,
  `crates/mokly-graph/src/config_key.rs:10-53`,
  `docs/protocol/ci-verification.md:131-133`, and
  `docs/protocol/cloud/mokly-fixture-regeneration.md:100-103`, `:115-116`, and
  `:143-144`.
- **Reason:** The drift fails only release pull requests, and a manual
  regeneration commit passes it, so the fix costs the same after a later
  merge as now.

- **Source:** Implementation.
- **Category:** Process.
- **Terms:**
  - **Contract fixtures:** the golden archives and JSON files under
    `crates/mkc-mokly-contract/fixtures`. `cargo xtask mokly-fixtures` builds
    them from the workspace Mokly CLI build and the frozen viewer client, and
    the cloud contract tests read them.
  - **Frozen viewer client:** a copy of the browser build of `@mokly/viewer`
    in `crates/mkc-mokly-contract/fixtures/viewer-client.tar.gz`. The export
    captures use it in place of the workspace viewer build.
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
    exact version, at `crates/mokly-sidecar/src/client.rs:94`.
  - The build graph hashes that version into its configuration key in
    `crates/mokly-graph/src/config_key.rs`. Every document key, deployment ID,
    inventory, and archive checksum of a build depends on that key.
  - The fixture generator replaces `moklyVersion` in the upload envelope with
    the placeholder `0.0.0`, fixes `exportedAt`, and writes the new digest and
    size of the envelope into the export marker. It changes no other producer
    byte.
  - The 0.25.0 release changed ten fixture files: `checksums.json`,
    `dogfood.tar.gz`, `index-v10.json`, `inventory.json`,
    `moves-checksums.json`, `moves-export.tar.gz`, `moves-index-v10.json`,
    `moves-inventory.json`, `moves-plan.tar.gz`, and `plan.tar.gz`. Index 11
    keeps the same roles in `index.json` and `moves-index.json`. The current
    files use versionless names.
  - `docs/protocol/ci-verification.md` says: "Fixed placeholder versions keep
    release numbers out of fixture drift."
    `docs/protocol/cloud/mokly-fixture-regeneration.md` says: "A release alone
    changes no fixture." It also forbids normalizing content "beyond the
    client time and release attribution".
- **Problem:** The requirement says that a release number does not change the
  fixtures, but each release changes ten fixture files. On the 0.25.0
  release pull request the drift check reported "Mokly fixture drift:
  checksums.json, dogfood.tar.gz, index-v10.json, [...]. Run cargo xtask
  mokly-fixtures and review the changes." `Required CI` stays red until someone adds a regeneration commit.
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
  - **B.** Add Release workflow jobs that regenerate the fixtures on the
    release branch after each Release Please update. The `release-please` job
    at `.github/workflows/release.yml:24-45` passes on only release outputs, so
    it must also pass on the `prs_created` or `pr` output of the action. A build
    job without secrets runs the full workspace build and the generator and
    passes the fixtures on as an artifact. A separate push job runs no build
    code and commits them with a credential whose push starts CI: the token in
    `RELEASE_PLEASE_TOKEN`, today a personal token, or a GitHub App
    installation token that the job creates. A push with the fallback
    `github.token` does not start the checks by itself. Run 29927733915 of
    2026-07-22, a `pull_request` run that such a push made, waited with the
    result `action_required` until a maintainer started it.
    `docs/protocol/dependency-audit-update-pr.md:184-185` says instead that
    such a push triggers no CI, so the option must also correct that page.
    Effort: Medium.
  - **C.** Make the generator build its own fixture binary and sidecar with the
    placeholder version `0.0.0`, so that no release number reaches a fixture
    byte. The export captures run the native binary directly with the frozen
    viewer client, set at `xtask/scripts/mokly-fixture-runtime.mjs:105-110`.
    For them, two places must agree on `0.0.0`: the version that
    `crates/mokly-cli/build.rs` embeds, and the `package.json` that the
    sidecar reads under `MOKLY_PACKAGE_ROOT`
    (`packages/mokly/src/sidecar.ts:20`). The shim, set at `:100`, runs only
    the version check and the CLI failure probes. It also requires the native
    package version (`assertNativeVersion` at
    `packages/mokly/src/shim.mjs:21`), but the probes record the generator's
    placeholder, not a captured version. Today the generator runs the
    `npm run build` output, so C adds a second native and sidecar build to
    each fixture run, or a version override in `build.rs`. The generator then
    checks the captured version against the placeholder. Effort: Medium.
- **Left out:**
  - Normalizing the hashed fields after the build: the generator would
    recompute every document key and deployment ID, which copies the producer,
    and the regeneration contract forbids it.
  - Removing the version from the configuration key: the key must change when
    a new Mokly release can render differently.
  - Skipping the drift check on release pull requests: the fixtures on `main`
    would then go stale, and the next pull request would fail.
- **Wider fix:** C. It removes the cause for every later release.
- **Previous examples:** The release commits of 0.20.0 (`78b08fdf8`, #292),
  0.21.0 (`586e74a3c`, #418), 0.22.0 (`a03541019`, #445), 0.23.0
  (`fe43e4a04`, #601), and 0.24.0 (`66b35ddd8`, #619) each hold the fixture
  changes of a regeneration commit on the release branch.
- **Related:**
  - `plans/follow-ups/empty-generation-publish-unchecked.md`: the same
    fixture files. Its options C and E add a golden plan, and E a golden
    export, of a `mokly publish --base HEAD` build, so each release changes
    them too. Neither item waits for the other.
  - `plans/follow-ups/fixture-doc-json-copies-claim.md`: the same envelope rule
    in `docs/protocol/cloud/mokly-fixture-regeneration.md`. Its option A
    narrows two sentences to the exception of that rule. Option C here drops
    the version replacement from the rule, so that exception would shrink to
    the client time.
  - `plans/follow-ups/release-please-shared-token-rate-limit.md`: it changes
    the credential of Release Please. Its options A and C keep a token in
    `RELEASE_PLEASE_TOKEN` that the push job of option B here can use. Its
    option B means that the push job creates its own app installation token.
    Its option D removes that token, so the push job must then create its own
    app token, or the checks of the fixture commit wait for approval.
  - `plans/follow-ups/pr-39-doc-fixes-still-apply.md`: its fix of
    `docs/protocol/cloud/mokly-fixture-regeneration.md:145-148` is in the
    paragraph whose rule option A here changes.
  - `plans/follow-ups/xtask-fixture-runtime-host-cache.md`: option C here
    changes the same fixture runtime file.
  - `plans/follow-ups/tar-audit-exceptions-end.md`: it changes the fixture
    packer, and its drift check uses the same generator and archives.
  - `plans/follow-ups/site-changelog-test-reads-release-content.md`: the same
    symptom. A check of the release pull request fails `Required CI` until
    someone adds a commit, and Release Please drops that commit on the next
    push to `main`.
  - `plans/follow-ups/index-corpus-copies-example-index.md`: the same paragraph. Its
    options C and D rewrite the lines 132-148 of
    `docs/protocol/cloud/mokly-fixture-regeneration.md`, which hold the
    sentence "A release alone changes no fixture." that option A here
    changes. The change that lands second keeps the words of the first.
    Neither item waits for the other.
  - `plans/follow-ups/fixture-inputs-change-during-regeneration.md`: the same
    version check, at `xtask/scripts/mokly-fixtures.mjs:164-169`. Option C
    here makes the generator build its own fixture binary and sidecar. Option
    E there does not compare the CLI build that a run uses, so a branch that
    does both decides whether E compares that build too. Neither item waits
    for the other.
  - `plans/follow-ups/follow-up-text-errors-2026-12-08.md`: it records text
    problems of this item that a later branch fixes. Neither item waits for
    the other.
- **Recommendation:** C. It meets the requirement in force and removes the
  manual step from every later release.
- **Action:** decide after merge, because no option is clearly best until a check
  shows that the shim, the sidecar handshake, and the fixture consumers accept
  a binary built with the placeholder version.
