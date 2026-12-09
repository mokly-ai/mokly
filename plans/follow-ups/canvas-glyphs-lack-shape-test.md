# No test checks the canvas glyph shapes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 55. It is the wider fix D of the finding check. D is blocked,
  because it adds a test for the class. It also holds the problem that the
  check found outside the scope: no test checks the 18 older canvas glyphs.
- **Location:**
  - `packages/ui/src/icons/canvas-icons.tsx:16`, `CanvasIconName`, and
    `:45`, `STROKES`, the 26 canvas glyphs.
  - `packages/ui/tests/icons.test.tsx`, the glyph tests of the 24-unit icon
    set: the test of every glyph at line 130, the workspace icon test at
    lines 145-158, which D copies, and the shape check of `external` at line 160.
  - `examples/basic/specs/design/library/canvas/glyphs.tsx:4-28`,
    `CanvasGlyphName`, the design library's own copy of the Canvas glyphs.
- **Reason:** A test for the class waits for the user, and the branch that
  found it fixed only the `external` glyph.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Canvas glyph:** One of the 16-unit icons that `CanvasIcon` in
    `packages/ui/src/icons/canvas-icons.tsx` draws for the Canvas screens.
  - **Test for the class:** A test that catches every case of a defect class.
    The `decisions-and-findings` skill of the shared skills lists such a
    test as a blocked option, so its choice waits for the user.
- **Background:**
  - `CanvasIcon` draws a glyph by its name. `CanvasIconName` lists 26 names:
    `branch`, `browse`, `changes`, `chevron`, `close`, `component`, `dark`,
    `desktop`, `document`, `element`, `external`, `fit`, `follow`, `frame`,
    `go-to`, `grip`, `highlight`, `inspect`, `layers`, `light`, `mobile`,
    `retry`, `screen`, `slot`, `zoom-in`, and `zoom-out`. `STROKES` maps each
    name to its strokes.
  - The base branch `calummoore/mokly-storybook-integration` had 18 of these
    names. On 2026-11-28 track G added `external` for the Storybook link.
    On 2026-12-04 the live presence branch added `follow`, `go-to` and
    `retry`, for its Go to and Follow controls and the retry of a reconnect.
    Commit `795c4743b` of 2026-12-08, which added the Browse tab, added
    `browse`. On 2026-12-08 the branch
    `calummoore/element-inspection-element-selection-ui-2bh9`, which shows the
    element selection on the canvas, added `element` and `screen`, the glyphs
    of what a selection names. On 2026-12-09 Milestone 19 of
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) added `slot`, the dashed box of a slot row
    of the Layers tree.
  - `packages/ui/src/icons/icons.tsx:15` exports `CanvasIcon` and
    `CanvasIconName` from the icons entry of `@mokly/ui`.
  - `packages/ui/tests/icons.test.tsx` checks the 24-unit icons:
    - The test "every glyph is decorative, has its default size, and takes a
      size" checks that each glyph draws at least one element.
    - The test "each workspace icon draws its own shape in the 18px frame"
      checks that no two workspace icons give the same inner markup.
  - Component tests render canvas glyphs inside their components, for
    example `CanvasZoomPill` in `packages/ui/tests/canvas-zoom-pill.test.tsx`.
    No test checks the shape of a canvas glyph other than `external`.
  - The review of 2026-11-28 found that the test of the external link built
    its expected icon with `CanvasIcon` itself. So an empty `external` glyph
    passed the test and the browser spec.
  - On 2026-11-28 the branch added a shape check of the `external` glyph to
    the icon tests. Its expected arrow and box do not come from the code
    under test.
  - The design mockups draw most glyphs from their own copy,
    `CanvasGlyph` in `examples/basic/specs/design/library/canvas/glyphs.tsx`,
    with 24 names. Eight come from `CanvasIcon`, through the package
    components that the mockups render: `external` through `ExternalLink`,
    `branch` through `CatalogueNavigation`, `chevron` and `document` through
    the file cards of `ComparisonEvidence`
    (`packages/ui/src/comparison-evidence/file-card.tsx:90` and `:125`),
    `close` through the sheets of `ShellLayout`
    (`packages/ui/src/floating-panel/floating-panel.tsx:51`), and
    `component`, `element`, and `slot` through the rows of `LayersTree`
    (`packages/ui/src/layers-tree/layer-row.tsx:86`), which the mockups'
    Layers part renders since Milestone 19 of the element inspection work. So a broken
    package glyph does not show in most mockups.
- **Problem:** No test fails when a canvas glyph other than `external` draws
  nothing, or draws the same shape as another glyph.
- **Impact if no action:** A broken or swapped glyph can remove a visible cue
  from a Canvas control while the tests pass. Examples are a zoom control
  and the kind of a frame.
- **Root question:** How do the tests catch a canvas glyph that draws
  nothing, or that draws the shape of another glyph?
- **Options:** The letters follow the options of the finding check on the
  source branch. The branch applied B to the `external` glyph. A is under
  **Left out**.
  - **C.** Add a cropped image of the glyphs to a browser spec. It also
    checks the visible result of the styles. Cost: a new screenshot baseline
    flow, and a browser image to keep. Effort: Medium.
  - **D.** Add one table test beside the glyph checks in
    `packages/ui/tests/icons.test.tsx`. Effort: Small.
    - The table names every `CanvasIconName`. A type such as
      `satisfies Record<CanvasIconName, true>` makes a new glyph fail the
      typecheck until the table names it.
    - Each glyph renders one `svg` with at least one drawn element.
    - No two glyphs give the same inner markup, as the workspace icon test
      checks.
    - It catches an empty or a repeated glyph, not a wrong shape.
  - **E.** Give each of the 26 glyphs an expected drawing that does not come
    from the code under test, as the branch did for `external`. It also
    catches a wrong shape. Cost: 26 expected drawings to keep, and each
    glyph edit then changes two places. Effort: Medium.
- **Left out:**
  - A, an expected drawing in the link test only. B already puts the shape
    check with the icon, at the lowest level that fails.
  - A glyph type that cannot be empty, such as a non-empty list of shapes.
    It does not catch two glyphs with the same shape.
  - Change nothing. An empty or a repeated glyph then passes the tests.
- **Wider fix:** D. It is a detection fix. No structural fix catches both an
  empty glyph and a repeated one.
- **Previous examples:**
  - The test "each workspace icon draws its own shape in the 18px frame" in
    `packages/ui/tests/icons.test.tsx` checks the same class for the three
    workspace icons.
  - The review of 2026-11-28 found that the external link test accepted an
    empty `external` glyph.
  - Three tests that the branch
    `calummoore/element-inspection-element-selection-ui-2bh9` added on
    2026-12-08 build their expected glyph with `CanvasIcon` too:
    `packages/ui/tests/inspect-element.test.tsx:17-22`,
    `packages/ui/tests/canvas-selection.test.tsx:21-26`, and
    `packages/ui/tests/selection-pill.test.tsx:42-43`. So an empty `element`,
    `screen`, or `component` glyph passes them.
- **Related:**
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: the same
    cause. Its options B, C and D replace `CanvasGlyph` with `CanvasIcon` in
    the design mockups. A broken package glyph then shows in the mockups too,
    and a shape test here covers the glyphs that they draw.
  - `plans/follow-ups/docs-deny-package-canvas-parts.md`: the same glyph copy of the design library. Its option E makes the mockups draw the strokes of `CanvasIcon`, which changes the claim of **Background** that most mockups draw their own copy. Neither answer depends on the other.
- **Recommendation:** D. One small table test covers every glyph, and its
  type makes each new glyph join the table. E best protects the shapes, at a
  higher cost of upkeep.
- **Action:** ask the user, because D adds a test for the class, which the
  shared skills list as a blocked option.
