# Static build failure loop accepts any error

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the check of finding 13 of round 2 of the
  review of branch `calummoore/smaller-json-milestone-7-family-files-jxf1`,
  which found it outside the scope.
- **Location:**
  - `crates/mokly-cli/src/_tests_/static_build/sequence_tests.rs:49-95`: the
    test `each_preinstall_failure_drains_then_abandons_and_never_installs`,
    with its `is_err()` assertion at lines 69-83.
  - `crates/mokly-cli/src/_tests_/static_build/support.rs:157-163`: `step`,
    which makes a step fail.
  - `crates/mokly-cli/src/_tests_/static_build/mocks.rs:83-85`: the failure
    of the render step.
- **Reason:** The test is on `origin/main`, and the branch that found the gap
  did not change its file.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Static build:** `Builder` in `crates/mokly-cli/src/static_build.rs`,
    the one pipeline of `build` and `publish`. It captures the inputs,
    renders, protects the sources, opens the stage, assembles, checks the
    inputs again, and then installs or abandons the output.
- **Background:**
  - The test loops over six failing steps: `fingerprint`, `render`,
    `protect`, `stage`, `assemble` and `verify`. For each step, it asserts
    that `build` returns an error. It also asserts that the last four events
    are `signals`, `cancelled`, `stop` and `abandon`, that no install happens,
    and that one abandon happens.
  - The mocks make each step fail with a known error. The render step returns
    `BuildError::Viewer`, at
    `crates/mokly-cli/src/_tests_/static_build/mocks.rs:83-85`. Each other
    step returns `mokly_static::error::Error::Invalid` with the step name as
    its `path`, at `crates/mokly-cli/src/_tests_/static_build/support.rs:157-163`.
    `static_result` wraps that error as `BuildError::Static { source }`. Its
    one definition is at `crates/mokly-cli/src/static_build_stage.rs:58-64`,
    and `crates/mokly-cli/src/static_build.rs` imports it.
  - The assertion at lines 69-83 stops at `is_err()`. No assertion of the
    loop names its case, so a failure does not say which step failed.
  - The `testing` skill says: "Assert exact values and typed error variants.
    Do not stop at `is_err()`." It also says that a loop over literal cases
    is fine when the failure output names the case. Its next rule says: "Do
    not put an assertion inside an `if` or a `match` arm."
  - In the same file,
    `cancellation_stop_failures_and_cleanup_failures_keep_their_typed_causes`,
    at lines 97-212, maps each error to a label and asserts the label. It is
    no model for this fix. It asserts inside `match` arms, at lines 189-190
    and 194, and it maps `BuildError::Static { .. }` without its source, at
    line 198.
  - On 2026-12-02 the test
    `strict_build_reports_the_warning_and_abandons_when_the_family_is_too_large`
    in `crates/mokly-cli/src/_tests_/static_build/warning_tests.rs` began to
    assert the typed error of one assembly failure,
    `BuildError::Static { source: Error::FamilyTooLarge { .. } }`. Its one
    `matches!` assertion, at lines 85-95, checks the variant, the source and
    the path, and it prints the error on a failure. The loop still accepts
    any error for its own `assemble` case.
  - `origin/main` has the same loop.
- **Problem:** The loop asserts only `is_err()`, at
  `crates/mokly-cli/src/_tests_/static_build/sequence_tests.rs:69-83`, so it
  passes when a failing step returns another error kind. For example, its `assemble` case passes when the builder turns an
  assembly failure into `BuildError::Strict`, or loses it behind another
  error.
- **Impact if no action:** A change that maps a pipeline failure to the wrong
  error, and so to the wrong code and message, passes this test.
- **Root question:** How does the static build failure test prove that each
  failing step returns its own typed error?
- **Options:**
  - **A.** Give each case its expected error, and assert it with the case in
    the message. The `render` case expects `BuildError::Viewer`. Each other
    case expects `BuildError::Static { source: Error::Invalid { path } }`,
    with the step name as `path`. Use one `matches!` assertion with a guard
    on the path, as `warning_tests.rs:85-95` does, not an assertion inside a
    `match` arm. Keep the event assertions, and add the case to their
    messages too. Effort: Small.
  - **B.** Add a repository lint that rejects a Rust test assertion that
    stops at `is_err()`. Cost: a lint is a new gate, so it needs the user.
    Effort: Medium.
- **Left out:**
  - Change nothing: a wrong error kind passes, so it fails the goal.
  - A check of the error variant without its `path`: it still passes when a
    step returns the error of another step.
  - One run helper for the four tests of the file: it removes repeated
    request code, because each test builds the same `Request`, at lines 20,
    72, 174 and 239. Alone it fails the goal, because a case can still assert
    only `is_err()` through it.
  - Fewer than three approaches remain, because a test can only assert the
    typed error, or a gate can force it to.
- **Wider fix:** B, a detection fix that needs the user. The rule of the
  `testing` skill already forbids the pattern, and no structural fix stops a
  new `is_err()` assertion in another file.
- **Previous examples:** `crates/mokly-model/src/_tests_/public_reader_tests.rs:129`
  asserts only `is_err()` for each rejected index of its case loop.
  [contract-violation-table-test.md](./contract-violation-table-test.md)
  records that class in the reader tests of `mokly-model`.
- **Related:**
  - [strict-output-tests-identical-inputs.md](./strict-output-tests-identical-inputs.md):
    the same class in the static build tests. Its strict tests compare output
    from identical inputs, so they pass when a strict build installs, as this
    loop passes for a wrong error. One branch that hardens the static build
    tests can fix both.
  - [input-failures-discard-warnings.md](./input-failures-discard-warnings.md):
    the same `Builder` in `crates/mokly-cli/src/static_build.rs`, and the
    same static build tests. Its option B changes what `Builder::build`
    returns when a phase fails. Its option C keeps one warning scope for each
    run and changes no result. A here pins the typed error of each failing
    step, so it catches a fix there that turns an assembly failure into
    `BuildError::Strict`, the example of the Problem. The fix that lands
    second updates the expected errors of the other.
  - [contract-violation-table-test.md](./contract-violation-table-test.md): a
    shared wider fix, a weak link. That item records the same class in the
    reader tests of `mokly-model`. B here, a lint against assertions that
    stop at `is_err()`, also covers its mutation tables.
  - [static-error-codes-default-by-catch-all.md](./static-error-codes-default-by-catch-all.md):
    the same class in the same static build tests. There a static error
    takes its printed code from a catch-all arm, so a wrong error, and so a
    wrong code, passes the tests. A here pins the typed error of each
    failing step, and the options A and C of that item pin the code of each
    static error. Neither item waits for the other.
  - [build-error-static-converted-by-hand.md](./build-error-static-converted-by-hand.md):
    the same code, `static_result`. Its options C and D move the one
    definition to `crates/mokly-cli/src/build.rs`. The fix that lands
    second updates the pointer in the Background here. Neither item waits
    for the other.
  - [finalized-artifact-mutation.md](./finalized-artifact-mutation.md): a weak link, the same file at other lines. Its option C makes the fields of `Artifact` and `Prepared` private, so a field read in this file becomes an accessor call. Neither item waits for the other.
  - [merge-audit-misses-lost-main-text.md](./merge-audit-misses-lost-main-text.md):
    a weak link, the same files. It cites the head-only check of the static
    build mocks in `crates/mokly-cli/src/_tests_/static_build/mocks.rs` and
    the two copies of `static_result` that a merge left, the same mocks and
    the same function that the Background here names. Neither item waits for
    the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    it records text problems of this item that a later branch fixes. Neither
    item waits for the other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md): a weak link, the same test. Its **Background** cites the `detail-size` warning that the mock of `strict_build_reports_the_warning_and_abandons_when_the_family_is_too_large` sends, at `crates/mokly-cli/src/_tests_/static_build/warning_tests.rs:96`, a test that the **Background** here names. Neither item waits for the other.
- **Recommendation:** A. It gives each case its typed error at the lowest
  cost. B best protects the codebase, but it adds a gate.
- **Action:** fix after merge, apply A, because the test is on `origin/main`,
  outside the files that the branch that found it changed.
