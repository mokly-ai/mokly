# Paired props draw without package styles

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1,
  outside the scope of finding 4.
- **Location:**
  - `examples/basic/design-canvas-components.css:111-140`, the rules with which
    the component mockups draw the paired props of the evidence.
  - `packages/ui/src/comparison-evidence/comparison-evidence.tsx:172-183`, the
    markup of the paired prop values, and `:196-204`, the same markup for the
    changed saved props.
  - `packages/ui/src/comparison-evidence/comparison-evidence.css`, the package
    sheet of the evidence, which has no rule for this markup.
  - `packages/viewer/src/shell/workspace_evidence.tsx:82`, where the viewer
    passes the paired prop values, and
    `packages/viewer/src/shell/workspace_props.tsx:36`, `propText`, which
    writes each value.
- **Reason:** The markup and the mockup rules are on `origin/main`, outside the
  diff of the branch whose review found the gap.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Paired props:** The props of one component instance before and after a
    change, which the comparison evidence shows. A screen that changes the
    props that it gives an instance has them.
  - **Comparison evidence:** The comparison details of an entry, which
    `ComparisonEvidence` of `@mokly/ui` draws in the right panel of the
    viewer.
- **Background:**
  - For each pair, `ComparisonEvidence` draws an `h3` that names the
    instance. Then it draws a `p` with `Before`, a `pre` with the earlier
    props, a `p` with `Current`, and a `pre` with the current props. The
    changed saved props of a variant use the same markup under the heading
    `Saved props changed`.
  - `propText` writes the whole props object of an instance on one line, such
    as `{"label": "View details", "tone": "primary"}`.
  - `docs/protocol/mokly-component-workspace-design.md:151-153` says that a
    prop row names its instance and shows the Before and Current values, as
    `design/canvas/components/affected/direct` draws them.
  - That mockup draws each instance heading at weight 560, and the Before and
    Current labels in the quiet label type. It draws each `pre` in the Canvas
    mono on the code fill. Its `pre` blocks set `white-space: pre-wrap` and
    `overflow-wrap: anywhere`, so they wrap in the narrow panel.
  - The rules of the mockup fill each block with `--cv-hover`, which only
    `examples/basic/design-canvas.css:16` declares, as 5% of `--cv-text` in
    `--cv-surface`. That mix gives `#f3f3f3` in light and `#262629` in dark.
    The package token `--chrome-hover` has the same two values in
    `packages/ui/src/theme/theme.css`.
  - The component mockups load `comparison-evidence.css` through the import
    at the top of `examples/basic/design-canvas-changes.css`. A package rule
    then reaches them too.
  - No rule under `packages/ui/src` styles a `pre` of the evidence. Mokly
    Cloud styles every `pre` of its pages in `docs/mockups/styles/base.css:128`,
    which `packages/app/scripts/sync-styles.mjs` copies into the app. So the
    cloud viewer wraps them, but with the cloud's own look.
  - The right panel is 312px wide, and 284px below a window width of 73.75rem.
- **Problem:** In Serve and in the static build, each `pre` of the paired props
  keeps the browser's defaults. So it does not wrap, and a props line wider
  than the panel runs past its edge. Its labels and its block also differ from
  the approved design.
- **Screenshot:** None, because no browser ran when the branch recorded this
  item. A picture would box a Current block of the paired props in the
  viewer's Changes tab. Its line runs past the edge of the panel.
- **Impact if no action:** The reader must scroll the panel sideways to read a
  changed prop, which is the fact that the pair exists to show.
- **Root question:** How does the viewer draw the paired props as the approved
  design draws them, with each value wrapping in the narrow panel?
- **Options:**
  - **A.** Move the paired-props rules of `design-canvas-components.css:111-140`
    into `comparison-evidence.css`, as rules of the evidence itself. Effort:
    Small.
    - Use `--chrome-hover` in place of `--cv-hover`. Its value is the same, so
      the fill of the mockups does not change.
    - Keep each moved rule at least as heavy as the host rules that it meets.
      The heading rules of `changes-panel.css` and of
      `examples/basic/design-canvas-changes.css` weigh two classes and one
      element, and they set the weight of every `h3` of the evidence. Or do A
      in one change with C of
      `plans/follow-ups/evidence-type-in-package-sheet.md`, which moves those
      host rules into the package sheet.
    - Delete the rules from the component mockups' sheet. Compare
      `design/canvas/components/affected/direct` before and after the change.
    - The changed saved props take the same rules, because they use the same
      markup.
    - Add a check that a long props line wraps inside the panel. Two browser
      helpers already read these blocks:
      - `expectSavedProps` at `tests/browser/branch_point_ui.ts:127`, whose
        locator at `:140` reads the saved props pair in the viewer. The spec
        `tests/browser/branch_point_comparison_ui.spec.ts` runs it.
      - `tests/browser/component_evidence_cases.ts:130`, which reads the paired
        props of `design/canvas/components/affected/direct`. The spec
        `tests/browser/component_evidence.spec.ts` runs it.
    - The mockup sheet changes, so run the mockup check of `AGENTS.md`:
      `npm run build`, then
      `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
      Then smoke-test the changed pages through `npm run dev`.
  - **B.** Copy the rules into the Changes tab's sheet,
    `packages/ui/src/changes-panel/changes-panel.css`. Cost: the mockups keep
    a second copy, and each other placement of the evidence, such as the Browse tab,
    keeps the defaults. Effort: Small.
  - **C.** A package component for one pair, which draws the heading, the
    labels, and the two blocks, with its own stylesheet. The paired prop
    values and the changed saved props both use it. Cost: a new component, its
    test, and its README entry, for markup that has two uses. Effort: Medium.
- **Left out:**
  - Change nothing. It fails the goal, because the blocks do not wrap.
  - Cut a long line with an ellipsis. It hides the changed value that the pair
    exists to show.
  - Show each prop on its own line. It changes the words of the evidence, and
    a long value still needs the wrap.
- **Wider fix:** A, with `plans/follow-ups/evidence-type-in-package-sheet.md`.
  The package sheet then gives the evidence every part of its type in every
  placement, so no part depends on a host sheet.
- **Previous examples:** The heading and the sentences of the evidence get
  their type only from the Changes tab's sheet, so the evidence in the
  viewer's Browse tab lacks it. `plans/follow-ups/evidence-type-in-package-sheet.md`
  records that case.
- **Related:**
  - `plans/follow-ups/canvas-side-by-side-pair-rules.md`: the same
    `design-canvas-components.css`. A here deletes lines 111-140, which moves
    the compact picker rules that that item cites at lines 167-188 and
    266-280. The item that lands second updates its line pointers. The two
    fixes do not conflict.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: a shared fix. Its
    option C moves the type of the evidence into `comparison-evidence.css`,
    and A here moves the type of the paired props there. Do them in one
    change, or do A first.
  - `plans/follow-ups/unmarked-lists-lose-list-role.md`: the same
    `comparison-evidence.css`. Its option D moves the marker rule of the
    Compared frames list out of the sheet, and A here adds rules to it. They
    do not conflict.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same
    `comparison-evidence.css`. Its option C moves the part rule out of the
    sheet, and A here adds rules to it. They do not conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same
    `comparison-evidence.css`. That item deletes the clipping rule of the
    count label from the sheet, and A here adds rules to it. They do not
    conflict.
  - `plans/follow-ups/evidence-cards-keep-state-across-pages.md`: the same
    `ComparisonEvidence` and its host in `workspace_evidence.tsx`. Its option
    C adds a prop to the component and to each host, beside the paired props
    at `workspace_evidence.tsx:82`. Update the line pointers of **Location**
    after that change. They do not conflict.
  - [props-order-lives-in-two-fields.md](./props-order-lives-in-two-fields.md): a weak link, the same file at other lines. This item cites `propText` at `packages/viewer/src/shell/workspace_props.tsx:36`, and option B of that item changes the reads of `controls` at lines 64 and 82. Neither item waits for the other.
- **Recommendation:** A. The sheet that every placement loads then draws the
  pairs as the approved design does, and the mockups keep their look.
- **Action:** fix after merge, apply A, because the markup and the mockup
  rules are on `origin/main`, outside the diff of the branch that found the
  gap.
