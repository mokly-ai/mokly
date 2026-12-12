# Rich base diagnostics skip the width bound

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-01, from the branch
  `conductor/rust-rebuild-150-base-install-scripts-and-managers`, which put
  the problem outside the scope of its first review.
- **Location:** `changes_output::diagnostics` in
  `crates/mokly-cli/src/changes_output.rs`,
  `crates/mokly-cli/src/one_shot/phases.rs:105` to line 119,
  `docs/protocol/mokly-terminal-output.md:56` to line 62,
  `docs/protocol/mokly-terminal-errors.md:163` to line 176, and
  `crates/mokly-cli/tests/changes_build_tests.rs:161` to line 196.
- **Reason:** The rich output already matches `origin/main` and only its
  contract text disagrees, so no user meets a change while the item waits.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Rich mode:** the terminal output for an interactive terminal, or for
    `MOKLY_OUTPUT=rich`. Plain mode is the automation output. It prints full
    lines.
  - **Changes unavailable details:** the base diagnostics that `build` and
    `publish` print on stderr when the base fails validation or reaches a
    comparison limit. The command still succeeds.
  - **Scripts hint:** the 105-character sentence that names
    `review.baseInstallScripts` and `--base-install-scripts`. After a private
    base install with lifecycle scripts off, it is the last detail line.
  - **Width rule:** the paragraph at
    `docs/protocol/mokly-terminal-output.md:56` to line 62. It cuts each rich
    line at the terminal width and exempts only recovery paths and the rich
    hint line of an error.
  - **Rich hint line:** the last line of a rich error block, which holds the
    recovery action of the error and is never cut.
- **Background:**
  - The width rule cuts every rich line at the width of stdout, or at 80
    columns when the width is unknown. Only recovery paths, such as a backup
    path, and the rich hint line of an error are never cut.
  - `docs/protocol/mokly-base-preparation.md` says that base diagnostics are
    detail lines that name the full base commit and the original terminal
    code.
  - `changes_output::diagnostics` prints each detail heading as
    `base {commit}: [mokly/{code}] {message}`. `one_shot/phases.rs` writes
    these lines to stderr. Location lists continue on following indented
    lines. Rich mode adds a two-space indent to every line, retains the
    location indent, and does not cut any line.
  - The text before each heading message takes 71 columns for
    `build-invalid`. The scripts hint line has 176 columns.
  - The hint rule at `docs/protocol/mokly-terminal-errors.md:163` to line 176
    gives the scripts hint to every base failure in every command, as one
    complete sentence.
  - On 2026-10-29 the user chose that rich output shows the whole scripts
    hint in every command, while plain output stays the same. The rich hint
    line of every error is never cut. In Serve and in a failed `build` or
    `publish`, the scripts hint is that line, in place of the hint of the code
    in the rich error table of `docs/protocol/mokly-terminal-errors.md`.
  - Other rich lines go through `SafeText::bounded` in
    `crates/mokly-cli/src/redaction/safe_text.rs`. One is the
    `! Changes unavailable · {reason}` line on stdout. Each terminal writer
    accepts only `SafeText`: the text that the redactor returns, or fixed and
    computed text, as `safe_text.rs:11-14` says.
  - Rich Serve shows a failed base in an error block and in a reason line.
    Both take their text from `failure_detail` in
    `crates/mokly-cli/src/changes_diagnostics.rs`. For a base catalogue
    failure, both show only `catalogue validation failed` with internal tags,
    not the base diagnostics of `build`, because of the fallback at line 193.
    Rich Serve cuts the detail line of the block and the reason line. The
    reason line leaves the scripts hint out.
  - The test
    `base_validation_failure_keeps_the_head_catalogue_and_prints_each_source_diagnostic`
    runs a rich `build` with an unknown width. It expects the full message
    text in stderr. A cut at 80 columns fails it.
  - The rich width behavior matches `origin/main`, since the Rust rebuild of
    2026-10-25.
- **Problem:** Rich `build` and `publish` print each base diagnostic in full.
  The width rule cuts every rich line except recovery paths and the rich hint
  line of an error. The contract and the output disagree.
- **Impact if no action:** The contract does not describe the rich output. A
  later change that follows the contract can cut each base diagnostic to
  about 8 columns of its message.
- **Root question:** What should a rich terminal show of each base
  diagnostic when Changes is unavailable, while the scripts hint stays whole?
- **Options:**
  - **A.** Keep the output. Add the Changes unavailable details to the
    exception of the width rule, beside recovery paths. Add a unit test that
    a rich scripts hint detail longer than the width prints in full, in
    `crates/mokly-cli/src/_tests_/changes_output_tests.rs`, which
    `crates/mokly-cli/src/changes_output.rs:177-179` links. Long
    details wrap at the terminal edge without an indent. Effort: Small.
  - **B.** Wrap each rich detail at the width. Indent each continuation line.
    Every terminal line then stays inside the width. The full text shows. The
    width rule gets a wrap rule for these lines. `SafeText` gets a wrap
    helper that keeps ANSI sequences and counts display columns. Effort:
    Medium.
  - **C.** State one width rule for every rich line that the user needs
    whole. These lines are the recovery paths, the rich hint line of an
    error, and the Changes unavailable details. Give the shared renderer one
    kind of line for them. Print all three through it. Every other rich line
    keeps the cut. Effort: Medium.
  - **D.** Cut each base diagnostic line at the width, as the width rule says
    now. Keep only the scripts hint line whole, as a recovery action. Rich
    `build` and `publish` then match rich Serve. At 80 columns, a user sees
    about 8 columns of each message and must run again in plain mode. The
    rich test moves its message checks to plain mode. This overrides the full
    rich details on `origin/main`. Effort: Small.
  - **E.** Send every rich line through one typed line that the terminal
    writer bounds by default. Only a line of the whole kind skips the bound:
    recovery paths, the rich hint line, and the details. A printer then
    cannot skip the bound or cut a whole line by mistake. It changes every
    rich printer in `mokly-cli`. Effort: Large.
  - **F.** Stop the cut of every rich error, warning, and diagnostic line. A
    long line then wraps at the terminal edge without its indent. The user
    sees the full failure text. On 2026-12-09, the product code under
    `crates/mokly-cli/src` has 28 `.bounded(` calls in 14 files. F changes
    the calls that cut an error, warning or diagnostic line. Examples are
    three calls in
    `Style::rich` and `warning_line` of `output.rs`, the warning lines of
    `build_output.rs`, `one_shot/phases.rs:106`, the pairing diagnostics of
    `changes_output::summary_with_duration`, `publish_errors.rs:214`, and
    `serve_diagnostics.rs:34`. Three protocol rules change:
    `docs/protocol/mokly-terminal-output.md:56` to line 62,
    `docs/protocol/mokly-terminal-errors.md:58` to line 60, and
    `docs/protocol/mokly-build-warnings.md:130` to line 135. F also keeps the
    whole rich hint line of an error, which the user's choice of 2026-10-29
    requires. Effort: Medium.
- **Shared assumptions:** Every option except D shares five assumptions.
  - Each base diagnostic heading names the full base commit and its code.
    Location lists continue on following indented lines. Sources:
    `docs/protocol/mokly-base-preparation.md:109` to line 110
    ([Shared Render Runtime](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime):
    "Base diagnostics are detail lines that name ..."), and
    `docs/protocol/mokly-terminal-errors.md:58` to line 60. Every option
    keeps them.
  - The scripts hint is a separate detail line. Source:
    `docs/protocol/mokly-terminal-errors.md:168` to line 169. Every option
    keeps it.
  - The scripts hint line is never cut. Source:
    `docs/protocol/mokly-terminal-errors.md:169` to line 172, and the user's
    choice of 2026-10-29. Every option keeps it.
  - Plain output does not change. Source:
    `docs/protocol/mokly-terminal-output.md:31` to line 32. Every option
    keeps it.
  - Each base diagnostic shows in full in rich mode. Source: the code of
    `changes_output::diagnostics` and its test. It
    is not a requirement, because the width rule says the opposite. D drops
    it.
- **Left out:**
  - Cut every rich detail, the scripts hint too. It breaks the hint rule at
    `docs/protocol/mokly-terminal-errors.md:168` to line 172, which the
    user's choice of 2026-10-29 keeps.
  - Print the base commit once as a header line, then cut shorter lines. It
    breaks `docs/protocol/mokly-base-preparation.md:109` to line 110
    ([Shared Render Runtime](../../docs/protocol/mokly-base-preparation.md#shared-render-runtime):
    "Base diagnostics are detail lines that name ..."), because
    each diagnostic heading must name the full base commit.
  - Change nothing. The contract and the output keep disagreeing. So it
    fails the goal.
- **Wider fix:** E. It removes both wrong cases of this class: a line that
  must stay whole is cut, and a printer skips the bound. C removes only the
  first case. C is a Medium step toward E.
- **Previous examples:** Commit `dafc5933` of 2026-10-16, which reached `main`
  in `d935e6a6`, added the recovery-path exception after a review found cut
  recovery paths. A review of the branch
  `conductor/rust-rebuild-150-base-install-scripts-and-managers` found that
  rich mode cut the scripts hint in Serve and in a failed `build` or
  `publish`. The fix that the user chose on 2026-10-29 added the rich hint
  line of an error to the exception of the width rule. It reached `main` in
  commit `38e574a19` (#364).
- **Related:**
  - `plans/follow-ups/rich-width-source-stream.md`: the same width rule of
    `docs/protocol/mokly-terminal-output.md:56` to line 62. That item fixes
    which width bounds a rich line. This item fixes which lines skip the
    bound. A change of the rule for one item must keep the other item true.
  - `plans/follow-ups/list-diagnostic-authored-line-feeds.md`: the same
    printer, `changes_output::diagnostics`, which prints its list blocks. Do
    the two changes with one view of that printer.
  - `plans/follow-ups/base-read-cause-unknown.md`: the same printer, which
    prints the detail line that loses its cause in that item. A change of the
    printer for one item must keep the other item true.
  - `plans/follow-ups/serve-warning-form-written-by-hand.md`: the same calls.
    Its option A shares the rich warning form of Serve, whose copies call
    `SafeText::bounded`, as `ServeDiagnostics::line` does at
    `crates/mokly-cli/src/serve_diagnostics.rs:34`. Option F here stops the
    cut of those lines. The change that lands second adapts. Neither item
    waits for the other.
  - `plans/follow-ups/serve-diagnostic-location-lines.md`: a weak link, the
    same width rule in Serve. There a rich Serve detail line is cut at the
    width and can hide later locations. Options C, E and F here decide which
    rich lines stay whole. Neither item waits for the other.
  - `plans/follow-ups/library-diagnostics-reach-terminal-as-flat-text.md`: a
    weak link, the same lines. It names the pairing diagnostics at
    `crates/mokly-cli/src/changes_output.rs:96`, which option F here stops
    cutting. Neither item waits for the other.
  - `plans/follow-ups/shorter-redraws-leave-terminal-text.md`: a weak link,
    the same bound. Its option D cuts each open progress line with
    `SafeText::bounded`, and option E here sends every rich line through one
    bounded line type. Neither item waits for the other.
  - `plans/follow-ups/scripts-off-flag-record.md`: a weak link, the same
    hint. That item records the flag that decides whether a base failure
    gets the scripts hint, and every option here keeps that hint line whole.
    Neither item waits for the other.
  - `plans/follow-ups/serve-hides-base-diagnostics.md`: work that interacts
    on the same lines. Serve prints one line with internal tags for a failed
    base catalogue, and its option C makes rich Serve show each base
    diagnostic, as `build` does. The width rule here then reaches each of
    those lines. No option of either item depends on the other.
- **Recommendation:** A. It is the smallest option that makes the contract
  match the full diagnostics on `origin/main`. E best protects the codebase.
- **Action:** decide after merge, because A changes the width rule of `docs/protocol/mokly-terminal-output.md`, a requirement on `origin/main`, and the user's choice of 2026-10-29 covers only the scripts hint.
