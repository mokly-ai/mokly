# The CLI and model READMEs pass 300 lines

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813: a problem outside the scope of review round 3 that the check of its
  finding 17 found. Updated on 2026-12-11 on the branch
  `calummoore/pr-add-new-index-export-json-files-fi1o`, which removed the
  topic page `crates/mokly-model/element-maps.md` with the element maps.
- **Location:**
  - `crates/mokly-cli/README.md`: "What This Crate Does" at lines 34-506
    and "Key Code" at lines 531-1061. The branch above added lines 405-424,
    on the Serve build state, and the "Key Code" entries at lines 630-641.
  - `crates/mokly-model/README.md`: "What This Crate Does" at lines 27-192
    and "Key Code" at lines 243-309. The branch above added the entry of
    `src/build_state.rs` at line 257 and a related doc at line 319.
  - `tests/markdown_links.test.ts:23-31`, the files that the link test
    reads.
- **Reason:** Both files passed 300 lines on `origin/main` before the branch
  that found them, and a split moves text that many other follow-up items
  cite by line.

- **Source:** Review.
- **Category:** Repository rule.
- **Terms:**
  - **Topic page:** a Markdown page beside a crate README that holds one
    topic of the crate, such as `crates/mokly-server/code.md` or
    `crates/mokly-graph/cache.md`.
  - **Link test:** `tests/markdown_links.test.ts`, which resolves each local
    link and anchor of the Markdown files that it reads. It reads
    `AGENTS.md`, every Markdown file under `docs/` and `plans/`, every file
    named `README.md`, and every Markdown file under the cloud license
    paths.
- **Background:**
  - The shared always-on rules target about 200 lines for a file and split a
    file that passes 300. No gate reads the length of a README.
  - The `documentation` skill puts mechanics and call order in the code and
    its doc comments. A README keeps the behaviour, the entry points, and
    the links.
  - Other crates already split their READMEs into topic pages.
    `crates/mokly-server` has `code.md`, `background.md`, and `delivery.md`.
    `98acea685`, pull request #414, split the cache guidance of the graph
    crate from its README. `crates/mokly-model` had `element-maps.md` until
    2026-12-11, when the element maps were removed, and it has no topic page
    now.
  - The link test reads no topic page, because a topic page is not named
    `README.md`. `plans/follow-ups/crate-topic-pages-skip-link-check.md`
    records that gap. It waits for the user.
- **Problem:** Both READMEs pass the split limit of 300 lines, and the branch
  above grew both. `crates/mokly-cli/README.md` grows from 1,056 lines on
  `origin/main` to 1,091 lines. `crates/mokly-model/README.md` grows from
  319 lines to 323 lines. `git show origin/main:{path} | wc -l` and
  `wc -l {path}` give the counts.
- **Impact if no action:** Each branch that changes the CLI or the model
  grows the files further. Readers page through more than 1,000 lines to
  find one entry point of the CLI.
- **Root question:** Where do the topics and the mechanics of the CLI and
  model READMEs live, so that each README stays under 300 lines and each
  moved link stays checked?
- **Options:**
  - **A.** Split each README into topic pages beside it, as the server and
    graph crates already do. For example, move "Key Code" of the CLI into
    `crates/mokly-cli/code.md`, and the long Serve and `mokly connect`
    passages into `serve.md` and `connect.md`. Move "Key Code" of the model
    into `crates/mokly-model/code.md`, which gives that README about 256
    lines. The link test does not read the new pages until the topic page
    item is answered. Effort: Medium.
  - **B.** Split each README into pages named `README.md` in subfolders,
    such as `crates/mokly-cli/docs/serve/README.md`, which the link test
    reads. This is a layout that no other crate uses. Effort: Medium.
  - **C.** Move the mechanics of both READMEs into the doc comments of the
    code that they name. Each README keeps the behaviour, the entry points,
    and the links. For the CLI this touches many source files. C moves text
    that is on `origin/main`, so the deletion audit of the `git-commit`
    skill applies. Effort: Large.
  - **D.** Record a length exception for each file. It breaks the split
    rule, which stays, and the files keep growing. Effort: Small.
- **Left out:**
  - Removing blank lines or joining short lines. The always-on rules forbid
    it, and it leaves both files past 300 lines.
  - A page under `docs/`. The text describes the code of one crate, so it
    belongs beside that crate.
- **Wider fix:** C. Mechanics in doc comments keep each README an index of
  entry points, so it does not grow with each change of the code. The
  detection fix is option B of
  `plans/follow-ups/changed-files-have-no-length-check.md`, which waits for
  the user.
- **Previous examples:** `plans/follow-ups/shell-readme-length.md`,
  the example README, which the one mockup catalogue change fixed,, and
  `plans/follow-ups/sidecar-readme-split.md` record READMEs of the same
  class. The same branch grew `crates/mokly-server/README.md` to 307 lines,
  and then cut it to 297 lines by moving its settlement rules into the doc
  comments of `crates/mokly-server/src/backend_render.rs`.
- **Related:**
  - `plans/follow-ups/changed-files-have-no-length-check.md`: the shared
    wider fix. This item is a current case of its class.
  - `plans/follow-ups/crate-topic-pages-skip-link-check.md`: the same gap of
    the link test. With A, the new topic pages get link checks only after
    that item is answered.
  - `plans/follow-ups/follow-up-line-references-drift.md`: the same kind of
    move. A split changes the line pointers into these READMEs. Items that
    cite `crates/mokly-cli/README.md` by line are
    `configured-sidecar-storybook-term-unused.md`,
    `connect-members-guide.md`, `connect-refusal-names-no-wsl.md`,
    `connect-release-unpinned-in-session-template.md`,
    `connect-restart-meets-a-pending-state-save.md`,
    `follow-up-protocol-pointers-by-section.md`,
    `purge-delay-switch-after-replaced-changes.md`,
    `runner-pin-adds-unmaintained-yaml-parser.md`, and
    `sidecar-limit-named-core-count.md`. Items that cite
    `crates/mokly-model/README.md` by line are
    `serve-host-page-names-a-null-origin-for-other-schemes.md` and
    `unused-frame-probe-wire-constant.md`. The branch that splits the files
    updates these pointers.
- **Recommendation:** A. It follows the layout that the server and graph
  crates already use, and it brings both files under 300 lines in one
  branch. C best protects the codebase, because the READMEs then stop
  growing with the code.
- **Action:** fix after merge, apply A, because both files passed 300 lines
  before the branch that found them, and a split is separate work.
