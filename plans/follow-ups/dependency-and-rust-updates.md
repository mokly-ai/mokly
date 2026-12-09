# Redo dependency updates and the Rust toolchain move

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Post-merge task.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan:
  user decision 65 A of 2026-10-21.
- **Location:** `rust-toolchain.toml:2`, `Cargo.toml:10`, `Cargo.lock`,
  `package-lock.json`, the `libgit2-sys` and `libz-sys` requirements at
  `crates/mokly-cli/Cargo.toml:81-82`, and the Rust version text in
  `docs/development/README.md:7`, `docs/protocol/npm-release.md:100-101`,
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
  7. Run the complete gate, `cargo xtask check`, from a clean `npm ci`.
- **Impact if no action:** The dependencies and the toolchain fall further
  behind, and a later update has a larger diff and more risk.
- **Needs:** Nothing beyond normal repository access.
- **Done when:** A merged pull request holds the in-range npm and Cargo
  updates and Rust 1.99.0, with the docs updated and the complete gate
  passing.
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
  - `plans/follow-ups/release-allows-any-shared-library.md`: an update can
    add a crate that links a library of the build host. Under option C of
    that item, the release then fails until a reviewer adds the library to
    its list or removes the link.
  - `plans/follow-ups/items-quote-moved-crate-versions.md`: a weak link, the
    same file, `Cargo.lock`. The updates of this task move locked releases
    that items name. Under option C of that item, those sentences stay true.
  - `plans/follow-ups/workspace-lock-holds-yanked-pin-project-lite.md`: a shared fix. The `cargo update` of step 3 moves the yanked `pin-project-lite` 0.2.17 to 0.2.19, which closes that item.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5445).
