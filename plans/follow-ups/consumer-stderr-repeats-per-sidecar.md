# Consumer warnings repeat once for each sidecar process

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the check of finding 10 in the review of the
  branch `calummoore/conductive-captures-at-full-cpu-75ve`.
- **Location:** `crates/mokly-sidecar/src/process_io.rs:121` and
  `docs/protocol/mokly-terminal-output.md:167-168`.
- **Reason:** `main` forwards consumer output the same way, and the branch does
  not change the forwarding.

- **Terms:**
  - **Consumer output:** text that the catalogue's own code, such as React,
    writes to the standard error of a sidecar process.
  - **Sidecar:** a Node process that renders the JavaScript views of a
    catalogue. A command can start many of them in turn.
- **Background:**
  - The binary reads the standard error of each sidecar line by line and
    reports each line as a diagnostic line, at
    `crates/mokly-sidecar/src/process_io.rs:121`.
    `docs/protocol/mokly-terminal-output.md:167-168` routes that output
    through the reporter so that it cannot corrupt a spinner.
  - React prints each of its development warnings once in each process. A
    `mokly build` of Conductive pull request #709 printed the same two React
    warnings 72 times in one run of `main` `41d89192c` and 80 times in
    another, because the number of sidecar processes that render the affected
    components changes between runs. The branch above starts fewer sidecar
    processes, and its runs printed the same two lines 26 and 34 times.
- **Problem:** The same consumer warning prints once for each sidecar process
  that meets it, and the count changes between runs of the same inputs.
- **Impact if no action:** Large builds bury Mokly's own diagnostics among
  repeated consumer lines, and a comparison of two runs' standard error
  cannot require equal counts.
- **Root question:** How can a command show each consumer warning once, with
  no change to what Mokly reports about its own work?
- **Options:**
  - **A.** Print each distinct consumer line once for each command in the
    reporter, and drop later copies. A multi-line consumer message can then
    lose some of its lines, because the binary reads standard error line by
    line. Effort: Small.
  - **B.** Let the sidecar frame each consumer console message as one
    message with a stable text, and let the reporter print each distinct
    message once for each command, with a count. Effort: Medium.
- **Left out:** Keeping a sidecar alive longer to reduce the count, because
  the count still follows memory recycling.
- **Wider fix:** B. A whole message is the unit that the reporter can merge.
- **Previous examples:** None found.
- **Recommendation:** B. It keeps each message whole and gives a stable
  count.
- **Action:** ask the user, because both options change the standard error
  that `build`, `publish`, and Serve print, beyond the terminal contract.
