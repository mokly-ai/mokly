# Shared target folders keep another checkout's paths

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 of `plans/storybook-support.md`: the repository suite failed
  twice while the working agent checked fix round 1 of its review. Corrected
  on 2026-12-01 by Milestone 38 review round 2 of the same plan: finding 555,
  whose option E corrected option C here and added option D, with the two
  corrections of its check.
- **Location:** `crates/mokly-cli/build.rs:40`,
  `crates/mokly-cli/build.rs:67`,
  `crates/mokly-test-support/src/durable_fixture.rs:61`,
  `crates/mokly-sidecar/tests/diagnostic_drain_tests.rs:93`,
  `xtask/src/artifacts.rs:154` and `:166`, the `target/native` folder of the
  native build, `xtask/src/cli.rs:254`, where `workspace_root` reads the root
  of the checkout, and `.cargo/config.toml:2`, the `xtask` alias with the
  `target/xtask` folder.
- **Reason:** The build script, the tests, and `xtask` came to `main` before
  this branch, and the choice between C and D trades the dependency builds
  that checkouts share against the safety of raw Cargo commands, which the
  user decides.

- **Source:** Implementation.
- **Category:** Process.
- **Terms:**
  - **Build script:** the `build.rs` program that Cargo compiles and runs
    before it compiles a crate. The script of `mokly-cli` embeds the npm
    package version into the native binary as `MOKLY_VERSION`.
  - **Target folder:** the folder where Cargo keeps its build output. Two
    checkouts of the repository can share one, through `--target-dir`,
    `CARGO_TARGET_DIR`, or a `target` link.
  - **Build folder:** the folder where Cargo keeps the intermediate output of
    each unit. The `build.build-dir` setting moves it out of the target
    folder. Its `{workspace-path-hash}` template gives a hash of the path of
    the workspace manifest.
  - **`xtask`:** the Rust verification and build command of the repository.
    `cargo xtask` builds it in `target/xtask` and runs it.
- **Background:**
  - `env!("CARGO_MANIFEST_DIR")` puts the folder of the crate into the
    compiled code. The repository uses it at 95 places in 74 Rust files: 91
    in `crates/`, 2 in `xtask/`, and 2 in `tests/rust/`. Most are in tests.
    In product code, `crates/mokly-cli/build.rs:40` reads
    `packages/mokly/package.json` from it, and line 67 builds the
    `cargo:rerun-if-changed` paths from it.
    `crates/mokly-test-support/src/durable_fixture.rs:61` builds the folder
    of the durable capture fixtures from it.
  - Cargo gives each unit of a workspace member the same hash in every
    checkout, for example `mokly-cli-e82a0cdfdbc8d259` for the build script.
    So a shared target folder can reuse the units that another checkout
    compiled. The reused code keeps the folder of the checkout that compiled
    it.
  - By default, Cargo 1.98.1 decides that a unit is fresh by the
    modification times of its sources. So it reuses the unit of another
    checkout when the files of this checkout are not newer than that build,
    also when their content differs.
  - Cargo also sets `CARGO_MANIFEST_DIR` in the environment of each run of a
    build script, and of each program that `cargo run` starts, with the
    folder of the checkout that builds.
  - `xtask` takes the root of the checkout from `env!("CARGO_MANIFEST_DIR")`,
    at `xtask/src/cli.rs:254`. The comment at `xtask/src/cli.rs:150` says
    that the binary keeps its build-time root. The gate and the native build
    run in that root, at `xtask/src/check/runner.rs:125` and
    `xtask/src/artifacts.rs:154`.
  - The alias at `.cargo/config.toml:2` builds or reuses `xtask` in
    `target/xtask` before any code of `xtask` runs. So a reused `xtask`
    checks and builds the other checkout, with no error while that checkout
    exists.
  - The documented `cargo nextest run -p {crate}` and `cargo test -p {crate}`
    commands of `docs/protocol/developer-test-commands.md:12-16` run Cargo
    directly, without `xtask`.
  - No doc says that checkouts may share a target folder.
    `crates/mokly-test-support/README.md:129-131` says that the folder of the
    durable fixtures is in the `target` folder of the checkout, also when
    `CARGO_TARGET_DIR` names another folder. A `mokly-test-support` library
    that another checkout compiled breaks that rule, because it keeps the
    folder of that checkout.
  - Cargo 1.98.1 has the `build.build-dir` setting and its templates
    `{workspace-root}`, `{cargo-cache-home}`, and `{workspace-path-hash}` in
    its stable release.
- **Problem:**
  - On 2026-12-01 a repository check ran in a temporary copy of the
    repository and used the target folders `target/debug`, `target/native`,
    and `target/xtask` of the main checkout. After the copy was deleted,
    `cargo xtask build-native` in the main checkout failed:

    ```text
    error: failed to run custom build command for `mokly-cli v0.14.0 (/home/user/code/mokly/crates/mokly-cli)`
      --- stderr
      Error: Read { source: Os { code: 2, kind: NotFound, message: "No such file or directory" } }
    ```

  - After the two `build/mokly-cli-*` folders of that build script, its
    compiled program and its output, were deleted, the Rust tests
    failed in `real_child_flushes_exact_stderr_pieces_before_signalling_drained`,
    at `crates/mokly-sidecar/tests/diagnostic_drain_tests.rs:96`, with
    `Os { code: 2, kind: NotFound }`. 112 files in the three target folders
    held the folder of the deleted copy, among them seven test binaries and
    the library of `mokly-test-support`. Deleting those files fixed the
    suite.
  - While the other checkout still exists, the reused code reads its files
    with no error. The native binary then gets the version of the other
    checkout, and a test reads the other checkout's fixtures.
  - A probe of 2026-12-01 with Cargo 1.98.1 used two copies of a one-file
    crate whose `main` prints its `env!("CARGO_MANIFEST_DIR")` and its own
    text. The second copy had other text and older modification times. With
    one shared target folder, or with a `target` link to one folder,
    `cargo run` in the second copy printed the folder and the text of the
    first copy.
- **Impact if no action:** A developer or an agent that shares a target
  folder between checkouts gets build and test failures with no path in
  them, or a binary and tests that read another checkout's files or run its
  code.
- **Root question:** How does every Cargo run of a checkout, raw Cargo
  commands and the build of `xtask` included, use only the files and the
  units of that checkout, also after another checkout used its target
  folder?
- **Options:**
  - **A.** In `crates/mokly-cli/build.rs`, read `CARGO_MANIFEST_DIR` at run
    time with `env::var_os("CARGO_MANIFEST_DIR")` in `main`, and pass the
    folder to `emit`. Test `emit` with a temporary manifest folder. This
    fixes the version of the native binary only. The tests keep the risk.
    Effort: Small.
  - **B.** Document in the developer guide that two checkouts must not share
    a target folder. The failure stays for each reader who misses the note.
    Effort: Small.
  - **C.** Let `xtask` write the root of the checkout into each target folder
    that it uses, `target/debug`, `target/native`, and `target/xtask`, and
    remove the units of the workspace members when the recorded root
    differs, before it builds:
    - `xtask` reads the root at run time from the `CARGO_MANIFEST_DIR` that
      `cargo run` sets, not from the `env!` value at `xtask/src/cli.rs:254`.
      A reused `xtask` would otherwise compare the other root with itself
      and remove nothing.
    - After it removes stale units, `xtask` starts itself again, so that an
      `xtask` built from this checkout does the work.
    - Raw Cargo commands, such as `cargo nextest run -p {crate}` and
      `cargo test -p {crate}`, stay outside C. The note of B is their answer.
    - Limits: a raw Cargo command can still reuse a unit of another checkout,
      with its paths or its changed sources. A new
      `env!("CARGO_MANIFEST_DIR")` in the code of `xtask` that runs before
      the check brings the risk back, unless a guard stops it, and a guard is
      a new lint that needs the user's approval.
    - Cost: one rebuild of the workspace members after each switch of
      checkout. The dependency builds stay shared.
    - Effort: Medium.
  - **D.** Give each checkout its own build folder: `.cargo/config.toml` sets
    `build.build-dir` with the `{workspace-path-hash}` template, for example
    `{workspace-root}/target/build/{workspace-path-hash}`:
    - Raw Cargo commands, `npm run build`, and the `xtask` launcher then
      compile their own units, also when `target` is shared, redirected, or
      a link. The probe of 2026-12-01 confirmed this with Cargo 1.98.1: with
      this setting, each copy printed its own folder and its own text.
    - Each procedure that isolates a build with `--target-dir` or
      `CARGO_TARGET_DIR` must also isolate the build folder, such as the
      compile measurement at `scripts/verification/rust-test-weights.mjs:113-118`
      and the reproduction steps at
      `plans/follow-ups/native-html-head-usage-overhead.md:145`.
    - The CI cache, `Swatinem/rust-cache` in `.github/workflows/ci.yml`, must
      still find the build folder.
    - Cost: checkouts stop sharing their dependency builds, so each extra
      checkout costs one full build and its disk space.
    - Effort: Medium.
- **Left out:**
  - Replace each `env!("CARGO_MANIFEST_DIR")` with a run-time lookup: 95
    places change, a new place brings the risk back, and the reuse of
    changed sources stays.
  - A check that rejects the macro: a new check needs the user's approval,
    and C and D remove the cause without one.
  - A target folder for each checkout in `.cargo/config.toml`: `--target-dir`
    and `CARGO_TARGET_DIR` override it, and a `target` link stays shared. D
    is better on every point.
  - A compiler wrapper through `build.rustc-workspace-wrapper`: Cargo starts
    no compiler for a unit that it reuses.
  - Cargo's freshness check by checksum: it is unstable, so the pinned
    stable toolchain 1.98.1 cannot use it.
- **Wider fix:** D. It gives every Cargo run of a checkout its own units
  before any code of the workspace runs, whatever reads the macro. C covers
  only the runs that `xtask` starts.
- **Previous examples:** None found.
- **Related:**
  - [native-html-head-usage-overhead.md](./native-html-head-usage-overhead.md):
    work that D changes. Its reproduction steps, at line 145, isolate each
    build with `CARGO_TARGET_DIR`, so under D they must also isolate the
    build folder.
  - [ancestor-churn-disables-durable-capture.md](./ancestor-churn-disables-durable-capture.md):
    the same rule. Its lines 148-158 state that the durable fixtures of
    `durable_fixture.rs` stay in the `target` folder of the checkout, which a
    reused library of another checkout breaks.
  - [testbox-trusted-rust-cache.md](./testbox-trusted-rust-cache.md): a weak
    link. D moves build output that the Rust build cache saves.
  - [scratch-directory-parent-lint.md](./scratch-directory-parent-lint.md): a
    weak link. D changes the `measureCompile` function of
    `scripts/verification/rust-test-weights.mjs`, which that item names.
  - [image-builds-miss-the-cargo-setting.md](./image-builds-miss-the-cargo-setting.md): a weak link, the same file, `.cargo/config.toml`. Under its option A the image builds read that file, so the `build.build-dir` setting of D here reaches them too, and their final binaries stay under `target/release`. Neither item waits for the other.
- **Recommendation:** D. One setting covers raw Cargo commands,
  `npm run build`, and `xtask` itself, and the probe confirmed it. C keeps
  the dependency builds that checkouts share, but raw Cargo commands stay
  unprotected.
- **Action:** ask the user, because C and D have real trade-offs: D costs a
  full build and its disk space for each extra checkout, and C leaves the
  documented raw Cargo commands unprotected.
