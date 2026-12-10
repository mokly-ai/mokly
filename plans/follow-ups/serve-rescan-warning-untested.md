# Serve rescan warning has no test

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/mokly-connect-544-f-terminal-message-npqp`, review round 1, a problem outside the scope of the review.
- **Location:** `ServeLines::watcher_rescan` in `crates/mokly-cli/src/serve_reporter.rs:85`, called from `crates/mokly-cli/src/serve_watch.rs:207`. The tests of `ServeLines` in `crates/mokly-cli/src/_tests_/serve_reporter_tests.rs`. The rule at `docs/protocol/mokly-terminal-output.md:154-155`.
- **Reason:** The branch changed only the types of this line, not its words or its form, so the review put the missing test outside its scope.

- **Terms:**
  - **`ServeLines`:** the terminal reporter of `mokly serve` in `crates/mokly-cli/src/serve_reporter.rs`. It implements `RebuildReporter` of `crates/mokly-cli/src/serve_rebuild.rs`, which the watcher calls.
  - **Plain and rich mode:** the two text modes of the terminal output contract of `docs/protocol/mokly-terminal-output.md`. Plain mode writes stable prefixes for scripts. Rich mode writes glyphs and fits each line to the terminal width.
- **Background:**
  - When the file watcher loses notifications, Serve rescans the catalogue inputs and calls `watcher_rescan`.
  - The terminal output contract says: "Event loss prints `Watch notifications were lost. Rescanning catalogue inputs.` Rich mode prefixes `!`; plain mode prefixes `[mokly/warning]`."
  - `watcher_rescan` writes `[mokly/warning] Watch notifications were lost. Rescanning catalogue inputs.` in plain mode, and `  ! Watch notifications were lost. Rescanning catalogue inputs.` in rich mode, cut to the terminal width. `watcher_rescan` builds the line as a `SafeText` from the prefix and the fixed sentence at `serve_reporter.rs:85-86`, and never calls the redactor. So a secret cannot change the line today. The branch `calummoore/mokly-connect-544-f-terminal-message-npqp` gave the warning prefix of plain and rich mode one home in `crates/mokly-cli/src/output.rs`, which other tests cover.
  - `serve_reporter_tests.rs` tests the server failures and the catalogue failures of `ServeLines`. `crates/mokly-cli/src/_tests_/serve_activity_tests.rs` only forwards `watcher_rescan` through a test double.
- **Problem:** No test checks the rescan line. A search for `notifications were lost` under `crates/` finds the sentence only in `serve_reporter.rs` and in the `#[error]` text of `crates/mokly-watch/src/error.rs:15`. Every test still passes if the sentence changes, if it becomes an input part, or if the rich line is not cut to the width.
- **Impact if no action:** Such a mistake reaches users when the watcher loses events, a case that is hard to cause by hand, and no gate catches it.
- **Root question:** How does the gate protect the plain and rich rescan lines of the terminal output contract?
- **Options:**
  - **A.** Add a test to `serve_reporter_tests.rs` that builds a `ServeLines`, as the other tests there do, calls `watcher_rescan` in plain mode and in rich mode with a narrow width, with the one-letter secret `e`, and checks the exact lines. The secret `e` only guards a later change that sends the line through the redactor as input, because the line passes no redactor today. Cost: about 20 lines of test code in `serve_reporter_tests.rs`, which has 111 lines. The width must be below the length of the line, or the rich case passes without a cut. Effort: Small.
  - **B.** A process test that makes the real watcher lose events and reads the stderr of Serve. Cost: it is slow and needs a platform event loss that a test cannot cause on every system. Effort: Large.
- **Left out:** A test of every warning writer of the CLI in one place. It is a test for the class, which only the user approves.
- **Wider fix:** None. The warning prefix already has one home in `crates/mokly-cli/src/output.rs`, and the `testing` skill already asks for a test of each line at the lowest level.
- **Previous examples:** The render store warnings of `crates/mokly-cli/src/render_store_runtime.rs` had no test until the review of the branch `calummoore/mokly-connect-544-f-terminal-message-npqp` added one, together with the shared warning prefix.
- **Related:** `plans/follow-ups/serve-diagnostic-location-lines.md`: a weak link. Its fix changes another printer of `ServeLines` in the same file, `crates/mokly-cli/src/serve_reporter.rs`, and the same test file can hold both tests. `plans/follow-ups/serve-warning-form-written-by-hand.md`: the same function. Its option A rewrites `watcher_rescan` with a shared helper and keeps each output byte, so the test of A here guards that change. Neither item waits for the other.
- **Recommendation:** A. It checks both lines at the lowest level in a few lines, and B costs more for the same check.
- **Action:** fix after merge, apply A, because the line is outside the lines that the branch changed, and the fix costs the same after the merge.
