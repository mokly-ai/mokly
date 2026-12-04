# No test checks the canvas glyph shapes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 55. It is the wider fix D of the finding check. D is blocked,
  because it adds a test for the class. It also holds the problem that the
  check found outside the scope: no test checks the 18 older canvas glyphs.
- **Location:**
  - `packages/ui/src/icons/canvas-icons.tsx:13`, `CanvasIconName`, and
    `:35`, `STROKES`, the 19 canvas glyphs.
  - `packages/ui/tests/icons.test.tsx`, the glyph tests of the 24-unit icon
    set.
  - `examples/basic/specs/design/library/canvas/glyphs.tsx`, the design
    library's own copy of the Canvas glyphs.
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
  - `CanvasIcon` draws a glyph by its name. `CanvasIconName` lists 19 names:
    `branch`, `changes`, `chevron`, `close`, `component`, `dark`, `desktop`,
    `document`, `external`, `fit`, `frame`, `grip`, `highlight`, `inspect`,
    `layers`, `light`, `mobile`, `zoom-in`, and `zoom-out`. `STROKES` maps
    each name to its strokes.
  - The base branch `calummoore/mokly-storybook-integration` had the other 18
    names. On 2026-11-28 track G added `external` for the Storybook link.
  - `packages/ui/src/icons/icons.tsx:15` exports `CanvasIcon` and
    `CanvasIconName` from the icons entry of `@mokly/ui`.
  - `packages/ui/tests/icons.test.tsx` checks the 24-unit icons:
    - The test "every glyph is decorative, has its default size, and takes a
      size" checks that each glyph draws at least one element.
    - The test "each workspace icon draws its own shape in the 18px frame"
      checks that no two workspace icons give the same inner markup.
  - Component tests render canvas glyphs inside their components, for
    example `CanvasZoomPill` in `packages/ui/tests/canvas-zoom-pill.test.tsx`.
    No test checks the shape of a canvas glyph.
  - The review of 2026-11-28 found that the test of the external link built
    its expected icon with `CanvasIcon` itself. So an empty `external` glyph
    passed the test and the browser spec.
  - On 2026-11-28 the branch added a shape check of the `external` glyph to
    the icon tests. Its expected arrow and box do not come from the code
    under test.
  - The design mockups draw most glyphs from their own copy,
    `CanvasGlyph` in `examples/basic/specs/design/library/canvas/glyphs.tsx`,
    with 20 names. Only `external`, through `ExternalLink`, and `branch`,
    through `CatalogueNavigation`, come from `CanvasIcon`. So a broken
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
  - **E.** Give each of the 19 glyphs an expected drawing that does not come
    from the code under test, as the branch did for `external`. It also
    catches a wrong shape. Cost: 19 expected drawings to keep, and each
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
- **Recommendation:** D. One small table test covers every glyph, and its
  type makes each new glyph join the table. E best protects the shapes, at a
  higher cost of upkeep.
- **Action:** ask the user, because D adds a test for the class, which the
  shared skills list as a blocked option.
