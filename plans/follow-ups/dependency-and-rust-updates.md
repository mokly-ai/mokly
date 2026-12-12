# Redo dependency updates and the Rust toolchain move

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan:
  user decision 65 A of 2026-10-21.
- **Location:** `rust-toolchain.toml:2`, `Cargo.toml:10`, `Cargo.lock`,
  `package-lock.json`, the `libgit2-sys` and `libz-sys` requirements at
  `crates/mokly-cli/Cargo.toml:81-82`, and the Rust version text in
  `docs/development/README.md:7`, `docs/protocol/npm-release.md:120-121`,
  `docs/protocol/ci-workflow.md:102-105`, and
  `docs/protocol/remote-verification-testbox.md:35-37`.
- **Reason:** On 2026-10-21 the user chose to close pull request #197 and
  redo its updates after the Rust rebuild merged.

- **Terms:**
  - **In-range update:** a dependency update that stays inside the version
    range that `package.json` or `Cargo.toml` already declares, so only the
    lock file changes.
- **Background:**
  - Pull request #197 was a housekeeping change against the old TypeScript
    backend. It held in-range dependency updates and a move from Rust 1.95.0
    to Rust 1.99.0.
  - On 2026-10-21 the user had three choices. The first closed #197 and
    redid the work after the merge. The second redid it on the rebuild
    branch first. The third merged #197 at once. The user chose the first,
    and #197 was closed unmerged that day.
  - The plan does not list the packages that #197 updated.
  - The Rust rebuild merged as PR #199 on 2026-10-25. Rust is still pinned
    at 1.95.0 in `rust-toolchain.toml:2` and `rust-version = "1.95"` in
    `Cargo.toml:10`.
  - Later pull requests updated single packages only, for example #200 for
    audit findings and #230 for `pulldown-cmark`.
  - The update policy of `docs/protocol/dependency-security.md` and the
    holds in `docs/protocol/dependency-maintenance-choices.md` bind every
    update.
  - Since 2026-12-07, `crates/mokly-cli/Cargo.toml` declares `libgit2-sys`
    0.18.8 with its `vendored` feature, and `libz-sys` 1.1.33 with
    `default-features = false` and its `static` feature, as Unix
    dependencies. So each build compiles the bundled libgit2 and zlib, which
    the `mokly` binary holds through `git2` of agent-runner.
  - Both crates declare a `links` key, so a graph holds one version of each.
    An update that moves `git2` to another minor version of `libgit2-sys`, or
    to another `libz-sys`, must move these two requirements in the same
    change. The tests in
    `crates/mokly-cli/tests/connect/native_dependency_tests.rs` check that
    the test build still bundles both libraries.
- **Task:**
  1. Run `npm ci` with the npm version that `packageManager` pins.
  2. Run `npm update` for the in-range updates. Keep every hold in
     `docs/protocol/dependency-maintenance-choices.md`, such as the exact
     `@playwright/test`, `wrangler`, and `release-please` pins.
  3. Run `cargo update` for the in-range Rust updates. When `libgit2-sys` or
     `libz-sys` moves, move its requirement in `crates/mokly-cli/Cargo.toml`
     too, and keep its feature.
  4. Move Rust to 1.99.0 in `rust-toolchain.toml` and `Cargo.toml`. Fix each
     new Clippy or compiler warning. A release newer than 1.99.0 needs the
     user's agreement, because the decision names 1.99.0.
  5. Update the Rust version text in the four docs that the Location names.
  6. Review the lock file diffs for removals, engines, and native optional
     packages, as the update policy requires.
  7. When an update adds a crate with native code or a `-sys` crate, check
     its shared-library list, and record the call in the change. The list
     comes from a run of "Release checks"
     (`.github/workflows/release-check.yml`), which you start by hand on the
     branch of the change: the shared-library warnings of native inspection
     in its log, and the `tls-dependencies.txt` of each target in its
     artifacts.
  8. Run the complete gate, `cargo xtask check`, from a clean `npm ci`.
- **Impact if no action:** The dependencies and the toolchain fall further
  behind, and a later update has a larger diff and more risk.
- **Needs:** Nothing beyond normal repository access.
- **Done when:** A merged pull request holds the in-range npm and Cargo
  updates and Rust 1.99.0, with the docs updated and the complete gate
  passing. When an update adds a crate with native code or a `-sys` crate,
  the change records the shared-library call of step 7.
- **Related:**
  - `plans/follow-ups/compatible-fixes-need-a-manual-search.md`: its option A
    automates part of the in-range npm updates of this task.
  - `plans/follow-ups/tar-audit-exceptions-end.md`: the `npm update` step of
    this task must keep the exact `tar` pin.
  - `plans/follow-ups/upgrade-expo-sdk-58.md`: the same lockfile and update
    policy.
  - `plans/follow-ups/code-suggester-override-breaks-shared-glob.md`: its
    option D moves the exact `release-please` pin that this task keeps.
  - `plans/follow-ups/native-binary-notices-hand-kept.md`: the same file,
    `Cargo.lock`, because an update here can change the crates whose license
    notices the native packages must carry.
  - Cal's answer of 2026-12-08 to the deleted item
    `release-allows-any-shared-library.md`: no hard rule. Native inspection
    warns about each shared library outside the platform set of the section
    "Native Runtime Floors" of `docs/protocol/npm-release.md`, and the agent
    checks the list of a change that adds native code or a `-sys` crate, or
    changes a build host. An update can add a crate that links a library of
    the build host. The release then passes with a warning. So when an
    update of this task adds a crate with native code or a `-sys` crate, the
    agent checks the shared-library list of a release check of that change
    and records the call in the change.
  - `plans/follow-ups/items-quote-moved-crate-versions.md`: a weak link, the
    same file, `Cargo.lock`. The updates of this task move locked releases
    that items name. Under option C of that item, those sentences stay true.
  - Cal's answer of 2026-12-09 to the deleted item
    `dependency-record-counts-miss-crate-growth.md`: he fixed the shared
    `dependencies` skill in skills commit `47be22c`, which measures the build
    growth of each crate with its script `scripts/crate-growth.sh`. A weak
    link: when an update of this task adds a crate, its record gives the
    packages that each crate gains, as that script prints them.
  - `plans/follow-ups/dependency-record-has-no-declaration-diff.md`: the same script. Its option B makes `crate-growth.sh` print the changed direct declarations that an update record needs. Neither answer depends on the other.
  - `plans/follow-ups/workspace-lock-holds-yanked-pin-project-lite.md`: a shared fix. The `cargo update` of step 3 moves the yanked `pin-project-lite` 0.2.17 to 0.2.19, which closes that item.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5445).
