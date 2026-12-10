# Path chip and card parts wrap by separate rules

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1,
  finding 3. It is the wider fix C that the branch split off. It also holds
  the problem of the path chip that the finding check found outside the scope.
  On 2026-12-04 review round 2, finding 8, added the selector-row mode of C,
  the wider fix of that finding. On 2026-12-08 the branch
  `calummoore/element-inspection-element-selection-ui-2bh9`, review round 1,
  finding 1, added the Selection source line, a third place with its own copy
  of the part rule.
- **Location:**
  - `packages/ui/src/metadata-row/metadata-row.tsx:109`, `MetadataPath`, the
    path chip of the Path row. It puts each segment in a `.mbk-path-part` span,
    with a `<wbr>` after each `/`. Its comment at lines 105-108 says that a
    path never wraps inside a segment.
  - `packages/ui/src/metadata-row/metadata-row.css:56-65`, the rules
    `.mbk-path` and `.mbk-path-part`, with `white-space: nowrap` at line 64.
  - `packages/ui/src/inspect-panel/inspect-panel.css:135`,
    `.mbk-inspect .mbk-code`, the wrap rule of a code chip in the panel.
  - `packages/ui/src/comparison-evidence/file-card.tsx:22`, `Parts`, which
    draws the parts of a file's folder and of a selector, and
    `packages/ui/src/comparison-evidence/wrap-parts.ts`, which splits them.
  - `.mbk-evidence-part`, the part rule of the card, at
    `packages/ui/src/comparison-evidence/comparison-evidence.css:149`.
  - `packages/ui/src/inspect-selection/selection-parts.tsx:84`,
    `sourcePathParts`, which splits the path of the Selection source line with
    `pathParts`, and `:96`, `SourceLine`, which draws each part in a
    `.mbk-inspect-source-part` span.
  - `.mbk-inspect-source-part`, the copy of the card's part rule for the
    source line, at `packages/ui/src/inspect-selection/inspect-selection.css:97`.
  - The rule `.mbk-evidence-selectors code > .mbk-evidence-part:first-child`
    at `packages/ui/src/comparison-evidence/comparison-evidence.css:225`, which makes the first part of a selector
    inline text.
  - `docs/design/specs/canvas/parts/inspect.tsx:24`, `WrappingPath`,
    the copy of the path chip parts in the Canvas mockups, and `.cv-path-part`
    at `docs/design/design-canvas-inspect.css:285`. Its seven call sites,
    under `docs/design/specs/canvas/`: `parts/inspect.tsx:182` and
    `:187`, `parts/inspect_entries.tsx:55` and `:146`,
    `parts/inspect_selection.tsx:99` and `parts/inspect_element.tsx:61`, the
    Selection source line of the mockups, and
    `outcomes/parts/invoice_inspect.tsx:62`.
  - The path chip tests, which check markup only:
    `packages/ui/tests/inspect-panel.test.tsx:277` and
    `packages/viewer/tests/nav_rows_render.test.tsx:65`.
  - `tests/browser/comparison_evidence_wrap.spec.ts`, the bare-page browser
    test of the card, and its entry
    `tests/browser/comparison_evidence_wrap_entry.tsx`.
  - `tests/browser/inspect_source_wrap.spec.ts:103`, the bare-page browser
    test of the source line in the 312px and the 284px panel, and its entry
    `tests/browser/inspect_source_wrap_entry.tsx`.
  - The other files that name `.mbk-evidence-part`:
    `tests/helpers/evidence_card_markup.ts:38`,
    `packages/ui/tests/evidence-card-fixture.tsx:19`, and
    `tests/browser/comparison_evidence_wrap.spec.ts:33`.
  - The other files that name `.mbk-inspect-source-part`:
    `tests/browser/inspect_source_wrap.spec.ts:32`,
    `packages/ui/tests/inspect-selection.test.tsx:78`, and
    `packages/ui/tests/inspect-element.test.tsx:158`.
  - `tests/browser/shell_styles_page.ts`, `renderWithShellStyles`, the harness
    of the bare-page browser tests.
  - `packages/ui/README.md:238-240`, the sentence of `MetadataPath`, and
    `:893-895`, the file entry of `wrap-parts.ts`.
- **Reason:** The wider fix changes `MetadataPath`, which is outside the diff
  of the branch that found it and outside the scope of its task.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Part:** The text between two places where a line may break. It is a
    folder name with its `/`, or a piece of a selector, such as `:hover`.
  - **Path chip:** The mono code chip of the Path row in the Details rows of
    the entry's head. `MetadataPath` draws it, and each folder segment is a breadcrumb.
  - **File card:** One file of the comparison evidence. Its header shows the
    file's name over its folder, and its body lists the selectors of each
    outcome.
  - **Bare-page browser test:** A Playwright spec that renders `@mokly/ui`
    components on a page whose only styles are the built shell stylesheet,
    through `renderWithShellStyles`.
- **Background:**
  - `docs/protocol/mokly-css-evidence-shell.md:55-57` sets the wrap rule of
    the card. A folder wraps only after a `/`. A selector wraps only before
    `.`, `:`, `[`, `>`, `~` or `+`, or after `(` or a space. Text between two
    break points that alone is wider than the line wraps where it must.
  - The card draws each part of a folder as an inline block with
    `max-width: 100%` and `overflow-wrap: anywhere`. It draws each part of a
    selector after the first in the same way. So a line breaks between two
    parts, and inside a part only when the part alone is wider than the line.
  - Each selector row of the card has a hanging indent, which shows the lines
    of one selector. The first part of a selector is inline text, so the
    row's indent sets every wrapped line, also of an oversized first part.
    The part rule's `overflow-wrap: anywhere` still wraps that part inside
    the card.
  - The branch made the first part inline text on 2026-12-04, after its
    second review round. Before, the first part was an inline block, which
    reset the indent. So the wrapped lines of an oversized first part started
    under its first line.
  - With the inline first part, a first part wraps when it is wider than the
    line of its row:
    - About 34 mono characters, 236px, in the Changes tab of the 312px panel.
    - About 33.6 characters, 232px, in the Browse tab of the 312px panel.
    - About 30 characters, 208px, in the 284px panel.
  - `.mbk-inspect-variant-changed-text`, 33 characters or 227.7px, now wraps
    only in the 284px panel, or when a scrollbar takes width from the panel.
    The old inline block wrapped above 225.65px, about 32.7 characters, in
    the 312px panel, and above 197.65px, about 28.6, in the 284px panel.
  - `docs/protocol/mokly-shell-design.md:132` says that paths render as
    monospace chips that may wrap after each `/`.
  - `MetadataPath` puts each segment in a span with `white-space: nowrap`, and
    a `<wbr>` after its `/`.
  - The Selection section of Inspect ends with a source line, such as
    `Action at src/components/toolbar/toolbar.mokly.tsx:27`. Since
    2026-12-08 it draws each folder with its `/` as a part, and the file name
    with its line number as the last part. Its class
    `.mbk-inspect-source-part` copies the card's part rule:
    `display: inline-block`, `max-width: 100%`, `text-indent: 0`,
    `overflow-wrap: anywhere`, and `vertical-align: top`. It took its own
    class so that the Selection sheet does not depend on the card's sheet.
  - So the package holds three copies of the rule that a line breaks only
    between parts, each with its own markup and its own stylesheet: the card,
    the path chip, and the source line. The Canvas mockups hold a fourth copy
    for the path chip, in `WrappingPath`. The mockups also draw their
    Selection source line with `WrappingPath`, with `.cv-path-part` and
    `white-space: nowrap`, so the mockup source line follows the rule of the
    path chip, not the part rule of `SourceLine`.
  - The card's rule had only DOM tests, which cannot see a line break. On
    2026-12-04 the branch added `tests/browser/comparison_evidence_wrap.spec.ts`.
    It renders an open card in the 312px Changes tab, with long folders, a
    long file name, and long selectors. It checks that each part that fits
    stays on one line, and that text breaks only between parts. It also checks
    that an oversized part wraps inside the card. The path chip still has only
    markup tests.
  - The right panel is 312px wide, and 284px below a window width of
    73.75rem, at `packages/ui/src/floating-panel/floating-panel.css:64` and
    `:102`. A value of a Details row then has about 190px.
  - The bare page does not load the Geist font files, so a browser test must
    leave wide margins in its widths.
- **Problem:** A path segment wider than the chip cannot wrap, because
  `.mbk-path-part` sets `white-space: nowrap`. So a long folder or entry name
  runs past the edge of the chip, by the CSS rules, and no test measures it.
  The card, the chip, and the source line follow three copies of one rule,
  so a fix of one copy does not reach the others.
- **Screenshot:** None, because no browser ran when the branch recorded this
  item. A picture would box the Path row of the head where a folder name wider
  than the chip runs past the chip's edge.
- **Impact if no action:** A long folder or entry name runs past the chip and
  can run past the panel edge. A later change of one copy of the rule can
  break it without a failed test.
- **Root question:** How does each path and selector stay readable in full in
  the narrow panel, with lines that break only between its parts?
- **Options:** The letters follow the options of the finding and of its
  finding check. The branch applied B. A and B are under **Left out**.
  - **C.** One shared `@mokly/ui` parts component with its own stylesheet.
    Effort: Medium.
    - Move the part markup and the part rule into it. The card's folder and
      selectors and `MetadataPath` use it. A segment of the path chip keeps
      its breadcrumb link or button inside its part.
    - Give it a selector-row mode for the selector rows of the card. In that
      mode the first part is inline text, as the branch's fix of 2026-12-04
      makes it. The row's hanging indent then sets every wrapped line. Keep
      the check at `tests/browser/comparison_evidence_wrap.spec.ts:141-152`
      that each wrapped line of a selector starts right of its first line.
    - A segment wider than the chip then wraps inside the chip. Update the
      comment of `MetadataPath`, which says that a path never wraps inside a
      segment.
    - Move the Selection source line to the component: `SourceLine` draws its
      parts with it, and `.mbk-inspect-source-part` goes. Update the three
      files that name that class. `SourceLine` stays in
      `selection-parts.tsx`, so the entry of `InspectSelection` at
      `packages/ui/README.md:817-821`, which names the source line of
      `selection-parts.tsx`, stays true and does not change. Keep the checks of
      `tests/browser/inspect_source_wrap.spec.ts`: each folder and file name
      stays whole, a name with a hyphen does not break at the hyphen, and a
      name wider than the line wraps inside the panel, at 312px and 284px.
    - Make `WrappingPath` of the Canvas mockups render the same component, as
      `AGENTS.md` asks for a shared component that `@mokly/ui` provides. Its
      seven call sites in **Location** then draw the new parts, the
      Selection source line of the mockups included.
      Delete `.cv-path-part` and the copied chip rule at
      `docs/design/design-canvas-inspect.css:280`, `.cv-ins .mbk-code`.
    - Give the component one bare-page browser test of both halves of the
      rule, with long inputs at a fixed narrow width. A part moves whole to
      the next line, and a part wider than the line wraps inside the box.
      Grow `tests/browser/comparison_evidence_wrap.spec.ts` with a path chip,
      or move its card case to the new test.
    - Update each file that names `.mbk-evidence-part` when the class changes:
      `tests/helpers/evidence_card_markup.ts:38`,
      `packages/ui/tests/evidence-card-fixture.tsx:19`, and
      `tests/browser/comparison_evidence_wrap.spec.ts:33`.
    - Update the sentence of `MetadataPath` at `packages/ui/README.md:238-240`.
      Add the entry of the new component to the file entries of the evidence
      at lines 819-834.
    - Import the new component sheet in each sheet that loads the parts:
      - `packages/ui/src/styles.css`, which sets the cascade order. It loads
        `metadata-row.css` at line 16, `inspect-selection.css`, which holds
        the copy of the part rule for the source line, at line 19, and
        `comparison-evidence.css` at line 25 of the same list. Place the new
        sheet so that each rule of these sheets that restyles a part, such
        as the first-part rule of the selector rows, still wins.
      - `docs/design/design-canvas-changes.css:9`, beside the import of the
        evidence sheet.
      - `docs/design/design-library/inspector/metadata-row.css:5`, beside
        the import of the metadata row sheet.
    - The Canvas mockups change, and the design library imports
      `metadata-row.css`. So run the mockup check of `AGENTS.md`:
      `npm run build`, then
      `npm run mockups:check`.
      Then smoke-test the changed pages through `npm run mockups:serve`.
    - Cost: a new package component with its stylesheet. It also changes two
      components and the Selection source line, three importing sheets, the
      Canvas mockups, and the six test files that name the two part classes.
      The path chip also changes on screen: a segment wider than the chip then
      wraps inside it.
  - **D.** Fix the path chip alone. Give `.mbk-path-part` the card's part rule:
    an inline block with `max-width: 100%` and `overflow-wrap: anywhere`, in
    place of `white-space: nowrap`. Add a bare-page browser test of the chip,
    and update the comment of `MetadataPath`. The design library imports
    `metadata-row.css`, so D needs the mockup check too. Cost: the copies
    of the rule in the card and the source line stay, and the Canvas mockups
    keep their own copy. Effort: Small.
- **Left out:**
  - A, a browser case in an existing evidence spec with long inputs. The
    branch applied B, a bare-page test of the card, in its place.
  - B, which the branch applied on 2026-12-04 as
    `tests/browser/comparison_evidence_wrap.spec.ts`. It tests the card only.
  - Let the whole chip wrap anywhere. It breaks the rule of
    `docs/protocol/mokly-shell-design.md:132`, because a name that fits on
    the next line would break in the middle.
  - A check of the CSS declarations, or more checks of the spans. Neither can
    show where a line breaks.
  - A screenshot baseline. The repository keeps none, and a baseline fails on
    unrelated visual changes. Line positions check the rule itself.
  - A long-text state in the Canvas mockups. A state that exists only to hold
    test data needs a new approved state in the Canvas inventory.
- **Wider fix:** C. One component then holds the markup and the rule of each
  text that wraps only between parts, and one browser test covers it.
- **Previous examples:**
  - The card's wrap rule had only DOM tests until the branch that found this
    item added `tests/browser/comparison_evidence_wrap.spec.ts` on 2026-12-04.
  - On 2026-12-04 review round 2 of the same branch found that the first part
    of a selector reset the hanging indent of its row. The branch made that
    part inline text, a third case that a shared component must keep.
  - Commit `6995b84b7` of 2026-11-20 checked line breaks in the viewer through
    rendered text positions, at `tests/browser/viewer_layout.spec.ts:260`.
- **Related:**
  - `plans/follow-ups/inspect-long-words-overflow.md`: the same overflow in
    the panel, and the same `metadata-row.css`. Its option D wraps each long
    word of the panel by default, but it keeps the path chip rules. So after D,
    a path segment wider than the chip still runs past its edge, which C or D
    here fixes. They do not conflict.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same list of
    selectors in `file-card.tsx`. D of that item can change the component that
    draws the list, and C here changes the parts inside each item. They do not
    conflict.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: the same
    `comparison-evidence.css`. C of that item moves the type of the evidence
    into the sheet, and C here moves the part rule out of it. They do not
    conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same
    `file-card.tsx` and `comparison-evidence.css`. That item changes the class
    of the count label in `StyleCount`, and C here moves `Parts` and the part
    rule out. They do not conflict.
  - `plans/follow-ups/evidence-paired-props-unstyled.md`: the same
    `comparison-evidence.css`. That item adds the rules of the paired props to
    the sheet, and C here moves the part rule out of it. They do not conflict.
  - `plans/follow-ups/evidence-cards-keep-state-across-pages.md`: the same
    `file-card.tsx`. Its option E changes the disclosure of `FileCard`, and C
    here moves `Parts` out of the file. They do not conflict.
  - `plans/follow-ups/evidence-cards-share-state-across-a-variant-set.md`: the
    same `file-card.tsx`. Its option C changes the disclosure of `FileCard`,
    and C here moves `Parts` out of the file. They do not conflict.
  - [design-copies-of-package-parts.md](./design-copies-of-package-parts.md):
    the same code and the same kind of fix. Its option B replaces the copied
    Inspect parts of the Canvas mockups with the package parts, and one of
    its steps asks whether the design Path row becomes `MetadataPath`. C here makes
    `WrappingPath` render the shared parts component. The branch that lands
    second keeps the Path row on the package parts. Neither item waits for
    the other.
  - `plans/follow-ups/bounded-host-text-part.md`: the same class. Its option
    B gives `@mokly/ui` one bounded text part for a name or a place beside a
    fixed control. The component of C here can use that part, or stand beside
    it. They do not conflict.
  - `plans/follow-ups/canvas-component-heads-details-rows.md`: the same
    mockup code. Its recommended option C draws the Details rows of the
    design heads with one package component, which replaces `WrappingPath`
    in the Path row, and C here changes `WrappingPath` too. Make the two
    changes agree on the Path row. Neither item waits for the other.
  - `plans/follow-ups/ui-design-package-import.md`: the same imports. That
    item decides the form of the design imports of `@mokly/ui`, and C here
    adds repository-path imports of the new sheet to
    `docs/design/design-canvas-changes.css` and
    `docs/design/design-library/inspector/metadata-row.css`. Use the form
    that item settles. Neither item waits for the other.
- **Recommendation:** C. One component and one browser test then hold both
  halves of the rule for the card, the path chip, the source line, and the
  mockups.
- **Action:** fix after merge, apply C, because C changes `MetadataPath`,
  outside the diff and the task scope of the branch that found it.
