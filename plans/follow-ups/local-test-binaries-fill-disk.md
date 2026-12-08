# Local Rust test builds can fill the disk

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from round 1 of the review of the branch `calummoore/mokly-config-parts-jx9q`, an entry of its outside-the-scope list.
- **Location:** `Cargo.toml`, which has no `[profile.dev]` or `[profile.test]` table, so local debug and test builds use the default full debug info. `.github/workflows/ci.yml:20-22`, where CI sets `CARGO_INCREMENTAL: 0`, `CARGO_PROFILE_DEV_DEBUG: 0`, and `CARGO_PROFILE_TEST_DEBUG: 0`. `crates/mokly-graph/tests/`, whose 28 top-level `.rs` files each build their own test binary. `crates/mokly-render/tests/integration_tests.rs`, which builds the integration tests of `mokly-render` as one binary.
- **Reason:** The problem is in the local build setup of the workspace, not in the configuration parts change that found it.

- **Source:** Review.
- **Category:** Process.
- **Terms:**
  - **Debug info:** the data that the compiler writes into a binary so that a debugger can map machine code to source lines and variables. Cargo writes full debug info for the `dev` and `test` profiles by default.
  - **Test binary:** the executable that Cargo links for one test target. Each top-level `.rs` file under `tests/` is its own target and its own binary, with its own copy of every dependency it links.
- **Background:**
  - CI turns debug info off for every Rust build with the environment variables in **Location**. A local `cargo nextest run`, `cargo test`, or `cargo xtask check` sets none of them, so it builds with full debug info.
  - `mokly-graph` has 28 integration test files, so a full test build of the crate links 28 integration binaries and its unit test binary.
  - `mokly-render` already builds its integration tests as one binary, `integration_tests`, from modules under `crates/mokly-render/tests/integration/`. `.config/nextest.toml` names that binary in a test-group filter.
  - During the review on 2026-12-08, the test binaries of `mokly-graph` reached about 320 MB each, and one full test build filled the volume that holds `target/`. The review did not measure the size again after it freed space.
- **Problem:** With full debug info, each test binary of a crate with many test targets holds hundreds of megabytes, and one full local test build can use the free space of a developer machine or an agent sandbox.
- **Impact if no action:** Local and agent test runs fail with "no space left on device" in the middle of a build, and other work on the same volume fails too.
- **Root question:** How do local Rust test builds stay small enough for a normal developer disk?
- **Options:**
  - **A.** Set `debug = "line-tables-only"` in a `[profile.dev]` table of the workspace `Cargo.toml`; the `test` profile inherits it. Panics and backtraces keep file and line, and binaries shrink. Cost: a debugger shows no local variables, and a developer who needs them sets `CARGO_PROFILE_DEV_DEBUG=2` for one build. Effort: Small.
  - **B.** Build the integration tests of `mokly-graph`, and of other crates with many test files, as one binary each, as `mokly-render` does. Cost: the test files move under one module tree, the binary names in test filters change, and each crate is its own change. It also cuts link time. Effort: Medium.
  - **C.** Make `cargo xtask check` set the CI environment variables for its local runs. Cost: it helps only gate runs; a direct `cargo nextest run` keeps full debug info. Effort: Small.
- **Left out:** `split-debuginfo = "unpacked"`. It moves the debug info into separate files beside the binaries, so the disk use stays.
- **Wider fix:** A. It shrinks every local build of every crate, whatever the number of test targets.
- **Previous examples:** `crates/mokly-render/tests/integration_tests.rs`, which already merges the integration tests of `mokly-render` into one binary.
- **Recommendation:** A. One profile line shrinks every local build and keeps the file and line of each panic.
- **Action:** fix after merge, apply A, because it changes only the local build profile and the configuration parts change does not need it.
