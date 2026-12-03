# The example README passes 300 lines

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from the branch
  `calummoore/element-inspection-mockups-m16-a9kk`: a problem that its
  orchestrator found while that branch added 7 lines to the file.
- **Location:** `examples/basic/README.md:151-235`, the section "The design
  catalogue"; `examples/basic/design-library/README.md`;
  `tests/markdown_links.test.ts:23-31`, the files that the link test reads;
  and `examples/basic/mokly.config.json:4-12`, the roots of the example
  catalogue.
- **Reason:** The file passed 300 lines before the branch that found it, and
  a split needs a home for the moved section that the Markdown link test
  reads and that the example catalogue does not list as a document.

- **Source:** Implementation.
- **Category:** Repository rule.
- **Terms:**
  - **Example catalogue:** the Mokly catalogue under `examples/basic`, built
    from its roots `specs` and `src/components`. It holds the example's
    screens and the design mockups of Mokly's own viewer under
    `specs/design/`.
  - **Link test:** `tests/markdown_links.test.ts`, which resolves each local
    link and anchor of the Markdown files that it reads.
- **Background:**
  - The shared always-on rules target about 200 lines for a file and split
    a file that passes 300. No gate checks the length of a README.
  - `examples/basic/README.md` has 327 lines on `origin/main` at `807aaedcc`
    and on the primary branch `calummoore/json-data-views-mm0d` at
    `8deeac0cd`. The branch `calummoore/element-inspection-mockups-m16-a9kk`
    added 7 lines to its section "The design catalogue", on the Browse and
    Layers folders, so the file has 334 lines at that branch's commit
    `bb430c1b7`.
  - The section "The design catalogue", lines 151-235, has 85 lines. It
    describes Mokly's own design mockups: the layout of `specs/design/`, the
    Canvas viewer family, the design stylesheets, the design tests and their
    fixtures, and the contracts that own the designs. The other sections
    describe the example consumer itself, its configuration, and its
    commands.
  - The link test reads `AGENTS.md`, every Markdown file under `docs/` and
    `plans/`, every file named `README.md`, and every Markdown file under
    the cloud license paths (`tests/markdown_links.test.ts:23-31`).
  - The example catalogue lists every Markdown file under a root as a
    document, and a folder's `README.md` or `index.md` as the folder's page
    (`docs/guides/authoring/pages.md:43`). For example,
    `examples/basic/specs/design/library/canvas-parts.md` is the catalogue
    document `design/library/canvas-parts`. A new page under `specs/` adds a
    catalogue entry, and with it changes to the design fixtures under
    `tests/fixtures/`.
  - `examples/basic/design-library/README.md` has 91 lines. It sits outside
    the roots, the link test reads it, and it describes the stylesheets of
    the design library components. The section links it for the order of
    those stylesheets.
- **Problem:** `examples/basic/README.md` has 334 lines, past the split
  limit of 300.
- **Impact if no action:** Each branch that changes the design mockups grows
  the file further, and readers of the example consumer page through the
  design catalogue's details first.
- **Root question:** Where does the description of the design catalogue live,
  so that the example README stays under 300 lines and the link test still
  checks every moved link?
- **Options:**
  - **A.** Move the section into `examples/basic/design-library/README.md`
    after its own text, and retitle that README for the design catalogue
    and its stylesheets. The example README keeps the heading "The design
    catalogue" with a short link to the moved text. The example README then
    has about 253 lines, and the other about 179. Effort: Small.
  - **B.** Move the section into a new page under `docs/development/`, such
    as `docs/development/example-design-catalogue.md`, and link it from the
    example README and from `docs/development/README.md`. The text then
    sits away from the code that it describes. Effort: Small.
  - **C.** Move the section into a topic page beside the README, such as
    `examples/basic/design-catalogue.md`, and add that page to the files
    that the link test reads. Adding files to a check is stricter
    validation, so the user approves it. Effort: Small.
  - **D.** Keep the section, but move its mechanics, such as how
    `artboardStates()` makes saved variants and where each Canvas part
    lives, into the doc comments of the files that it names. The section
    keeps its rules, its entry points, and its contract links. Effort:
    Medium.
- **Left out:**
  - A page under `specs/`, such as `examples/basic/specs/design/README.md`,
    because the catalogue then lists it as a document.
  - `examples/basic/notes.md`, which already holds notes on the design
    catalogue, because the link test does not read it, and the example's
    screens name it as their related doc (`examples/basic/specs/catalogue.tsx:19-21`).
  - Another section, such as "The Team area" with 68 lines, because those
    sections describe the example consumer that the README is for.
  - A reflow of the section's ragged lines, because it saves a few lines
    and leaves the file past 300.
- **Wider fix:** None here.
  [changed-files-have-no-length-check.md](changed-files-have-no-length-check.md)
  holds the length check for changed Markdown files outside
  `docs/protocol/`. That check is a new gate, so it waits for the user.
- **Previous examples:** On 2026-12-03 the same branch split
  `examples/basic/specs/design/library/README.md`, then 402 lines, by moving
  its Canvas parts into `examples/basic/specs/design/library/canvas-parts.md`.
  [mockups-readme-passes-300-lines.md](mockups-readme-passes-300-lines.md)
  records a README of the same class.
- **Related:**
  - [changed-files-have-no-length-check.md](changed-files-have-no-length-check.md):
    the shared wider fix. This item is a current case of its class.
  - [crate-topic-pages-skip-link-check.md](crate-topic-pages-skip-link-check.md):
    the same gap of the link test for topic pages beside a README. Option C
    here waits for the same answer.
  - Three items cite lines of the section that A, B, and C move, so the
    move changes their line references:
    [docs-deny-package-canvas-parts.md](docs-deny-package-canvas-parts.md)
    cites `examples/basic/README.md:189-194`,
    [canvas-inventory-after-storybook-stories.md](canvas-inventory-after-storybook-stories.md)
    cites `:173-174` and its option C removes those totals, and
    [removal-branch-action-row-target.md](removal-branch-action-row-target.md)
    recounts `:173-174` in its option B.
- **Recommendation:** A. It keeps the text in a README beside the design
  stylesheets, which the link test reads, and it adds no catalogue entry
  and no check.
- **Action:** fix after merge, apply A, because the file passed 300 lines
  before the branch that found it.
