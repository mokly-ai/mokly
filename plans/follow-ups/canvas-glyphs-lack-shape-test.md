# No test checks the canvas glyph shapes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 55. It is the wider fix D of the finding check. D is blocked,
  because it adds a test for the class. It also holds the problem that the
  check found outside the scope: no test checks the 18 older canvas glyphs.
- **Location:**
  - `packages/ui/src/icons/canvas-icons.tsx:14`, `CanvasIconName`, and
    `:39`, `STROKES`, the 22 canvas glyphs.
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
  - `CanvasIcon` draws a glyph by its name. `CanvasIconName` lists 22 names:
    `branch`, `changes`, `chevron`, `close`, `component`, `dark`, `desktop`,
    `document`, `external`, `fit`, `follow`, `frame`, `go-to`, `grip`,
    `highlight`, `inspect`, `layers`, `light`, `mobile`, `retry`, `zoom-in`,
    and `zoom-out`. `STROKES` maps each name to its strokes.
  - The base branch `calummoore/mokly-storybook-integration` had 18 of these
    names. On 2026-11-28 track G added `external` for the Storybook link. On
    2026-12-04 the live presence branch added `follow`, `go-to` and `retry`,
    for its Go to and Follow controls and the retry of a reconnect.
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
    with 20 names. Four glyphs come from `CanvasIcon`:
    - `external`, through `ExternalLink`.
    - `branch`, through `CatalogueNavigation`.
    - `chevron` and `document`, through the file cards of
      `ComparisonEvidence`, at
      `packages/ui/src/comparison-evidence/file-card.tsx:90` and `:125`. The
      design screens render `ComparisonEvidence` at
      `examples/basic/specs/design/canvas/components/parts/changes.tsx:78` and
      `examples/basic/specs/design/canvas/evidence/parts/inspect.tsx:41`.
  - So a broken package glyph does not show in most mockups.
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
  - **E.** Give each of the 22 glyphs an expected drawing that does not come
    from the code under test, as the branch did for `external`. It also
    catches a wrong shape. Cost: 22 expected drawings to keep, and each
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
- **Related:** `plans/follow-ups/design-canvas-parts-copy-package-parts.md`:
  the same cause. Its options B, C and D replace `CanvasGlyph` with
  `CanvasIcon` in the design mockups. A broken package glyph then shows in the
  mockups too, and a shape test here covers the glyphs that they draw.
- **Recommendation:** D. One small table test covers every glyph, and its
  type makes each new glyph join the table. E best protects the shapes, at a
  higher cost of upkeep.
- **Action:** ask the user, because D adds a test for the class, which the
  shared skills list as a blocked option.
