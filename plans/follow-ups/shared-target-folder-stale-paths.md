# Shared target folders keep another checkout's paths

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`,
  Milestone 38 of `plans/storybook-support.md`: the repository suite failed
  twice while the working agent checked fix round 1 of its review.
- **Location:** `crates/mokly-cli/build.rs:40`,
  `crates/mokly-cli/build.rs:67`,
  `crates/mokly-test-support/src/durable_fixture.rs:61`,
  `crates/mokly-sidecar/tests/diagnostic_drain_tests.rs:93`, and
  `xtask/src/artifacts.rs:166`.
- **Reason:** The build script and the tests came to `main` before this
  branch, and the branch does not change them.

- **Source:** Implementation.
- **Category:** Process.
- **Terms:**
  - **Build script:** the `build.rs` program that Cargo compiles and runs
    before it compiles a crate. The script of `mokly-cli` embeds the npm
    package version into the native binary as `MOKLY_VERSION`.
  - **Target folder:** the folder where Cargo keeps its build output. Two
    checkouts of the repository can share one, through `--target-dir` or
    `CARGO_TARGET_DIR`.
- **Background:**
  - `env!("CARGO_MANIFEST_DIR")` puts the folder of the crate into the
    compiled code. The repository uses it at 93 places in 72 files, mostly in
    tests. In product code, `crates/mokly-cli/build.rs:40` reads
    `packages/mokly/package.json` from it, and line 67 builds the
    `cargo:rerun-if-changed` paths from it.
    `crates/mokly-test-support/src/durable_fixture.rs:61` builds the folder
    of the durable capture fixtures from it.
  - Cargo gives each unit of a workspace member the same hash in every
    checkout, for example `mokly-cli-e82a0cdfdbc8d259` for the build script.
    So a shared target folder reuses the units that another checkout
    compiled, while their sources do not change. The reused code keeps the
    folder of the checkout that compiled it.
  - Cargo also sets `CARGO_MANIFEST_DIR` in the environment of each run of a
    build script, with the folder of the checkout that builds.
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

  - After the two folders of that build script were deleted, the Rust tests
    failed in `real_child_flushes_exact_stderr_pieces_before_signalling_drained`,
    at `crates/mokly-sidecar/tests/diagnostic_drain_tests.rs:96`, with
    `Os { code: 2, kind: NotFound }`. 112 files in the three target folders
    held the folder of the deleted copy, among them seven test binaries and
    the library of `mokly-test-support`. Deleting those files fixed the
    suite.
  - While the other checkout still exists, the reused code reads its files
    with no error. The native binary then gets the version of the other
    checkout, and a test reads the other checkout's fixtures.
- **Impact if no action:** A developer or an agent that shares a target
  folder between checkouts gets build and test failures with no path in
  them, or a binary and tests that read another checkout's files.
- **Root question:** How does each build of a checkout use only the files of
  that checkout, also when its target folder held the build of another
  checkout?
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
    that it uses, and remove the units of the workspace members when the
    recorded root differs, before it builds. This covers the build script,
    the tests, and the test-support library, and it costs one rebuild after
    each switch of checkout. Effort: Medium.
- **Left out:** Replace each `env!("CARGO_MANIFEST_DIR")` in the tests with a
  run-time lookup: 93 places change, and a new place brings the risk back. A
  check that rejects the macro: a new check needs the user's approval, and C
  removes the cause without one.
- **Wider fix:** C. It keeps every compiled unit with the checkout that
  compiled it, whatever code reads the macro.
- **Previous examples:** None found.
- **Recommendation:** C. One record in each target folder fixes the build
  script, the tests, and the test-support library together.
- **Action:** fix after merge, apply C, because the build script and the
  tests are on `origin/main` and outside the scope of this branch's review.
