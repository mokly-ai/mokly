# No test redacts a syntax failure

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/mokly-connect-m13-final-main-merge-gate-ucqn`, review round 1 of the final review of the Mokly connect plan, outside the scope of that review.
- **Location:**
  - The tests: `crates/mokly-cli/src/_tests_/output_tests.rs`, with `failures_are_plain_or_rich_with_redaction_before_width_bounds` and `short_secrets_never_change_codes_or_fixed_error_copy`.
  - The code under test: `Style::failure` at `crates/mokly-cli/src/output.rs:71-128`, `Failure::Syntax` and `syntax_detail` in `crates/mokly-cli/src/errors.rs`, the parser `parse` at `crates/mokly-cli/src/parsing.rs:38`, which returns `Failure::Syntax` at `:152`, and `Redactor::safe` in `crates/mokly-cli/src/redaction.rs`.
  - The rules: the section "Token Exposure" of `docs/protocol/mokly-upload.md`, and the rule that each error line escapes its control characters in `docs/protocol/mokly-terminal-errors.md:57-58`.
- **Reason:** No test covered the syntax text on `origin/main` either, so the review of the Mokly connect plan put the gap outside its scope.

- **Terms:**
  - **Syntax failure:** `Failure::Syntax`, a `cli-invalid` failure that holds a clap parser error. Its detail is the first line of the clap text, which echoes the raw input, such as the value of `--port`.
  - **Redactor:** `Redactor` in `redaction.rs`. It collects the `--token` and `--code` values and the `MOKLY_TOKEN` value, replaces each match with `[redacted]`, and escapes each control character as `\uXXXX`.
- **Background:**
  - `Style::failure` renders a typed CLI failure in plain or rich mode. On `origin/main`, its arm `Failure::Syntax { .. }` at `crates/mokly-cli/src/output.rs:119` passes the detail through `redactor.safe`, and its wildcard arm at `:120` did not. Commit `3e7e17ead` of the Mokly connect plan, of 2026-12-04, made the wildcard redact too, so the two arms became identical. The branch `calummoore/mokly-connect-m13-final-main-merge-gate-ucqn` deletes the `Syntax` arm, so the wildcard then guards the syntax text.
  - The test `failures_are_plain_or_rich_with_redaction_before_width_bounds` sends a control character and three secrets through `Style::error` only. Through `Style::failure`, it sends an unknown command and an unknown option with no secret and no control character.
  - `crates/mokly-cli/src/_tests_/argument_tests.rs` builds syntax failures with `parse`, and checks their kind and their detail, but not their rendered line.
- **Problem:** No test sends a syntax failure with a control character or a collected secret through `Style::failure`. A change that drops the redaction of the syntax text passes every test.
- **Impact if no action:** A later edit of `Style::failure` can print a token, a connect code or a terminal escape sequence that a user typed into a bad option value, and no test fails.
- **Root question:** How does a test show that the rendered line of a syntax failure redacts each secret and escapes each control character?
- **Options:**
  - **A.** Add a case to `output_tests.rs`. Build a syntax failure with `parse`, for example `mokly serve --port=` with a value that holds an escape character and the text `env-secret`. The port option takes a `u16`, so clap refuses the value and echoes it. Collect the redactor with `env-secret` as the `MOKLY_TOKEN` value. Assert in plain and in rich mode that the line holds `[redacted]` and `\u001b`, and that it holds neither the secret nor the raw escape. Effort: Small.
  - **B.** A process test that runs the binary with such arguments and reads its standard error. It also covers the code that collects the redactor, but it is slower and needs a built binary. Effort: Small.
  - **C.** Change nothing. Effort: Small.
- **Left out:** A property test over all failure kinds. It is a test for the class, which waits for the user, and the one rendered path of a syntax failure needs only the regression case of A.
- **Wider fix:** None in this item. A structural form, where the failure type marks which parts of its text hold input, also decides whether a secret may change the fixed text of a failure. The test `short_secrets_never_change_codes_or_fixed_error_copy` at `crates/mokly-cli/src/_tests_/output_tests.rs:156-172` covers that only for an unknown option. The review of the branch above holds that question for its own changed wildcard arm, and no follow-up item records it.
- **Previous examples:** The test `short_secrets_never_change_codes_or_fixed_error_copy`, which covers an unknown option with short secrets, came with commit `85f4e9025`.
- **Recommendation:** A. It tests the rendered line where the redaction happens, in both modes, at the cost of one unit test.
- **Action:** fix after merge, apply A, because the review put the gap outside its scope. The files of the location are in the diff of the branch above, so that branch can also take A in as a Small fix.
