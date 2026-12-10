# Seven render tests accept any error

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the check of finding 5 in round 2 of the review
  of the branch `calummoore/conductive-recover-the-storybook-merge-s-7o3q`: a
  problem outside the scope.
- **Location:** These tests of `crates/mokly-render`:
  - `src/_tests_/stylesheet_evidence_tests.rs:284-285`, in
    `finding_3_failed_context_observation_remains_failed_on_a_local_hit`.
  - `src/_tests_/postcss_module_flight_tests.rs:217`, in
    `finding_7_panicked_owner_releases_waiters_and_the_next_lookup_retries`.
  - `src/_tests_/runtime_serialization_tests.rs:60`, in
    `description_and_runtime_clones_hold_the_same_lock_at_the_io_boundary`.
  - `tests/integration/cache_tests.rs:66`, in
    `temporary_props_reuse_fragments_without_changing_saved_documents`.
  - `tests/integration/review_validation_tests.rs:47`, in
    `temporary_props_obey_control_bounds_before_a_sidecar_render`.
  - `tests/integration/watch_lifetimes_tests.rs:46`, in
    `changed_class_maps_reuse_compiled_code_and_failed_candidates_release_once`,
    and `:154`, in `failed_used_context_and_shutdown_release_each_lifetime_once`.
- **Reason:** The tests predate the branch that found them, and that branch
  changed none of them.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Bare error check:** an assertion that a call failed, with no check of
    which error, such as `assert!(result.is_err())`.
  - **Panic payload:** the value of a panic, which `std::panic::catch_unwind`
    returns as the `Err` of its result.
- **Background:**
  - The `testing` skill says: "Assert exact values and typed error variants.
    Do not stop at `is_err()`, `is_some()`, `toBeTruthy()`, or
    `toBeDefined()`."
  - Each test of the **Location** causes a failure on purpose and then makes a
    bare error check. Most of them also check other effects of that failure,
    such as call or process counts. Those checks stay.
  - The exact `Err` of each check, from the code at the head of the branch
    above. A test file name stands for its path in **Location**. Other paths
    that start with `src/` are under `crates/mokly-render/`:
    - `stylesheet_evidence_tests.rs:284-285`: the tree mock fails each
      `observe_inputs` call with `SourceError::Changed`. `observe`, which
      `CachedStylesheets::deliver` calls, returns
      `CssError::Internal(InternalError::Provider { source })`, at
      `src/stylesheet_commit.rs:66-75`.
    - Both calls fail on `tokens.txt`, the private read of the `bundle` helper
      of that file. So `source` holds `SourceError::Changed` for
      `/repo/tokens.txt`.
    - `postcss_module_flight_tests.rs:217`: the `Err` is the panic payload of
      the owner thread, not a typed error. Line 177 panics with the text
      `module project owner panicked`, so the payload is a `&'static str`.
    - A panic of the `recv_timeout` unwrap at line 176 also passes the check.
      Its payload is a `String`.
    - `runtime_serialization_tests.rs:60`: the pool mock fails each request
      with `Error::Protocol(ProtocolError::Handshake)`. `Runtime::describe`
      maps the failure at `src/runtime_factories.rs:31-36`, through
      `RenderError::diagnostic` at `src/failures.rs:22`.
    - The result is `CatalogueError::Runtime` with the code
      `RuntimeCode::Protocol`, from `crates/mokly-sidecar/src/presentation.rs:19`.
      Its text is the display of `ProtocolError::Handshake`,
      `hello must complete before other traffic`, at
      `crates/mokly-sidecar/src/error.rs:179`.
    - `cache_tests.rs:66` and `review_validation_tests.rs:47`: invalid
      temporary props for `label`. The first gives a value of the wrong type,
      and the second passes the `maxLength` bound of 5.
    - `crates/mokly-graph/src/temporary.rs:103-107` and `:119-123` return
      `GraphError::Html` with `HtmlError::Props` and `ModelError::Props`. Its
      `Diagnostic` has the code
      `mokly_model::diagnostic::DiagnosticCode::ComponentProps` and the path
      `/label`.
    - `watch_lifetimes_tests.rs:46` and `:154`: a use case whose step names
      `unknown-screen`. `crates/mokly-catalogue/src/relationships.rs:85-96`
      gives an issue with the code `Code::InvalidMetadata`, so `prepare`
      returns `CatalogueError::Invalid`.
    - The message of that issue says that the target `unknown-screen` "does
      not name a current screen".
    - Nobody counted the other issues or the warnings that this error holds.
      The fix reads them from the fixture that `Consumer` builds in
      `crates/mokly-render/tests/integration/support.rs`, and it asserts them
      too.
  - These other `is_err()` calls of the crate test a lock or a channel, not a
    typed error, so they stay: `src/_tests_/class_maps/order_tests.rs:32`,
    `src/_tests_/runtime_serialization_tests.rs:24`, and the `recv_timeout`
    results at `src/_tests_/postcss_lock_tests.rs:37` and `:148`. The call at
    `src/plan_directory.rs:44` is product code.
  - On 2026-12-03 the branch above fixed the same problem in
    `a_failed_renderer_closure_keeps_its_dependency_usage`, in
    `src/_tests_/class_maps/renderer_tests.rs`. The test now destructures
    `RenderError::Css` and checks `SourceError::Cancelled` for
    `/repo/theme.css`.
  - The class reaches past this crate. On 2026-12-03,
    `grep -rn "assert!(.*\.is_err()" crates xtask --include=*.rs | grep -E "_tests_/|/tests/"`
    gave 206 lines. 13 of them test a lock or a channel: 11 `try_recv` calls,
    one `try_send`, and one `try_lock`.
  - The other 193 lines sit in 104 files, the eight lines here included. The
    command misses an assertion that spans lines.
  - On 2026-12-03,
    `node_modules/.bin/ast-grep run -p 'assert!($E.is_err())' -l rust crates xtask`
    matched 18 lines. Each had one variable as its receiver, and none of them
    is one of the eight lines here.
- **Problem:** Seven tests of `crates/mokly-render` make a bare error check at
  eight lines. A change that fails for another reason, such as another path,
  another diagnostic code, or another panic, still passes them.
- **Impact if no action:** A wrong error mapping on these paths can merge with
  passing tests. New tests can copy the pattern.
- **Root question:** How do these tests show that each failure that they cause
  returns its own error?
- **Options:**
  - **A.** At each of the eight lines, assert the exact `Err` that
    **Background** gives. Destructure the variant, compare its fields, and
    downcast a boxed source. Compare a panic payload with its text. Keep every
    other assertion. See each changed check fail once, for example with a
    wrong expected path. Effort: Small.
  - **B.** Do A in every crate of the workspace: replace each bare error check
    of a typed error in the tests. Cost: each of about 193 lines needs its
    expected error and its failing run, in 104 files. Effort: Large.
  - **C.** Do B, and add an `ast-grep` rule under `rules/rust/` that rejects
    an `assert!` of a bare `is_err()` in Rust tests. The repository suite runs
    `ast-grep scan crates xtask packages apps`. Give the rule a test under
    `rules/_tests_/`. Cost: a new lint needs the user, and the trial above
    shows that a plain pattern misses most forms. Effort: Large.
- **Left out:**
  - Change nothing. The tests keep accepting any error, which fails the goal.
  - `PartialEq` on the error types, so that a test compares whole results.
    `CssError::Internal` and `CatalogueError::Internal` hold boxed sources
    with no equality, and a panic payload has none, so it fails the goal.
  - A check of the error text alone. It depends on words, and the `testing`
    skill asks for typed variants.
  - A shared helper for these checks. It changes how A writes the same checks,
    not what they check, so it is a detail of A.
- **Wider fix:** C. It is a detection fix, because no type or helper stops a
  test from a bare error check. It is blocked, because a new lint needs the
  user.
- **Previous examples:**
  - The fix of `a_failed_renderer_closure_keeps_its_dependency_usage` on the
    branch above, which **Background** describes.
  - `plans/follow-ups/contract-violation-table-test.md` records mutation
    tables in `crates/mokly-model` that assert only `is_err()`. On 2026-12-03
    such checks were at `crates/mokly-model/src/_tests_/public_reader_tests.rs:106`
    and `:129`, and at
    `crates/mokly-model/src/_tests_/usage_context_tests.rs:144` and `:148`.
- **Related:**
  - [flaky-postcss-context-release.md](./flaky-postcss-context-release.md):
    the same test. On 2026-11-26 the user chose its option B: change nothing
    until `changed_class_maps_reuse_compiled_code_and_failed_candidates_release_once`
    fails again. A here changes only the check of the failed `prepare` at line
    46, before the release wait that flaked. Neither item waits for the other.
  - [contract-violation-table-test.md](./contract-violation-table-test.md):
    options that interact. B and C here also change the `is_err()` mutation
    tables of `crates/mokly-model` that its options A and D rebuild as one
    table test. The branch that lands second keeps the tables of the first.
    Neither item waits for the other.
  - [component-variants-copy-family-controls.md](./component-variants-copy-family-controls.md): a weak link, the same file at other lines. Its option D changes Serve's temporary render at `crates/mokly-graph/src/temporary.rs:108-110`, so that it reads the parent's schema. Neither item waits for the other.
  - [catalogue-diagnostics-print-location-twice.md](./catalogue-diagnostics-print-location-twice.md):
    a weak link. A here asserts the exact `invalid-metadata` issue of
    `crates/mokly-catalogue/src/relationships.rs:85-96`, whose text options C
    and E of that item change. The branch that lands second updates the
    expected text. Neither item waits for the other.
- **Recommendation:** A. It makes each of the seven tests exact in one small
  change. C best protects the codebase, but it adds a lint, which needs the
  user.
- **Action:** fix after merge, apply A, because the tests predate the branch
  that found them, and its review keeps such problems for a separate branch.
