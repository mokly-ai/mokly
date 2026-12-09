# CLI failure error strings copy their message parts

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/mokly-connect-544-f-terminal-message-npqp`, review round 1, a new problem of the check of finding 3, outside the scope of the review.
- **Location:** The `#[error]` strings of `Failure` in `crates/mokly-cli/src/errors.rs:14-97`, `Failure::message` at `:108-116`, and `Failure::parts` at `:120-181`. The printer `Style::failure` at `crates/mokly-cli/src/output.rs:90-126`, and its three callers at `crates/mokly-cli/src/entry.rs:87` and `:108` and `crates/mokly-cli/src/entry_connect.rs:99`.
- **Reason:** The branch did not change the `#[error]` strings, so the review put the copy outside its scope.

- **Terms:**
  - **`Failure`:** the enum of typed CLI input failures in `crates/mokly-cli/src/errors.rs`, such as an unknown option or a missing `--endpoint`. `Style::failure` prints it with the code `cli-invalid`.
  - **Message parts:** each terminal line of the CLI is a `Message` of `crates/mokly-cli/src/redaction/message.rs`. A fixed part prints unchanged. An input part holds every other text, and the redactor hides each secret that overlaps it.
- **Background:**
  - `Failure` derives `thiserror::Error`. Each of its 20 variants has an `#[error]` string, such as `#[error("[mokly/cli-invalid] unknown option: {option}")]`.
  - `Failure::parts` returns the fixed copy before the input, as a `Fixed` literal of the `fixed!` macro, the input, and the fixed copy after it, for each variant. `Failure::message` builds a `Message` from these parts.
  - `Style::failure` prints `Failure::message` through the redactor. The binary reaches it from `crates/mokly-cli/src/entry.rs:86-87` and `:107-108`, and `mokly connect` reaches it from `crates/mokly-cli/src/entry_connect.rs:98-99` for a failure of its settings.
  - The branch deleted `Failure::detail`, which joined the parts as one `String`, because only tests called it.
- **Problem:** Each `#[error]` string repeats the fixed copy of its variant in `Failure::parts`, with the prefix `[mokly/cli-invalid] `. No code reads that `Display` text, and no test ties it to the parts, so the two copies can drift.
- **Impact if no action:** A change of the words in `Failure::parts` leaves the old words in `Display`. A later reader of `Display`, such as a diagnostic cause chain or a log, then prints words that the terminal no longer prints.
- **Root question:** How does each text of a CLI failure live in one place?
- **Options:**
  - **A.** Replace the 20 `#[error]` strings with one `Display` for the whole enum that writes `[mokly/cli-invalid] ` and the joined parts, either through an enum-level `#[error]` over a private text method or through a hand-written `impl Display` with `impl std::error::Error`. Keep the source of `Failure::Syntax`, whose field `source` is the clap error. Cost: a hand-written `Display` and `Error` add about 15 lines. A joined text can differ from its old `#[error]` string, which no code reads today. Effort: Small.
  - **B.** Drop the `Error` derive and the `#[error]` strings, if no caller needs `Failure` as a `std::error::Error`. Cost: a later caller that needs the trait must add it back. Effort: Small.
- **Left out:** A test that compares each `#[error]` string with the parts. It keeps two copies and only detects drift, so A is better on every point.
- **Wider fix:** A. One `Display` from the parts gives each text one source.
- **Previous examples:** The branch `calummoore/mokly-connect-544-f-terminal-message-npqp` found the same kind of copy for `build cancelled` in the CLI and gave it one constant.
- **Related:**
  - `plans/follow-ups/rust-unused-public-items-check.md`: a weak link, the same type. It lists the deleted `Failure::detail` as an example, and A brings its body back as a private text method.
  - `plans/follow-ups/viewer-hint-has-three-copies.md`: the same class, a CLI text kept in two places.
- **Recommendation:** A. It keeps `Failure` an error type and gives each text one source with little code.
- **Action:** fix after merge, apply A, because the strings are outside the lines that the branch changed, and the fix costs the same after the merge.
