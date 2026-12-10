# The mockups keep their own Inspect split

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`, Milestone 19 of the
  element inspection plan: the design call of its `ui implementor` that the
  mockups' split stays their own markup.
- **Location:** `examples/basic/specs/design/canvas/parts/inspect_layers.tsx:100-118`
  (`InspectBody`), `examples/basic/design-canvas-sections.css:20-65` (the
  rules of `.cv-float-body`, `.cv-ins`, `.cv-layers`, `--cv-layers-share`, and
  `.cv-ins-details`), `examples/basic/design-library/inspector/layers-tree.css:6-13`
  (the `.cv-layers` wrapper rule),
  `examples/basic/specs/design/library/inspector/layers-tree.view.tsx:105-117`
  (the wrapper `div.cv-layers` and its `--cv-layers-share` style),
  `examples/basic/specs/design/library/canvas-parts.md:65-67` (the text on the
  wrapper), `tests/helpers/design_layers_marks.ts:120` and `:154`,
  `tests/browser/component_workspace_cases.ts:123` and `:125`, and the 18
  cases with `"within": "cv-layers"` in `tests/fixtures/design/expectations.json`.
- **Reason:** The files of the mockups' Inspect body were outside the scope
  of the session that moved the Layers tree into `@mokly/ui`, and the change
  replaces mockup markup that the merge brings to `origin/main`.

- **Terms:**
  - **Inspect split:** Inspect's body in the right panel. The Layers tree
    stands at the top, a separator under it splits the height, and the
    details (Selection, Props, and Usage) scroll apart below it.
  - **Design part:** a shared component of the example's design library under
    `examples/basic/specs/design/library`, which the design mockups compose.
- **Background:** Milestone 19 of the element inspection plan added the
  subpath `@mokly/ui/layers-tree` on 2026-12-09, in commit `3ec8e868f`. It
  exports `LayersTree` and `InspectSplit`
  (`packages/ui/src/layers-tree/inspect-split.tsx:11-31`). The shipped shell
  renders Inspect as `InspectSplit`, with the tree in its `layers` prop and
  the details as its children. `InspectSplit` takes no share. The share goes
  to `LayersTree` as `separator.share`, a fraction from 0 to 1. The split's
  styles are in `packages/ui/src/layers-tree/layers-tree.css`: the classes
  `mbk-inspect-split` and `mbk-inspect-details`, the share property
  `--mbk-layers-share`, the rule at lines 254-257 that lets a parent with the
  class `mbk-reset` give the split its height, and the compact rule that
  hides the separator and caps the tree at 40% below 56.25rem. The design
  part `inspector/layers-tree` now renders the package `LayersTree`, and its
  share is an integer percent from 20 to 80. The Canvas mockups still build
  the split from their own markup: `InspectBody` renders the tree and a
  `div.cv-ins-details`, and `design-canvas-sections.css` caps the tree's
  wrapper `.cv-layers` at `--cv-layers-share` (40% by default) and scrolls
  the details. `.cv-ins` wraps the body of every panel tab
  (`examples/basic/specs/design/canvas/parts/panel.tsx:112`), and its rules
  at `design-canvas-sections.css:27-38` make Inspect's tab fill the panel's
  body. The cleared copy of a selection uses `.cv-ins-copy`
  (`design-canvas-sections.css:45-55` and
  `examples/basic/design-canvas-compact.css:141-152`).
  `examples/basic/specs/design/library/README.md:5-16` says that a part that
  `@mokly/ui` provides renders the package component, and exempts the eleven
  other Canvas viewer parts.
- **Problem:** The mockups keep a second implementation of Inspect's split,
  though the package provides it. The mockups' split can drift from the
  shipped one, for example in the compact cap or the details' scroll.
- **Impact if no action:** A later change of the shipped split does not show
  in the mockups, and the design catalogue then draws a split that the
  product does not have.
- **Root question:** How do the Canvas mockups draw Inspect's split now that
  `@mokly/ui` provides it?
- **Options:**
  - **A.** Make `InspectBody` render `InspectSplit`, with the design part's
    tree as `layers`. The view passes its share to `LayersTree` as
    `separator.share`, divided by 100. Keep or replace the rules of
    `design-canvas-sections.css:27-38`, so that Inspect's tab still fills the
    panel's body, for example with the class `mbk-reset` on the tab body.
    Delete the cap at lines 40-43, the `.cv-ins-details` rule at lines 57-64,
    and the `.cv-layers` wrapper of the design part with its rule. Move the
    locators that read `.cv-layers` or `.cv-ins-details` to the package
    classes: the two test helpers, `component_workspace_cases.ts`, and the 18
    cases of `expectations.json`, which otherwise fail with
    "{route}: no cv-layers container". Correct
    `examples/basic/specs/design/library/canvas-parts.md:65-67`. The
    `.cv-ins-copy` rules must keep working. Effort: Medium.
  - **B.** Keep the mockups' split, and record it in the library README as an
    exception, with its reason. Effort: Small.
- **Left out:** None. The split has one shipped form, so the only question is
  whether the mockups render it.
- **Wider fix:** The option C of
  `plans/follow-ups/docs-deny-package-canvas-parts.md`, which makes every
  Canvas viewer part that the package provides render the package component.
- **Previous examples:** The design part `inspector/layers-tree` moved from
  its own markup to the package `LayersTree` in commit `3ec8e868f` of
  2026-12-09.
- **Related:**
  - `plans/follow-ups/inspect-split-draws-outside-its-bounds.md`: the bounds of the shipped split, which A here brings to the mockups.
  - `plans/follow-ups/scroll-thumb-theme-role.md`: the thumb of the mockups' `.cv-ins-details`, which A here deletes with its rule.
  - `plans/follow-ups/docs-deny-package-canvas-parts.md`: the same class of
    problem for eleven other Canvas viewer parts. An answer there sets the
    answer here.
  - `plans/follow-ups/inspect-body-owns-selection-section.md`: the same
    `InspectBody` and the same test helper.
  - `plans/follow-ups/design-panels-scroll-only-in-chromium.md`: its option B
    changes `.cv-ins-details`, which A here deletes.
  - `plans/follow-ups/phone-frame-pick-keeps-old-panel.md`: it rebuilds the
    cleared copies around `InspectBody`.
  - `plans/follow-ups/canvas-mockup-contrast-and-overlap.md`: it names a
    line of the `.cv-ins-details` rule that A here deletes.
  - `plans/follow-ups/right-panel-tabs-share-one-scroller.md`: the shipped
    split's scroll, which A brings to the mockups.
  - `plans/follow-ups/ui-design-package-import.md`: the form of the
    repository-path imports of `@mokly/ui` that A adds.
- **Recommendation:** A. One implementation of the split cannot drift, and
  the design components contract asks for the package component.
- **Action:** decide after merge, because A replaces mockup markup and test
  locators that the merge brings to `origin/main`, and the same question for
  the other Canvas viewer parts already waits for the user in
  `plans/follow-ups/docs-deny-package-canvas-parts.md`.
