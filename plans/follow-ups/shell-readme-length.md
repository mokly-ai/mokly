# Bring the shell README under its length target

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 95, F9b item 7 and decision 23.
- **Location:** `packages/viewer/src/shell/README.md:1`.
- **Reason:** The Rust rebuild merged with this README over its length target,
  and the move reaches many shell modules, so it needs a separate branch.

- **Source:** Review.
- **Category:** Repository rule.
- **Terms:**
  - **Browse shell:** the viewer screens that Serve, the static build, and
    React hosts render, with their code in `packages/viewer/src/shell/`.
  - **Standalone shell:** the Browse shell when it owns the whole page, as
    under Serve and the static build, with its root in
    `packages/viewer/src/standalone/`.
  - **Key Code:** the README section that names the entry points of an
    area: its files, types, and functions.
- **Background:** `packages/viewer/src/shell/README.md` documents the Browse
  shell. The directory `packages/viewer/src/shell/` holds 242 files and one
  `assets/` directory. It held 186 entries after PR #249 and 192 before it.
  The contributor rules target about 200 lines for a file and ask to split a
  file that passes 300. The README had 494 lines under one heading on
  2026-10-21, 542 lines on `main` at `f93afcea`, and 557 lines after PR #249
  of 2026-10-30. At this branch head it has 1034 lines and three headings
  below the title: `## Branch name`, `## Scope`, and `### Key Code` at line 1026. The repository link check, `tests/markdown_links.test.ts:19-30`,
  reads every `README.md`, `docs/`, `plans/`, `AGENTS.md`, and the Markdown
  under the cloud license paths. So it reads a `README.md` in any folder.
- **Problem:** The page mixes entry points, standalone mechanics, and
  subject details under too few headings, and it passes the 300-line split
  rule.
- **Impact if no action:** Readers must scan one long page, and the length
  rule stays unresolved for this file.
- **Root question:** How should the shell's documentation stay findable and
  within the length rule?
- **Options:**
  - **A.** Keep one page, add a heading for each subject, and record the
    length exception in the README. On 2026-10-20 the Rust rebuild plan
    recorded the same exception for the browser test guide,
    `tests/browser/README.md`. Cost: the page keeps its 1034 lines, so
    readers still scan one long page. Effort: Small.
  - **B.** Move the standalone paragraphs into
    `packages/viewer/src/standalone/README.md`, and record the exception for
    the rest. Cost: those paragraphs are a small part of the page, so the
    rest stays far past 300 lines. Effort: Small.
  - **C.** Split the page into `packages/viewer/src/shell/docs/{subject}/README.md`
    pages, which the link check reads. Cost: it adds folders that hold only
    docs to the source tree, and the mechanics stay in Markdown, away from
    the code that they describe. Effort: Small.
  - **D.** Move the mechanics into module doc comments, and keep a short
    index of entry points. Cost: it edits the doc comments of many shell
    modules, so the diff is large to review. Effort: Large.
- **Left out:** Deleting the mechanics loses the only current explanation of
  those entry points.
- **Wider fix:** D. Code comments keep each mechanism beside its owner and
  leave a short index.
- **Previous examples:** The viewer package README was split into pages
  under `packages/viewer/docs/`. It had 294 lines before PR #249 and has 311
  lines at this branch head. On 2026-10-20 the Rust rebuild plan kept the
  browser test guide, `tests/browser/README.md`, as one page past 300 lines.
  That guide has 328 lines, and no live file records its exception.
- **Related:**
  - [viewer-readme-passes-300-lines.md](./viewer-readme-passes-300-lines.md):
    the same class, the same package and the same shared wider fix. It moves
    the build mechanics of `packages/viewer/README.md` to their homes. Each
    item edits its own README, so neither waits for the other.
  - [mockups-readme-passes-300-lines.md](./mockups-readme-passes-300-lines.md):
    the same class and the same shared wider fix. Its options B to E move the
    Key Code mechanics of `docs/mockups/README.md` into doc comments. D here
    moves the mechanics of the shell README into module doc comments in the
    same way. Each item splits its own README, so neither waits for the
    other.
  - [changed-files-have-no-length-check.md](./changed-files-have-no-length-check.md):
    a shared wider fix. Its option B extends the changed-file length audit to
    changed Markdown outside `docs/protocol/`, so it would report this README
    in the change that grows it. That check is a new gate, so it waits for
    the user.
  - [operator-docs-pass-300-lines.md](./operator-docs-pass-300-lines.md):
    the same class and the same shared wider fix, for four operator docs,
    `xtask/README.md` and the root `README.md`. Each item splits its own
    files, so neither waits for the other.
  - [record-position-text-rule.md](./record-position-text-rule.md): the same
    file. Its option D rewords the position sentence at
    `packages/viewer/src/shell/README.md:303-305`, and each option here can
    move that sentence. The change that lands second moves or rewords it.
  - [shell-breakpoint-source-claims.md](./shell-breakpoint-source-claims.md):
    the same file. Its option A rewrites the breakpoint claim at
    `packages/viewer/src/shell/README.md:463-467`, which each option here can
    move. The change that lands second edits the text where the first left
    it.
  - [retry-focus-start-retry-second-path.md](./retry-focus-start-retry-second-path.md):
    the same file. Its option A rewrites the focus sentence at
    `packages/viewer/src/shell/README.md:752-755`, which each option here can
    move.
  - [route-delivery-mapped-in-each-consumer.md](./route-delivery-mapped-in-each-consumer.md):
    the same file. Its option C edits the replaced status at
    `packages/viewer/src/shell/README.md:434`, which each option here can
    move.
  - [host-content-cleanup-errors.md](./host-content-cleanup-errors.md): the
    same file. It owns the status line at
    `packages/viewer/src/shell/README.md:3`, which each option here must
    keep below the title.
- **Recommendation:** D. Module comments keep mechanics beside their owners and
  leave the README as an entry-point index, as the documentation rules require.
- **Action:** fix after merge, apply D, because the documentation rules move
  mechanics into the code, and the move changes only module comments and the
  shell README.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5863).
