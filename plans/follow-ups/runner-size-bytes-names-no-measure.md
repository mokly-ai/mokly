# The runner's sizeBytes names no measure

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from the branch `calummoore/agents-panel-m50-diffs-of-the-changed-u4vm`, a problem that the check of its review finding 3120 found outside the scope.
- **Location:** In `Firna-AI/agent-runner` at the pin `ee58a2d` that `Cargo.toml:39-45` names: the `size_bytes` comment of `FileError::TooLarge` in `crates/runner-protocol/src/files/reads.rs:115`, the patch capture in `crates/runner-files/src/git/patch.rs:49-58`, the reply check in `crates/runner-core/src/runtime/file_commands.rs:204-215`, and "Reads and diffs" in `docs/files-and-stats.md`.
- **Reason:** The text is in the shared agent-runner repository, and Mokly's diff read no longer forwards the counts.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **`file_too_large`:** the runner's failure of a `files.read` or a `files.diff` whose data passes a limit. It gives `sizeBytes` and `limitBytes`.
- **Background:**
  - The runner checks three limits for a diff: each version of the file and the patch may hold 5 MiB, and a whole reply must fit the 8 MiB message limit of the transports.
  - The patch capture stops when the patch passes 5 MiB and reports 5,242,881 bytes, the limit plus one, for every larger patch.
  - The reply check measures the compact JSON of the whole reply, which holds both versions of the file and the patch.
  - Mokly's diff read answers `file-too-large` with no size since 2026-12-10, because these counts measure different data, as `docs/protocol/cloud/agent-sessions-diffs.md` records.
- **Problem:** The comment of `size_bytes` says only "The size of the data", and the runner's docs name the limits but not what each count measures. A backend cannot tell an exact size from the count at a capture limit, or a file size from the size of a whole reply.
- **Impact if no action:** A backend that shows the counts, such as a later screen of Mokly, can show a wrong size.
- **Root question:** How does a backend of the runner learn what each `file_too_large` count measures?
- **Options:**
  - **A.** In agent-runner, say in the `size_bytes` comment and in "Reads and diffs" what each check counts: a version check counts the version, the patch check stops at the limit plus one byte, and the reply check counts the compact JSON of the whole reply. Then move Mokly's pin. Effort: Small.
  - **B.** Add the kind of measure, and whether the count is exact, to `file_too_large` as new optional fields. It changes the protocol. Effort: Medium.
- **Left out:** A count of the whole patch after it passes the capture limit, because it adds work to a read that already has its answer. A Mokly rule that derives the measure from the numbers, because both content limits are the same 5 MiB.
- **Wider fix:** None. The documentation rule that each fact has one home already holds; this item gives the fact its home in agent-runner.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/diff-read-cancel-can-close-the-runner-channel.md`: a weak link. Its option B also moves the agent-runner pin, which one move can carry with A.
- **Recommendation:** A. It states each measure where the runner measures it, at little cost.
- **Action:** fix after merge, apply A, because the text is in agent-runner and no Mokly answer shows the counts now.
