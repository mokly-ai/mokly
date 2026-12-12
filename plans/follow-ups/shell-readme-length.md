# Bring the shell README under its length target

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan.
- **Location:** `packages/viewer/src/shell/README.md:1`.
- **Reason:** The Rust rebuild merged with this README over its length target,
  and the move reaches many shell modules, so it needs a separate branch.

- **Source:** Review.
- **Category:** Repository rule.
- **Terms:**
  - **Browse shell:** the React tree that Serve, the static build, and React
    hosts render to browse a catalogue. Its modules are under
    `packages/viewer/src/shell/`.
  - **Standalone shell:** the shell as its own page, which
    `packages/viewer/src/browser.tsx` mounts for Serve and the static build.
    Its modules are under `packages/viewer/src/standalone/`. A React host
    embeds the shell instead.
  - **Key Code:** the README section that names the entry points of an
    area: its files, types, and functions.
- **Background:** `packages/viewer/src/shell/README.md` documents the Browse
  shell, a flat directory of 241 entries on `main` at `0a83e6a0a`. On the
  branch `calummoore/smaller-json-milestone-8-records-by-qmnl` it holds 243
  entries: 242 files and one `assets/` directory. It had 186 entries after PR
  #249, and 192 before it. The contributor rules target about 200 lines for a
  file and ask to split a file that passes 300, at `global/AGENTS.md:67` of `Firna-AI/skills` commit `dcd1662`, which the intro of `AGENTS.md` names. The repository link check reads
  `README.md` files in any folder, `docs/`, `plans/`, `AGENTS.md`, and the
  Markdown under the AGPL paths, at `tests/markdown_links.test.ts:20-30`.
- **Problem:** The page mixes entry points, standalone mechanics, and
  subject details under too few headings, and it passes the 300-line split
  rule. On 2026-12-10 it has 1,422 lines, with three headings below its
  title: "Branch name" at line 8, "Scope" at line 14 and "Key Code" at line 1366.
- **Impact if no action:** Readers must scan one long page, and the length
  rule stays unresolved for this file.
- **Root question:** How should the shell's documentation stay findable and
  within the length rule?
- **Options:**
  - **A.** Keep one page, add a heading for each subject, and record the
    length exception, as the orchestrator of the Rust rebuild did for the
    browser test guide, as **Previous examples** says. Cost: the page stays
    more than three times past the split limit, and it grows with each shell
    module. The mechanics stay in a README, not in the code. Effort: Small.
  - **B.** Move the standalone paragraphs into
    `packages/viewer/src/standalone/README.md`, and record the exception for
    the rest. Cost: only the paragraphs about the standalone shell move, so
    the shell README stays past the limit. Effort: Small.
  - **C.** Split the page into `packages/viewer/src/shell/docs/{subject}/README.md`
    pages, which the link check reads. Cost: the mechanics stay in READMEs,
    while the `documentation` skill puts mechanics in the code and its doc
    comments. Open branches that edit the shell README conflict once.
    Effort: Small.
  - **D.** Move the mechanics into module doc comments, and keep a short
    index of entry points. Cost: the move edits many of the 247 files of
    `packages/viewer/src/shell/`, and open branches that edit those modules
    or the README conflict. A reader opens a module to learn its mechanics.
    Effort: Large.
- **Left out:** Deleting the mechanics loses the only current explanation of
  those entry points.
- **Wider fix:** D. Code comments keep each mechanism beside its owner and
  leave a short index.
- **Previous examples:** The shell README itself grew past the limit. It had
  494 lines under two section headings at `8f3db91b1` of 2026-10-21, a commit
  that only the `origin/rebuild/*` branches and
  `origin/scratch/remote-fresh-native-proof` hold, 542 lines on `main` at
  `f93afcea`, and 557 lines after PR #249 of 2026-10-30. On 2026-12-08 it had
  1,018 lines on `main` at `0a83e6a0a` and 1,034 lines on the branch of the
  **Background**, with "Key Code" at line 1026. On 2026-12-09 the change that
  removed the copied folder order from the index cut it to 1,033 lines, with
  "Key Code" at line 1025. After the merge of `main` at `c11dea03e`, where the
  README has 1,408 lines, it has 1,422 lines. The viewer package README was split into pages
  under `packages/viewer/docs/`. It had 306 lines after PR #249, and 294
  before it. On 2026-12-08 it has 308 lines on `main` and 311 lines on the
  branch of the Background. On 2026-10-20 the orchestrator of the Rust
  rebuild approved keeping the browser test guide, `tests/browser/README.md`,
  as one page past 300 lines, with a heading for each subject. The guide has
  328 lines on 2026-12-08 and holds no note of the exception. Only the deleted
  Rust rebuild plan records it, at line 2258 of
  [the plan at `f93afceaa`](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L2258).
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
    This item is a current case of its class.
  - [crate-topic-pages-skip-link-check.md](crate-topic-pages-skip-link-check.md):
    the same cause. The link check reads no page beside a README unless the
    page is named `README.md`. Its option C, which follows the links of each
    README, would read the pages of B here too. Its option B covers `crates/`
    and `packages/`.
  - [operator-docs-pass-300-lines.md](./operator-docs-pass-300-lines.md):
    the same class and the same shared wider fix, for four operator docs,
    `xtask/README.md` and the root `README.md`. Each item splits its own
    files, so neither waits for the other.
  - [site-readme-passes-300-lines.md](./site-readme-passes-300-lines.md): the
    same class and the same shared wider fix, for `apps/site/README.md`. Each
    item splits its own README, so neither waits for the other.
  - [shell-breakpoint-source-claims.md](./shell-breakpoint-source-claims.md):
    the same file. Its option A rewords the breakpoint paragraph of
    `packages/viewer/src/shell/README.md`, at lines 492-499, and each
    option here can move it. The change that lands second moves or rewords
    that paragraph.
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md): the same class and the same shared wider fix, for `crates/mokly-model/README.md`. Each item splits its own README, so neither waits for the other.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): the same class, for `packages/mokly/src/sidecar/README.md`, which has 1,508 lines. Each item splits its own README, so neither waits for the other.
  - [host-content-cleanup-errors.md](./host-content-cleanup-errors.md): the
    same file. Its recommended B updates the catalogue boundary entries of
    `packages/viewer/src/shell/README.md`, and its status line is line 3 of
    that README. Each option here moves that text, so the change that lands
    second updates the other's text. Neither item waits for the other.
  - [related-docs-viewer-compatibility.md](./related-docs-viewer-compatibility.md):
    the same file. Its option A removes the source-path lookup of related docs
    and edits the `details_rows.tsx` paragraph at
    `packages/viewer/src/shell/README.md:128-134`, which D here moves. The
    change that lands second updates the other's text. Neither item waits for
    the other.
  - [retry-focus-start-retry-second-path.md](./retry-focus-start-retry-second-path.md):
    the same file. Its option A rewrites the focus sentence at
    `packages/viewer/src/shell/README.md:960-963`, which each option here can
    move.
  - [route-delivery-mapped-in-each-consumer.md](./route-delivery-mapped-in-each-consumer.md):
    the same file. Its option C edits the replaced status at
    `packages/viewer/src/shell/README.md:442`, which each option here can
    move.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md):
    it records older text problems of this item, in lines that the branch of
    its **Added** line did not change. Neither item waits for the other.
  - [canvas-note-frames-skip-dimming.md](./canvas-note-frames-skip-dimming.md): a weak link. Its option D rewrites the paragraph of this README at lines 638-646, on `withFrameShown`, `show`, and `dimmed`, so whichever item lands second edits the other's text. Neither item waits for the other.
- **Recommendation:** D. Module comments keep mechanics beside their owners and
  leave the README as an entry-point index, as the documentation rules require.
- **Action:** fix after merge, apply D, because the documentation rules move
  mechanics into the code, and the move changes only module comments and the
  shell README.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L5863).
