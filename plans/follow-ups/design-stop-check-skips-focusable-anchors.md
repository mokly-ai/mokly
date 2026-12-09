# The keyboard-stop check skips focusable anchors

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-29, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 2. The UI
  review listed it outside the review scope.
- **Location:**
  - `tests/helpers/design_rules.ts:110`, `keyboardStopViolations`, and `:121`
    to `:126`, the `tabindex` branch that skips every `a` element.
  - `tests/helpers/design_accessibility.ts:66`, `focusStop`, whose line 70
    counts an `a` element as a focus stop only when it has an `href`.
  - `tests/helpers/design_rules.ts:87` and `:90`, where `linkViolations` uses
    `focusStop`.
  - `tests/design_catalogue.test.ts:237`, the test "no design keyboard stop
    opens nothing".
  - `tests/design_link_rule.test.ts:16`, the test "design views reject
    unmarked external hrefs", which builds its catalogue from a parsed
    snippet.
  - `docs/protocol/mokly-design-links.md:48` to line 52, the rules on keyboard
    stops and native controls.
- **Reason:** The gap is in a design check that the branch did not change, and
  no design screen has such an anchor today.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Design screen:** A screen entry under `design/` of the example catalogue
    in `examples/basic`. It depicts a state of the product.
  - **Picture:** A drawn control without a destination, such as an `a`
    element without `href`. The static form of `ExternalLink` is one.
  - **Keyboard stop:** An element that the Tab key reaches. An `a` element is
    one when it has an `href`, or when a `tabindex` other than `-1` makes it
    focusable.
  - **Link:** An `a` element with an `href`.
- **Background:**
  - `docs/protocol/mokly-design-links.md:48` to line 50 says that no design
    link sits inside another focus stop or holds one. A depicted control
    without a destination has no `href`, no mock-link marker, and no
    misleading keyboard stop.
  - Lines 51 and 52 of the same page allow native controls. A native
    control, such as the frame picker or a Frames filter toggle, operates in
    place without navigation.
  - The Canvas screens draw such native controls: the frame `select` at
    `examples/basic/specs/design/canvas/parts/stage.tsx:90`, the `summary` of
    a fold at `examples/basic/specs/design/canvas/parts/inspect.tsx:108`, and
    the Props inputs of
    `examples/basic/specs/design/canvas/parts/component_props.tsx:86`.
  - `docs/protocol/mokly-component-design-inventory.md#storybook-stories` and
    `docs/protocol/mokly-design-component-library.md:129-131` say that the static
    `Open in Storybook` link opens nothing and adds no keyboard stop.
  - `keyboardStopViolations` checks each served design screen. The test at
    `tests/design_catalogue.test.ts:237` runs it over one Serve of the example.
  - It reports each enabled `button`. Its second branch reports each element with a
    `tabindex` other than `-1`, but only when the element is not an `a`. So it
    skips each `a` element, also one without `href`.
  - `focusStop` has the same gap. Its line 70 returns whether an `a` element
    has an `href`, before line 74 counts a `tabindex`. So `linkViolations`
    also misses such an anchor in its rule that a design link neither sits
    inside a focus stop nor holds one.
  - `linkViolations` allows an unmarked `a` element without `href` in a design
    view, at `tests/helpers/design_rules.ts:33` and `:64`.
  - No design screen has such an anchor today. In
    `examples/basic/specs/design`, `examples/basic/design-library`, and
    `packages/ui/src`, only three elements set `tabIndex={0}`, and none is an
    anchor. They are the slider at
    `packages/ui/src/swipe-divider/swipe-divider.tsx:156`, the separator at
    `packages/ui/src/catalogue-navigation/navigation-resize.tsx:138`, and the
    Layers separator at `packages/ui/src/layers-tree/layers-separator.tsx:245`.
  - The test at `tests/design_link_rule.test.ts:16` builds a
    `ServedCatalogue` from a parsed snippet, with no Serve, so a regression
    case can do the same. That file has 57 lines, so a second hand-made
    catalogue fits beside it, and it needs no shared builder or file of its
    own. `tests/design_catalogue.test.ts` has 297 lines, and the repository
    gate caps a changed TypeScript file at 300 lines.
- **Problem:** The keyboard-stop check skips each `a` element. An anchor
  without `href` that `tabindex="0"` makes focusable is a keyboard stop that
  opens nothing, and the check passes it. `focusStop` also counts it as no
  stop.
- **Impact if no action:** A design screen can add a picture that the Tab key
  reaches and that opens nothing. The design checks then pass against the
  design links contract.
- **Root question:** How do the design checks find each keyboard stop that
  opens nothing, also an anchor without `href`?
- **Options:**
  - **A.** In `keyboardStopViolations`, skip an `a` element in the `tabindex`
    branch only when it has an `href`. Add a regression case with
    `<a tabindex="0">` in a hand-made catalogue. Cost: `focusStop` keeps its
    gap. Effort: Small.
  - **B.** Give both checks one definition of a link. Effort: Small.
    - Add one function for a link, an `a` element with an `href`, to
      `tests/helpers/design_accessibility.ts`.
    - `focusStop` counts an `a` element as a stop when it is a link, or when
      its `tabindex` is not `-1`.
    - The `tabindex` branch of `keyboardStopViolations` skips only a link. An
      `a` element without `href` whose `tabindex` is not `-1` is then a
      violation.
    - Keep every other rule of the two checks. An enabled native control
      without a `tabindex`, such as the frame `select`, stays allowed.
    - Add the regression case of A, and one case of a design link that holds
      such an anchor.
    - Cost: a new export in a test helper. The design links contract already
      states the rule, so B adds none.
  - **C.** Press Tab through each served design screen in a browser. Check
    that each stop is a link, the variants toggle, or a native control that
    operates in place. It also finds a stop that the markup does not show.
    Cost: a browser run over every design screen in both viewports, and a new
    check in the gate, which needs the user. Effort: Medium.
- **Left out:**
  - A lint of the mockup sources that rejects `tabIndex` on an anchor without
    `href`. It misses the markup that a package component renders, and the
    check of the served documents sees both.
  - Report each element that `focusStop` counts, except a link and the
    variants toggle. It also rejects the native controls that the design
    links contract allows.
  - Change nothing. The check then keeps passing a stop that opens nothing.
- **Wider fix:** B. One definition of a link serves both design checks, so a
  later check cannot repeat the gap.
- **Previous examples:** None found.
- **Related:**
  - `plans/follow-ups/props-edit-attempt-records.md`: the same check. Its
    option C draws the Try again action of a Props alert as a picture, which
    must not be a keyboard stop. B here also catches such a picture when it is
    an anchor with a `tabindex`. The two items do not conflict.
  - `plans/follow-ups/canvas-narrow-desktop-dock-links.md`: the same rule of
    `docs/protocol/mokly-design-links.md`. Its option D draws the controls of
    the dock as pictures in a desktop render. B here then checks that such a
    picture takes no keyboard stop. They do not conflict.
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: the same
    check. Its options C and D make the design swipe divider render the
    package `SwipeDivider`, whose grip at `swipe-divider.tsx:156` takes
    `tabIndex={0}`. Its option B keeps the design divider. The `tabindex`
    branch of `keyboardStopViolations` then reports that grip on the Swipe
    screen, so C and D need a grip without a tab stop. They do not conflict.
  - `plans/follow-ups/design-helpers-copy-html-reads.md`: the same files.
    Its option C moves `withAncestors` out of
    `tests/helpers/design_accessibility.ts` into `tests/helpers/html.ts`, and
    the private `hasClass` of `tests/helpers/design_rules.ts` to a shared
    one. B here adds a function for a link to the accessibility helper and
    changes `keyboardStopViolations`. The changes touch different functions
    and do not conflict.
  - `plans/follow-ups/design-catalogue-test-at-line-cap.md`: the same test
    file. `tests/design_catalogue.test.ts` has 297 of its 300 lines. B here
    changes an existing check, and its regression case goes in
    `tests/design_link_rule.test.ts`, so it needs no room there. The two
    items do not conflict.
- **Recommendation:** B. It closes the gap in both checks at the effort of A,
  and it keeps the native controls that the contract allows.
- **Action:** fix after merge, apply B, because the check is outside the diff
  of the branch, and no design screen has such an anchor today.
