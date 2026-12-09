# Viewer hint sentence has three copies

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/mokly-connect-544-f-terminal-message-npqp`, found by the implementer of the fix round of its review. The three copies are on `origin/main` too.
- **Location:** The hint of `Code::ViewerUnavailable` at `crates/mokly-cli/src/codes.rs:127`, the message of `BuildError::Viewer` at `crates/mokly-cli/src/build_output.rs:167`, and the module-error sentence at `crates/mokly-cli/src/static_errors.rs:45-49`. The near copy `VIEWER_UNAVAILABLE` at `crates/mokly-cli/src/build.rs:30-31`, printed through the `#[error]` of `BuildError::Viewer` at `:90` and through `crates/mokly-cli/src/recovery_output.rs:89`. The rule at `docs/protocol/mokly-terminal-errors.md:125-126`.
- **Reason:** The copies are older than the branch that found them, and that branch only moved each copy into a fixed part of a terminal message.

- **Terms:**
  - **Rich error:** the multi-line error form of `Style::error` in `crates/mokly-cli/src/output.rs`: a headline, detail lines, and one hint line.
- **Background:**
  - The sentence "Build or reinstall the matching @mokly/viewer package and retry." is the recovery hint of the `server-failed` category for a missing or mismatched viewer package.
  - `codes.rs` holds it as the hint of `Code::ViewerUnavailable`.
  - `build_output.rs` passes the same sentence as the message of `BuildError::Viewer`. In rich mode, `Style::error` strips the hint from the end of the message, so the detail line stays empty and the sentence prints once.
  - `static_errors.rs` adds the same sentence after the text of a module error of the static output. `detail` maps the parts of that text at lines 42-43: the producer's text of `mokly_static::error::Error::text`, without its crate tags, with Mokly's words as fixed parts and each value as input. The fixed hint follows at lines 47-49. Its literal starts with a space: " Build or reinstall the matching @mokly/viewer package and retry."
  - A fourth, near copy has no "and retry": the constant `VIEWER_UNAVAILABLE`, "Build or reinstall the matching @mokly/viewer package.", at `build.rs:30-31`. It is the `Display` text of `BuildError::Viewer` at `build.rs:90`, and the recovery message of `BuildError::Viewer` at `recovery_output.rs:89`. `origin/main` has the same constant at `build.rs:33-34`, with its `#[error]` at line 93.
- **Problem:** The three copies are equal only by hand. No test ties them together. If one copy changes, rich mode no longer strips the hint from the `BuildError::Viewer` message, and the sentence prints twice: once as a detail line and once as the hint.
- **Impact if no action:** A later edit of one copy gives a rich error that repeats its recovery sentence. The rule "A rich detail and hint never repeat the same sentence" of `docs/protocol/mokly-terminal-errors.md:125-126` then breaks.
- **Root question:** How does the viewer recovery sentence keep one source in the CLI?
- **Options:**
  - **A.** Read the hint from `Code::ViewerUnavailable.presentation()` in `build_output.rs` and `static_errors.rs`, so the hint of `codes.rs` is the one source. Keep every output byte. Cost: the two sites read the third field of the tuple that `presentation()` returns, which is less clear than a named constant, and `static_errors.rs` then reads the code table. `static_errors.rs` must add the space before the hint as a separate fixed part, `fixed!(" ")`, to keep each byte. Effort: Small.
  - **B.** Give the sentence one `pub(crate)` constant, as `VIEWER_UNAVAILABLE` in `crates/mokly-cli/src/build.rs` and `BUILD_CANCELLED` in `crates/mokly-model/src/runtime_diagnostic.rs` do, and use it in the three places. Cost: the hint of `codes.rs` then names a constant in place of its text, so the presentation table no longer shows each hint in one place. Effort: Small.
- **Left out:** A test that compares the copies. A test that only a copied constant can fail protects nothing, as the `testing` skill says. Change nothing: the drift risk stays. Merge the near copy `VIEWER_UNAVAILABLE` into the same source. Its words differ, so a merge changes the printed recovery line and the `Display` text of `BuildError::Viewer`, which is a change of output, not a removal of a copy. Only two approaches are real, because the sentence has one natural owner, the hint of its category.
- **Wider fix:** None. No skill rule or check asks for one source for each CLI text. A check that finds repeated string literals in the CLI would be a new lint, which only the user approves. A and B fix this sentence only.
- **Previous examples:** The branch `calummoore/mokly-connect-544-f-terminal-message-npqp` gave `build cancelled` and the viewer cause one constant each, `BUILD_CANCELLED` and `VIEWER_UNAVAILABLE` in `crates/mokly-cli/src/build.rs`, after its review found the copies. The branch `calummoore/mokly-connect-580-a-structured-7nau` then moved `BUILD_CANCELLED` to `mokly_model::runtime_diagnostic::BUILD_CANCELLED`, with one builder, `RuntimeDiagnostic::build_cancelled`, so that every crate that reports a cancelled build uses one constant.
- **Related:**
  - `plans/follow-ups/cli-failure-error-strings-copy-message-parts.md`: the same class, a CLI text kept in two places.
  - `plans/follow-ups/producer-sentences-keep-second-copies.md`: the same class for the sentences and code words of the producing crates. Neither item waits for the other.
- **Recommendation:** A. The hint of the category is the natural owner, and the presentation table already holds it.
- **Action:** fix after merge, apply A, because the copies are older than the branch that found them and the fix stays the same later.
