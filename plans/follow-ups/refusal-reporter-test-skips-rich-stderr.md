# The refusal reporter test skips rich stderr

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, review round 3, finding 15. Its check lowered the severity from
  Medium to Low.
- **Location:**
  - `crates/mokly-cli/src/_tests_/serve_reporter_tests.rs:26-77`, the test
    `a_hosted_probe_refusal_records_the_plain_stderr_line_in_both_modes`.
    Line 50 gives the rich case a terminal with no expected call. Lines
    65-68 call `Diagnostics::failed` only in plain mode. Lines 69-75 compare
    the build state record.
  - `crates/mokly-cli/src/serve_reporter.rs:66-80`, `ServeLines::failed`,
    which prints a failure in the mode of the reporter, and `:82-89`,
    `FailureText::diagnostics`, which words the build state record in plain
    mode.
  - `crates/mokly-cli/src/serve_errors.rs:61-63`, the `FrameProbe` arm of
    `render_failure`, which gives the code `build-invalid`.
  - `crates/mokly-cli/src/codes.rs:60`, the recovery line of
    `build-invalid`.
- **Reason:** This review ran after the second fix round, and the finding is
  not critical, so it waits until after the merge.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Build state:** the answer of `/mokly-viewer/build.json`. It lists each
    failed view with its diagnostics.
  - **Rich mode:** the terminal layout of the Serve reporter for a person.
    Plain mode prints one line for each error. JSON mode prints records.
  - **Probe refusal:** with a host origin, Serve refuses a document that
    cannot take the frame probe, such as a document with a reserved frame
    probe attribute. The error is `ServerError::FrameProbe`, with the code
    `build-invalid`.
- **Background:**
  - `docs/protocol/mokly-serve-build-state.md:131-134` says that each
    diagnostic is one error that Serve prints. Its `text` is the plain
    error. Lines 136-137 say that the state gives the plain form in every
    reporter mode, and that rich mode prints the same errors in its own
    layout.
  - `ServeLines::failed` and `FailureText::diagnostics` both get the code
    and the message from `serve_errors::render_failure`, at
    `serve_reporter.rs:71` and `:86`.
  - Other tests cover the general rich path.
    `crates/mokly-cli/src/_tests_/asset_rebuild_tests.rs:68` checks the exact
    rich stderr of `ServeLines::failed`. The `serve_diagnostics` snapshot,
    `crates/mokly-cli/src/_tests_/snapshots/mokly_cli__serve_errors__serve_errors_tests__serve_diagnostics.snap`,
    which `crates/mokly-cli/src/_tests_/serve_errors_tests.rs:42` asserts,
    checks the rich `build-invalid` block. Neither has a `FrameProbe` case.
    The hosted process test uses the JSON reporter, at
    `crates/mokly-cli/tests/serve_process/json_tests.rs:28`. `mokly connect`
    also starts hosted Serve with `MOKLY_OUTPUT=json`, at
    `crates/mokly-cli/src/connect/serve/launch.rs:144`.
- **Problem:** The rich case of the test calls only the function that words
  the build state record. A change that skips the refusal on rich stderr, or
  that prints another code there, passes the test. The test also puts an
  assertion inside `if mode == Mode::Plain`, and its loop assertion does not
  name the mode when it fails. The `testing` skill forbids both.
- **Impact if no action:** The rich terminal and the build state can
  disagree about a refusal while the test passes. The cost is one terminal
  line, because the refusal still shows in its HTTP 500 answer, its build
  state record, and its plain stderr line.
- **Root question:** Which realistic change can make the rich terminal and
  the build state disagree about a refusal, and which test fails for it?
- **Options:**
  - **A.** Capture stderr in both modes. Assert the refusal code and message
    in rich output, and keep the exact plain assertions.
    - Use one table of literal cases. Each case gives a mode and its
      expected stderr. Both cases expect the same build state record.
    - Put no assertion inside an `if`. Name the mode in each failure
      message.
    - Write the rich text by hand, and do not build it from the plain line.
      It has three lines: the heading with `[mokly/build-invalid]`, the
      refusal message, and the recovery line
      `Fix the reported catalogue source and retry.` of `codes.rs:60`.
    - Prove the test with two mutations in rich mode only. First,
      `ServeLines::failed` skips a `FrameProbe` error. Second, the
      `FrameProbe` arm at `serve_errors.rs:61` gives another code. Check that the two earlier
      mutations still fail the test. In the first, `FailureText::diagnostics`
      returns no record for a refusal. In the second, it words the record
      in the style of the reporter in place of the plain style.
    - Effort: Small.
  - **B.** Cover rich output through the hosted Serve process tests. This
    also checks the reporter selection and costs a process start. The
    reporter selection already has a unit test at
    `crates/mokly-cli/src/_tests_/output_tests.rs:11`. Effort: Medium.
  - **C.** Change no test. Name the three tests that together cover rich
    stderr. A refusal-only change in rich mode still passes every test, and
    the assertion inside the `if` stays. Effort: Small.
  - **D.** One table test over every `ServerError` variant in both modes. It
    checks that `FailureText::diagnostics` equals the records of plain
    `Diagnostics::failed`, and that rich `Diagnostics::failed` prints the
    code of each record. D is a test for the whole class, so it waits for
    the user. Effort: Medium.
- **Left out:**
  - A case for the refusal in the `serve_diagnostics` snapshot only. A is
    better on every point. It catches the same change, also catches a change
    in `ServeLines::failed`, and stays in the same test file.
  - The server HTTP tests. Their `HostOutput` doubles at
    `crates/mokly-server/tests/http/host_output.rs:45` never call the CLI
    reporter.
- **Wider fix:** None. The `testing` skill already asks a test to call the
  entry point that shows the result. Both outputs already get the code and
  the message from one `render_failure` call, so no structural fix is left.
  D is not a wider fix, because it covers only the variants in its table.
- **Previous examples:** The test
  `catalogue_failures_keep_plain_compatibility_and_rich_source_diagnostics`
  at `serve_reporter_tests.rs:122` already checks the reporter in both modes
  with a captured stderr.
- **Related:**
  - `plans/follow-ups/serve-rescan-warning-untested.md`: the same test file.
    It adds a `ServeLines` test to `serve_reporter_tests.rs`. Neither item
    waits for the other.
  - `plans/follow-ups/library-diagnostics-reach-terminal-as-flat-text.md`:
    the same text. It changes how the terminal writes the reason of a frame
    probe error, at `crates/mokly-cli/src/static_errors.rs:72`. The rich
    text that option A writes by hand then changes too. The change that
    lands second updates the expected text.
  - `plans/follow-ups/disconnected-request-loses-probe-verdict.md`: a weak
    link. A disconnected hosted request records a failure that never reaches
    this reporter. Its fix prints that failure.
- **Recommendation:** A. It is Small, stays in the same test file, catches
  the one change that no test catches, and removes the assertion inside the
  `if`.
- **Action:** fix after merge, apply A, because this review ran after the
  second fix round and the finding is not critical.
