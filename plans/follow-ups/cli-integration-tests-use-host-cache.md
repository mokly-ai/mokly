# CLI integration tests write the host's Mokly cache

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from the branch `calummoore/remote-cache-feature-jkjb`,
  the test audit of review fix round 1 of the remote render cache. Round 2 of
  the review of that branch, on the same day, added the in-process fixture
  that the check of its finding 152 found.
- **Location:** `crates/mokly-cli/tests/build_tests.rs`,
  `crates/mokly-cli/tests/static_output_tests.rs`,
  `crates/mokly-cli/tests/html_dependencies_tests.rs`,
  `crates/mokly-cli/tests/ignore_warning_tests.rs`,
  `crates/mokly-cli/tests/review_render_tests.rs`, and the other direct
  launchers of the `mokly` binary under `crates/mokly-cli/tests/`. The helpers
  that already isolate the cache: `run_configured` at
  `crates/mokly-cli/tests/changes_support/mod.rs:53`, `Cache` at
  `crates/mokly-cli/tests/process_support/cache.rs:8`, and `Fixture::command`
  at `crates/mokly-cli/tests/diagnostic_support/fixture.rs:22`. The rule for
  the Serve tests: `crates/mokly-cli/tests/README.md:48-53`. The in-process
  fixture: `Fixture::new` in
  `crates/mokly-cli/src/_tests_/build_render_store_tests.rs`, which takes its
  namespace from `SystemLocations.repository`. The runtime that opens the
  store there: `store` in `crates/mokly-cli/src/render_store_runtime.rs`. The
  location boundary: the trait `Locations` in
  `crates/mokly-compare/src/locations.rs`.
- **Reason:** No Rust test depends on the shared cache: the three tests whose
  second command now reads stored documents pass with a render too, and the
  fix changes many test launchers that the branch does not touch.

- **Terms:**
  - **Mokly cache:** the folder under the operating system's cache directory
    that holds the source, dependency, bundle, and render kinds of each
    repository path, in one namespace for each path.
  - **Render store:** the render kind of the Mokly cache. Since stage 1 of
    the remote render cache, `mokly build` and `mokly publish` read and write
    it, as Serve did before.
  - **Store key:** the key of a stored document, which covers its document
    key and the build identity (`docs/protocol/mokly-render-store.md`,
    "Identity").
- **Background:**
  - The Rust integration tests of `crates/mokly-cli/tests/` start the real
    `mokly` binary. Most of their launchers pass the host's environment, so
    the binary uses the host's real Mokly cache.
  - Three helpers already give each command a temporary cache. Each sets
    `XDG_CACHE_HOME`, `HOME`, and `LOCALAPPDATA` on the child. `HOME` is
    needed, because the macOS cache lives under `HOME`.
    - `run_configured` in `changes_support/mod.rs` serves the Changes tests.
      It makes a new `TempDir` for each command and passes it to
      `run_configured_with_cache`, which sets the cache variables and the
      temporary-file variables on the child. A test that checks reuse passes
      one `TempDir` to `run_configured_with_cache` for each of its commands,
      as `repeated_build_with_changes_reuses_both_head_and_base_documents` in
      `changes_build_tests.rs` does since round 2 of the review.
    - `Cache` in `process_support/cache.rs` serves seven Serve and process
      test files: `serve_process_tests.rs`, `serve_terminal_tests.rs`,
      `serve_watch_tests.rs`, `serve_rebuild_tests.rs`,
      `opaque_asset_rebuild_tests.rs`, `serve_git_shutdown_tests.rs`, and
      `serve_js_tests.rs` through `serve_js/support.rs`. `Cache::environment`,
      at line 21, sets the variables on the child only, and the owner lives
      until the child stops.
    - `Fixture::command` in `diagnostic_support/fixture.rs` serves three
      diagnostic test files: `callback_diagnostics_tests.rs`,
      `sidecar_diagnostic_tests.rs`, and `final_render_tests.rs`. It sets the
      variables at lines 30 to 32, to a cache that lives with the fixture.
  - Each test makes its fixture repository in a new temporary folder, so each
    run adds a new namespace to the host's cache. Before stage 1, a fixture
    wrote there when it compiled JavaScript bundles or extracted a base
    commit. An example is `build --base fixture-base` of the helper at
    `html_dependencies_tests.rs:101-113`, whose base extraction writes the
    source kind in `CachedExtraction::acquire`
    (`crates/mokly-compare/src/extraction.rs:80-84`).
  - Since stage 1, every `build` and `publish` also writes render store
    entries there. `store` in `crates/mokly-cli/src/render_store_runtime.rs`
    opens the store for each `build` or `publish` whose repository has a cache
    location.
  - On 2026-12-02, after one day of local gate runs, the cache folder of the
    workspace computer held 1,177 namespaces and 307 MB.
  - After stage 1, the local gate of 2026-12-02 failed five Node tests and the
    cloud mockup determinism test. Two Node tests and the mockup test failed
    because a second build reused stored documents and did not render: the
    sidecar timing test and the opaque PostCSS test. The other three Node
    tests failed because their expected output lacked the new Mokly cache
    line. Commit `22170e45d` of the same day gave each Node test command and
    the mockup guard its own temporary cache (`tests/helpers/mokly_cache.mjs`).
  - The store key does not cover the output mode `MOKLY_OUTPUT` or the option
    `--strict`. A second command with the same sources and configuration then
    reads the stored documents of the first.
  - The audit of the Rust tests found these cases that run two commands in one
    fixture repository with the host's cache:
    - Three tests change only the output mode or `--strict`, so their second
      command now reads the stored documents of the first:
      `plain_and_rich_builds_report_only_the_work_performed`
      (`build_tests.rs:39-59`) changes only `MOKLY_OUTPUT`.
      `warnings_print_once_and_strict_fails_before_any_write`
      (`build_tests.rs:93-153`) and
      `unknown_ignore_attributes_warn_once_and_strict_preserves_output`
      (`ignore_warning_tests.rs:8-54`) add only `--strict`.
    - The three tests still pass. They are unchanged since `main` commit
      `0af02ed9a`, before stage 1, when each second command rendered. The
      final `cargo nextest` run of the code fixes of 2026-12-02, which became
      commit `049aee8d7`, passed all 1,704 tests, these three included.
    - `output_is_config_relative_and_unowned_destination_is_preserved`
      (`static_output_tests.rs:142`) adds a file to the output folder, so its
      second build stops at the output check, before it renders.
    - `config_search_and_explicit_paths_do_not_depend_on_the_package_directory`
      (`build_tests.rs:156`) renames the configuration file. The
      configuration key covers that name
      (`crates/mokly-graph/src/config_key.rs:24`), and every document key
      covers the configuration key (`crates/mokly-graph/src/planning.rs:128`),
      so the second build renders again.
    - The dependency and lockfile edits of `html_dependencies_tests.rs` and
      the link and PostCSS edits of `review_render_tests.rs` change a file
      before the second command. Nobody checked that each edit moves the key
      of every document, so such a command can still read some stored
      documents.
  - The in-process tests of
    `crates/mokly-cli/src/_tests_/build_render_store_tests.rs` run `build` in
    the test process, not through the binary. `Fixture::new` takes the
    namespace of its temporary repository from `SystemLocations.repository`,
    so each build of these tests writes store entries into the host's real
    Mokly cache. The `Drop` of `Fixture` deletes that namespace. A test
    process that stops before `Drop` runs leaves it.
  - The runtime takes the store location from `SystemLocations` in
    `render_store_runtime::store`. So an in-process test can move the cache
    only through the environment of the whole test process. `Locations` is a
    trait with the mock `LocationsMock`, but the runtime takes no `Locations`
    value.
  - Two more calls of each in-process `build` read the host cache through
    `SystemLocations.repository`. `bundle_runtime::store`
    (`crates/mokly-cli/src/bundle_runtime.rs:38`) opens the bundle store.
    `Services::with_profile` calls it at
    `crates/mokly-cli/src/render_runtime.rs:94`, through
    `static_setup::setup` and `one_shot_services`. A build with Changes also
    opens the dependency caches of the base in `NativeDependencies::caches`
    (`crates/mokly-cli/src/base_dependencies.rs:137`).
- **Problem:** The tests write to the developer's real cache, which grows with
  each run. Two commands of one test share their stored documents without the
  test saying so, as in the three tests above. The in-process fixture of
  `build_render_store_tests.rs` also writes there.
- **Impact if no action:** The cache folder of each developer and CI host
  grows with every test run until someone deletes it. A test whose second
  command must render can fail, or can stop testing that render, when the
  store answers, as the Node tests did after stage 1.
- **Root question:** How does each Rust test of a CLI command run against a
  cache that the test owns?
- **Options:**
  - **A.** Add one shared launcher of the `mokly` binary for all CLI
    integration tests. Effort: Medium.
    - By default, it gives each command a new home from `Cache` in
      `process_support/cache.rs`. That owner sets the three cache variables
      on the child only, and it lives until the child stops.
    - The Serve and process tests keep their own `Cache` and pass it to the
      launcher.
    - `run_configured` in `changes_support/mod.rs` and `Fixture::command` in
      `diagnostic_support/fixture.rs` call the launcher in place of their own
      cache variables. The Changes tests keep their temporary-file variables.
    - A test that checks reuse passes one `Cache` to each of its commands.
    - The in-process tests get the same default through a `Locations` value.
      The runtime takes it from the command context: `SystemLocations` in
      production, and a cache root under the `TempDir` of the in-process
      `Fixture` in its tests. The render store, the bundle store, and the
      dependency caches of the base all take that value.
  - **B.** Give each test file its own temporary cache in its launcher, as
    `changes_support/mod.rs` and `diagnostic_support/fixture.rs` do. The
    in-process tests need the same `Locations` value as in A, for the same
    three stores. Effort: Medium.
  - **C.** Delete the namespaces that the tests made after each test run. The
    in-process `Fixture` already does this in its `Drop`. Effort: Small.
- **Left out:** A Mokly setting that picks the cache folder, because the
  operating system's cache variables already do this. Also,
  `docs/protocol/mokly-render-store.md:19`, section "Stored Documents", says:
  "The store has no setting."
- **Wider fix:** A. One launcher and one `Locations` value make isolation the
  default for every new test.
- **Previous examples:**
  - Commit `104123bb7` (#394, 2026-11-20) added `Cache` in
    `crates/mokly-cli/tests/process_support/cache.rs`, so that the Serve
    process tests keep the render store out of the host cache.
  - Commit `22170e45d` of 2026-12-02 gave each Node test command and the
    cloud mockup guard its own temporary cache through
    `tests/helpers/mokly_cache.mjs`.
- **Related:**
  - `plans/follow-ups/non-serve-process-cache-homes.md`: the same class. Two
    more launchers set only some of the cache variables, and `XDG_CACHE_HOME`
    alone does not move the macOS cache. Its option A moves both launchers to
    `Cache`, the owner that option A here makes the default.
  - `plans/follow-ups/isolated-git-in-every-test-helper.md`: a shared wider
    fix. Its option B gives each CLI child of these tests the isolated Git
    environment through `Cache::environment`. The launcher of option A here
    can carry both environments.
  - `plans/follow-ups/xtask-fixture-runtime-host-cache.md`: the same class,
    in the fixture generation of `xtask`. Its script passes the caller's
    `HOME` to the CLI, so on macOS a generation writes the host cache.
  - `plans/follow-ups/render-store-preparation-before-render.md`: the same
    file. Its evidence is the warm-build test of
    `crates/mokly-cli/src/_tests_/build_render_store_tests.rs`, and option A
    here changes `Fixture::new` in that file.
  - `plans/follow-ups/benchmark-cache-state-owner.md`: the same class. The
    large benchmark shares one cache home between its calls on a fixture.
    Its option B gives each benchmark call its own home, as option A here
    gives each command its own `Cache`.
- **Recommendation:** A. It makes isolation the default, as the Node helper
  now does, with one launcher and one `Locations` value to keep.
- **Action:** fix after merge, apply A, because no Rust test depends on the
  shared cache today and the change reaches many launchers outside the
  branch.
