# Bring the shell README under its length target

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 95, F9b item 7 and decision 23.
- **Location:** `packages/viewer/src/shell/README.md:1`.
- **Reason:** The Rust rebuild merged with this README over its length target,
  and the move reaches many shell modules, so it needs a separate branch.

- **Source:** Review.
- **Category:** Repository rule.
- **Background:** `packages/viewer/src/shell/README.md` documents the Browse
  shell, a flat directory of 186 entries since PR #249, and 192 before it.
  The contributor rules target about 200 lines for a file and ask to split a
  file that passes 300. The README had 494 lines under one heading on
  2026-10-21, and 542 lines on `main` at `f93afcea`. Since PR #249 of
  2026-10-30 it has 557 lines and still only two section headings, "Branch
  name" and "Scope". The repository link check reads only `README.md` files,
  `docs/`, `plans/`, and `AGENTS.md`.
- **Problem:** The page mixes entry points, standalone mechanics, and
  subject details under too few headings, and it passes the 300-line split
  rule.
- **Impact if no action:** Readers must scan one long page, and the length
  rule stays unresolved for this file.
- **Root question:** How should the shell's documentation stay findable and
  within the length rule?
- **Options:**
  - **A.** Keep one page, add a heading for each subject, and record the
    length exception, as an earlier decision did for the browser test
    guide. Effort: Small.
  - **B.** Move the standalone paragraphs into
    `packages/viewer/src/standalone/README.md`, and record the exception for
    the rest. Effort: Small.
  - **C.** Split the page into `packages/viewer/src/shell/docs/{subject}/README.md`
    pages, which the link check reads. Effort: Small.
  - **D.** Move the mechanics into module doc comments, and keep a short
    index of entry points. Effort: Large.
- **Left out:** Deleting the mechanics loses the only current explanation of
  those entry points.
- **Wider fix:** D. Code comments keep each mechanism beside its owner and
  leave a short index.
- **Previous examples:** The viewer package README was split into pages
  under `packages/viewer/docs/` and has 306 lines since PR #249, and 294
  before it. An earlier decision kept the browser test guide,
  `tests/browser/README.md`, as one page with a heading for each subject and
  a recorded exception.
- **Related:** [changed-files-have-no-length-check.md](changed-files-have-no-length-check.md):
  the shared wider fix, a length check for changed files that the length
  audit does not read, such as Markdown outside `docs/protocol/`. This item is a current case of its class. [crate-topic-pages-skip-link-check.md](crate-topic-pages-skip-link-check.md): the same cause. The link check reads no page beside a README unless the page is named `README.md`. Its option C, which follows the links of each README, would read the pages of B here too. Its option B covers `crates/` and `packages/`. [canvas-note-frames-skip-dimming.md](canvas-note-frames-skip-dimming.md): a weak link. Its option D rewrites the paragraph of this README at lines 638-646, on `withFrameShown`, `show`, and `dimmed`, so whichever item lands second edits the other's text. Neither item waits for the other.
- **Recommendation:** D. Module comments keep mechanics beside their owners and
  leave the README as an entry-point index, as the documentation rules require.
- **Action:** fix after merge, apply D, because the documentation rules move
  mechanics into the code, and the move changes only module comments and the
  shell README.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5863).
