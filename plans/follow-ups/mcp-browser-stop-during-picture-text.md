# A browser stop during a picture reads wrong

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from the branch `calummoore/agents-panel-m33-mokly-mcp-server-kiaa`: item 2281, which the code fix of review round 2 of Milestone 33 found after the last review round.
- **Location:** `ChromiumCapture::capture` in `crates/mokly-mcp/src/browser/capture.rs`, its arm `Err(CdpError::Closed) => Err(CaptureError::Stopped { program, line })` at line 210, and the text of `CaptureError::Stopped` in `CaptureError::message` at lines 147-151. `Launcher::start` in `crates/mokly-mcp/src/browser/sandbox.rs:65-79`. The row "The browser stops early" of the table in the section "Browser" of `docs/protocol/mokly-mcp-pictures.md`. The tests whose fake browser answers its first command and then stops, and which expect the text: `a_browser_that_stops_in_the_sandbox_starts_without_it_for_the_rest_of_the_run` and `as_root_each_browser_starts_without_the_sandbox_and_the_server_warns_once` in `crates/mokly-mcp/tests/boundaries/sandbox_tests.rs`, and `mcp_writes_a_warning_of_the_server_as_one_line_on_standard_error` in `crates/mokly-cli/tests/command_tests.rs`, whose fake browser at `crates/mokly-cli/tests/mcp_command/mod.rs:137-166` answers without the sandbox.
- **Reason:** Each fix changes a tool error text that a protocol page states, and the branch that found the problem had used its review fix rounds.

- **Terms:**
  - **Picture browser:** the headless Chromium that the `render_entry` tool of the Mokly MCP server (`mokly mcp`) starts for each picture. The server drives it with DevTools commands over a pipe.
  - **First answer:** the answer of the browser to `Browser.getVersion`, the first DevTools command, which `Launcher::start` sends.
  - **Error line:** the last line of the browser's error output that holds `:FATAL:`, or else its last line with text that does not end a stack trace, or "no output".
- **Background:**
  - `Launcher::start` starts a browser in Chromium's sandbox and sends its first command. When that browser stops before its first answer, `Launcher::start` starts a browser without the sandbox in its place. When that second browser also stops before its first answer, `Launcher::start` gives `CaptureError::Stopped`, as it does for a browser that starts without the sandbox from the first start, such as as root.
  - `ChromiumCapture::capture` gets only a browser that has given its first answer. The picture steps of `crates/mokly-mcp/src/browser/picture.rs` then run. When the browser ends its pipe during those steps, `capture` also maps `CdpError::Closed` to `CaptureError::Stopped`.
  - The tool error of `CaptureError::Stopped` is "The browser {program} stopped before it answered: {error line}.", the row "The browser stops early" of the pictures page.
- **Problem:** A browser that gave its first answer and then stopped gets the text "stopped before it answered". Nobody has seen a real case. A browser process that ends during the picture, such as one that the system ends when memory runs out, gets this text. The tests show it only with fake browsers that exit after their first answer, such as the case `a_browser_that_stops_in_the_sandbox_starts_without_it_for_the_rest_of_the_run`.
- **Impact if no action:** An agent can read a stop during the picture as a browser that cannot start, and look for the cause in the wrong place. The error line still names the cause.
- **Root question:** How does the tool error tell a browser that never answered from one that stopped during the picture?
- **Options:**
  - **A.** Change nothing. Cost: the text stays wrong for a stop during the picture, and the agent must read the cause from the error line alone. Effort: Small.
  - **B.** Give a stop after the first answer its own error, such as `CaptureError::Ended` with the text "The browser {program} stopped during the picture: {error line}.". `capture` maps `CdpError::Closed` of the picture steps to it, and `Launcher::start` keeps `Stopped`. Add a row "The browser stops during the picture" to the table of the section "Browser" of the pictures page, and change the expected text of the three tests that the **Location** names. Cost: one more error case, one more row, and the changed tests. Effort: Small.
  - **C.** Give both cases one neutral text, such as "The browser {program} stopped: {error line}.", and rename the row. Cost: the text no longer tells whether the browser started at all, which the first command now shows. Effort: Small.
  - **D.** Map a stop during the picture to the existing row "The browser could not make the picture: {message}". Cost: its message is the error of the DevTools client, "the browser ended its pipe", so the error line, which names the cause, leaves the text. Effort: Small.
- **Left out:** None.
- **Wider fix:** None, because one function maps each failure of the picture browser to its text.
- **Previous examples:** None found.
- **Recommendation:** B. The first command already tells the two cases apart, so the text can say which one happened, and the error line stays.
- **Action:** decide after merge, because B and C change a tool error text that `docs/protocol/mokly-mcp-pictures.md` states, and B adds the fact "during the picture", so the user decides the change of that stated text.
