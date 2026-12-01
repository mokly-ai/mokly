# A full log window can wait a poll

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-01, from the branch `calummoore/build-logs-progress-m2em`: the `Outside the scope` list of review round 2.
- **Location:** `packages/app/src/viewer/build-log.ts:6` to `:10` (`fullWindowBytes`) and `:58` to `:65` (`windowFull`), `packages/app/src/viewer/build-follow.ts:14` and `:96` (eight windows for each poll), `crates/mkc-api/src/builds/projection.rs:66` to `:69` (where the API stops a window), and `docs/protocol/cloud/viewer-builds.md:165` to `:166` (the full-window rule).
- **Reason:** The code is older than the branch that found it, which did not change these lines.
- **Category:** Performance.

- **Terms:**
  - **Log window:** one read of the stored log after a cursor, with at most 100 chunks or 256 KiB of text.
- **Background:**
  - The API stops a window before a chunk whose text would take the window past 256 KiB of normalized text, and it always returns at least one chunk.
  - The build card reads the next window at once when a window is full, up to eight windows for each poll (`windowsPerRead` at `build-follow.ts:14`), and otherwise at the next poll, three seconds later. `windowFull` calls a window full at 100 chunks or more than 192 KiB of text: 256 KiB less 64 KiB, the largest stored chunk.
  - `docs/protocol/cloud/viewer-builds.md:165` to `:166` say: "A window is full when it holds 100 chunks or more than 192 KiB of text, the most a window holds before its next chunk might not fit."
  - The decoder replaces each invalid UTF-8 byte with U+FFFD, which takes three bytes. So the text of one 64 KiB stored chunk can reach 192 KiB.
- **Problem:** When the next chunk's text is larger than 64 KiB, the API can stop a window with less than 192 KiB of text. The card then waits for the next poll, although more chunks are ready.
- **Impact if no action:** A build that writes much invalid UTF-8 shows its output up to one poll interval late for each such window.
- **Root question:** How does the card know that a window stopped at its text limit?
- **Options:**
  - **A.** Lower the threshold of `windowFull` to 256 KiB less 192 KiB, the largest text of one chunk, so that each window that may have stopped at the limit reads again at once, and change 192 KiB to 64 KiB in the rule of `viewer-builds.md`. The rule's own reason, the most a window holds before its next chunk might not fit, settles the new number. An extra read costs one request. Effort: Small.
  - **B.** Let the API report whether more chunks follow the window. It adds an API field. Effort: Medium.
  - **C.** Read again at once after each window that returned chunks, until a window comes back empty. It costs one empty read per poll. Effort: Small.
- **Left out:** None. The three options cover a better guess, an explicit signal, and an extra read.
- **Wider fix:** B. An explicit signal removes the guess.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/build-card-joins-across-unseen-gaps.md`: option B here and option B there both add a field to the log window, so make them one API change.
- **Recommendation:** A. It keeps the API as it is and reads at once in every case that can stop at the limit.
- **Action:** fix after merge, apply A, because the code is older than the branch that found it, A stays in one function of the card, and the reason of the full-window rule settles its new number.
