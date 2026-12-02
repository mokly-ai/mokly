# Included source files run their unit tests twice

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the round 1 check of finding 5 in the review of
  the branch `calummoore/conductive-captures-at-full-cpu-75ve`.
- **Location:** `crates/mokly-cli/tests/changes_names_tests.rs:25-66` and
  `crates/mokly-cli/tests/design_attribution_tests.rs:9-54`.
- **Reason:** The branch does not change how test crates include source files.

- **Terms:**
  - **Path include:** a `#[path = "../src/..."]` module line that compiles a
    source file of the `mokly` binary into a test crate, so that the test can
    call private composition code of the binary.
- **Background:**
  - `crates/mokly-cli/tests/changes_names_tests.rs` includes 16 source files
    of the `mokly` binary by path. Eight of them declare `#[cfg(test)]` unit
    test modules: `base_dependencies.rs`, `bundle_runtime.rs`,
    `changes_base.rs`, `changes_base_sources.rs`, `changes_runtime.rs`,
    `changes_static.rs`, `render_runtime.rs`, and `terminal.rs`.
  - Cargo compiles an integration test crate with `cfg(test)`. So those unit
    test modules compile and run in that crate too, after they ran in the
    unit tests of the binary.
  - `crates/mokly-cli/tests/design_attribution_tests.rs` includes source files
    in the same way, behind the `design-matrix` feature.
  - A test crate that includes a file but calls only part of it needs a
    `dead_code` expectation for the rest. The branch above added two, for
    `CommandProfile::Serve`.
- **Problem:** The same unit tests compile and run twice in one test run.
- **Impact if no action:** Each run of the `mokly-cli` tests spends extra
  compile and run time. A failing unit test reports twice, under two names.
- **Root question:** How can a test reach the composition code of the `mokly`
  binary without running the unit tests of that code again?
- **Options:**
  - **A.** Leave out the unit test modules of the included files from the two
    test binaries with a Nextest filter in `.config/nextest.toml`. The tests
    still compile twice, and a filter by module name can also hide a test of
    the test crate itself. Effort: Small.
  - **B.** Move the code that both test crates include into the `mokly_cli`
    library, and let the test crates import it. No test crate then includes a
    source file, so each unit test compiles and runs once, and no test crate
    needs a `dead_code` expectation for code that it does not call.
    Effort: Large.
- **Left out:** Deleting the unit tests of the included files, because the
  unit test run of the binary needs them.
- **Wider fix:** B, because it removes the path includes, which cause the
  class.
- **Previous examples:** None found.
- **Recommendation:** B. It removes the duplicate runs and the `dead_code`
  expectations together.
- **Action:** fix after merge, apply B, because the problem is outside the
  scope of the branch.
