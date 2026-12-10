# An Inspect copy can lose its Selection section

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-layers-mark-check-m32-ie6u`, review round 1.
  It is the wider fix that the branch split off its finding 1.
- **Location:**
  - `tests/helpers/design_layers_marks.ts:144-165`, `inspectCopies`, which
    finds the copies, and `:184-189`, where `layersMarkViolations` looks for
    the Selection section by its `aria-label` and skips a copy without one.
  - `examples/basic/specs/design/canvas/parts/inspect_layers.tsx:105-118`,
    `InspectBody`, the only part that writes `cv-ins-details`.
  - The four components that draw the Selection section:
    `InspectSelection` at
    `examples/basic/specs/design/canvas/parts/inspect.tsx:249-261`, which
    draws it through `InspectSection` at `:57-83`, `InspectSelected` at
    `examples/basic/specs/design/canvas/parts/inspect_selection.tsx:50` and
    `InspectFrameSelected` at `:111`, and `InspectElementSelected` at
    `examples/basic/specs/design/canvas/parts/inspect_element.tsx:74`.
  - `SelectionSection` at
    `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:81-108`,
    which picks one of three of these components for a screen's Inspect, and
    its call at `:206`.
  - The two `sectionClass` functions:
    `examples/basic/specs/design/canvas/parts/inspect.tsx:49-51` and
    `examples/basic/specs/design/canvas/parts/inspect_selection.tsx:38-40`.
  - The eight calls of `InspectBody`:
    `examples/basic/specs/design/canvas/props/parts/inspect.tsx:60`,
    `examples/basic/specs/design/canvas/parts/set_inspect.tsx:39` and `:100`,
    `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:189`,
    `examples/basic/specs/design/canvas/outcomes/parts/invoice_inspect.tsx:111`,
    `examples/basic/specs/design/canvas/stories/parts/inspect.tsx:88`,
    `examples/basic/specs/design/canvas/components/parts/inspect_states.tsx:60`,
    and
    `examples/basic/specs/design/canvas/components/parts/inspect_default.tsx:95`.
- **Reason:** The fix changes the mockup source of the example, and the
  branch that found the gap changed only tests and plans.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Inspect copy:** one drawing of the Inspect tab in a design document:
    the element with the class `cv-layers`, which holds the Layers tree, and,
    as its next sibling element, the details of Inspect, the element with the
    class `cv-ins-details`. Since Milestone 19 of the element inspection plan
    (2026-12-09), the design part `inspector/layers-tree` renders the
    `@mokly/ui` tree, a `section.mbk-layers`, inside its wrapper
    `div.cv-layers`.
  - **Selection section:** the section of the details with
    `aria-label="Selection"`. It shows the hint, a selected instance, a
    selected element, or a selected frame of a variant set.
  - **Marked row:** a row of the Layers tree, with the class `mbk-layer`,
    that has the attribute `data-layer-marked`.
  - **Mark check:** `layersMarkViolations` in
    `tests/helpers/design_layers_marks.ts`. The test "a selection opens and
    marks its own row in the Layers tree, whatever its kind" of
    `tests/design_catalogue.test.ts` runs it over one Serve of the example.
- **Background:**
  - On 2026-12-06 Cal approved one test for the class: in every Inspect copy
    of the design catalogue that draws the Layers tree and the Selection
    section, the tree marks exactly one row when the section shows a
    selected instance or element. It marks no row when the section shows the
    hint or a selected frame of a variant set. The mark check builds that
    rule.
  - On 2026-12-07 the mark check read 284 Inspect copies in 866 design
    documents: 114 hint, 54 selected instance, 22 selected element, and 94
    selected frame. The static build held 306 Layers trees. The 22 trees of
    the library samples under `design/library/inspector/layers-tree` have no
    details beside them, so `inspectCopies` drops them. Each of the 284
    copies holds exactly one Selection section, as the first child of its
    details.
  - The mark check finds the Selection section only by
    `aria-label="Selection"`. The section has no class of its own, because
    every section of the panel has `cv-sec`. A copy whose details hold no
    such section is outside Cal's rule, so the check skips it with no
    failure. No copy reaches that skip today.
  - The mark check fails once for each of the four kinds that no copy of the
    whole catalogue shows. So a change that removes the section from every
    copy fails the check.
  - The review of 2026-12-08 found that the comment of the check gave a
    library sample as an example of a skipped copy, which is false. The
    branch applied its direct fix: the comment and the design call of the
    plan now say that a tree without details is no copy, and that the check
    skips a copy without a Selection section.
  - `InspectBody` takes the details as free `children`. Seven of its eight
    callers pass one of the four section components as their first child.
    The eighth, `ScreenInspectBody` in `inspect_screen.tsx`, passes the local
    `SelectionSection`, which picks `InspectElementSelected`,
    `InspectSelection`, or `InspectSelected`.
  - `InspectSelection` draws its section through `InspectSection`, the
    shared part that writes a titled `<section>` with `aria-label` set to
    its title, and a `cv-sec-head` with the title and an optional count. The
    other three components write `<section aria-label="Selection">` and their
    `cv-sec-head` themselves, because their head holds a chip and a count,
    not the title.
  - Two functions give the class of the section, `cv-sec` with `cv-initial`
    when the details open scrolled to it: `sectionClass` in `inspect.tsx`,
    which `InspectSection` uses, and `sectionClass` in
    `inspect_selection.tsx`, which the other three use.
  - `InspectSelection` and `InspectSelected` can draw a note,
    `ElementDetailsNote`, directly below the head of the Selection section.
    `InspectSelection` draws it while the frame's element details load,
    above the hint. `InspectSelected` draws it while they load or when they
    are not available.
- **Problem:** One Inspect copy can leave the mark check alone, and the
  check then reports nothing. Two checks of the helper let a copy leave:
  `inspectCopies` drops a Layers tree whose `cv-layers` element has no
  details as its next sibling element, and `layersMarkViolations` skips a copy whose details hold no
  Selection section. Two reviews proved it in memory on the `selection` copy
  of `design/canvas/layers/element/index.desktop.html`, a document that
  holds a `selection` copy and a `cleared` copy. A removed mark failed the
  check, but two changes made it pass:
  - The copy loses its Selection section, for example when its
    `aria-label` changes. Review round 1 of 2026-12-08 proved this: a
    removed mark with a renamed Selection label passed, through the skip in
    `layersMarkViolations`.
  - The copy loses the class `cv-ins-details` of its details. The copy
    then has no details beside its tree, so `inspectCopies` drops it as no
    copy. Review round 2 of 2026-12-08 proved this: a removed mark with a
    renamed `cv-ins-details` class passed.
  - `InspectBody` already writes `cv-ins-details` in every copy that it
    builds (`examples/basic/specs/design/canvas/parts/inspect_layers.tsx:115`),
    and no other code writes it. A rename there changes every copy, and the
    check of the four kinds already fails. So only a copy that `InspectBody`
    does not build can lose the class alone.
  - A caller can also break the pairing through the free `layers` prop of
    `InspectBody`. An element that it draws after the Layers tree, or a
    wrapper around its `cv-layers` element, stands between the tree and the details, so
    `inspectCopies` drops the copy. No caller does so today.
  - To repeat the proof:
    1. Build the example with the mockup check command of `AGENTS.md`:
       `npm run build`, then
       `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
    2. Parse each `design/**/index.*.html` under
       `.context/example/static/mokly-generated/` with parse5 into views
       with `path`, `route`, and `document`, as `ServedView` of
       `tests/helpers/served_design.ts` holds them.
    3. Change the `selection` copy of
       `design/canvas/layers/element/index.desktop.html` in memory: remove
       the `data-layer-marked` of its marked row, and rename its
       Selection label or its `cv-ins-details` class.
    4. Call `layersMarkViolations` with the views. It returns no violation.
- **Impact if no action:** A later mockup change can drop or rename the
  Selection section of some copies, and their Layers marks then leave Cal's
  rule without a failing test. A copy that is not built through
  `InspectBody`, or a caller that puts an element after the tree, can also
  lose its details beside the tree with no failing test.
- **Root question:** Which Layers trees may the mark check leave out, and
  how do we find out when a real Inspect copy leaves it?
- **Options:** The letters follow the options of the review finding. The
  branch applied A, the reworded comment and design call, so A is not
  repeated here.
  - **B.** Make a copy mean one thing in the helper. `inspectCopies` returns
    only the trees whose details hold a Selection section, and the skip in
    `layersMarkViolations` goes. The behaviour stays the same, so the gap
    stays. Effort: Small.
  - **C.** Report each copy whose details hold no Selection section as a
    violation. This closes the gap of the lost section in the test. It can
    also report each Layers tree outside `design/library/` that has no
    details beside it, which closes the gap of the lost class. It adds a
    rejection that Cal's answer of 2026-12-06 does not state, so it needs
    the user. Effort: Small.
  - **D.** Make one part own the Selection section of every Inspect copy.
    Effort: Medium.
    - One shared wrapper writes `<section aria-label="Selection">`, its
      class, and its `cv-sec-head`. Its input is the content of the head,
      such as the title or a chip and a count, an optional note, the body,
      and whether the details open scrolled to the section.
    - `InspectBody` gets a required `selection` prop that takes the input of
      the wrapper, not a free `ReactNode`, which can be `null`. `InspectBody`
      calls the wrapper and draws the section first in the details, where all
      284 copies draw it today. So a copy cannot lose its section.
    - The wrapper keeps the order of today: the head, then the note, then
      the body.
    - The four section components return the input of the wrapper.
      `SelectionSection` returns the input of the one that it picks.
    - The wrapper can grow out of `InspectSection`, which already writes a
      titled section and its head. One of the two `sectionClass` functions
      then goes.
    - A rename of the label then changes every copy, so the check of the
      four kinds fails.
    - `InspectBody` takes the props of `InspectLayers` in place of the free
      `layers` prop, and it draws the Layers tree itself, directly before
      the details. So no caller can put an element between the two.
    - D does not change the lost class. `InspectBody` keeps the class in
      every copy that it builds, as it does today. A copy written by hand
      outside `InspectBody` still escapes both checks: the drop of a tree
      without details in `inspectCopies`, and the skip of a copy without a
      Selection section in `layersMarkViolations`.
    - The generated markup stays the same. The job needs a one-time diff of
      the strict build before and after, and the mockup check, but no new
      test.
    - Cost: the eight calls of `InspectBody`, the four components, and
      `SelectionSection` in the mockup source. Each call changes its
      `layers` and `selection` props. D adds no rejection.
- **Left out:**
  - Change nothing after A. The silent gap then stays.
  - A marker attribute on each Inspect copy, which the check reads. A new
    drawing without the marker still escapes the check, and the current
    search by shape finds more copies.
  - A diagnostic line for each skipped copy. Nobody reads the diagnostics of
    a passing run. Also, `tests/design_catalogue.test.ts` has 297 lines, and
    the file-length gate fails it above 300.
  - One shared report of skipped inputs for every design check. For this
    check, C gives the same protection at a lower cost.
  - A unit test of the helper on a parsed snippet. A test helper gets its
    tests only through the tests that use it.
- **Wider fix:** D. It is a structural fix: only `InspectBody` writes
  `cv-ins-details`, so one owner of the Layers tree, the details, and the
  Selection section removes the wrong case for every copy that it builds.
  C is the detection fallback, and it needs the user. Only C also catches a
  copy that `InspectBody` does not build.
- **Previous examples:**
  `plans/follow-ups/design-stop-check-skips-focusable-anchors.md` records
  another design check that skips one kind of element with no message.
- **Related:**
  - [right-panel-tabs-share-one-scroller.md](./right-panel-tabs-share-one-scroller.md): the same Inspect body and its Selection section, which share one scroller with the other tab bodies. Neither answer depends on the other.
  - `plans/follow-ups/design-helpers-copy-html-reads.md`: the same helper,
    through B and C here only. B and C change
    `tests/helpers/design_layers_marks.ts`, and D here changes only the
    mockup source. Option D of that item gives the test that finds the
    Selection section one shared owner. That shared lookup must keep the
    skip that B and D here keep, or the violation of C here if the user
    chooses C. The options do not conflict, and neither answer waits for the
    other.
  - `plans/follow-ups/phone-frame-pick-keeps-old-panel.md`: the same part.
    Its option A rebuilds the cleared copy that `ScreenInspect` draws
    through `InspectBody` at
    `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:124-157`,
    and it adds copies for each picked frame of a variant set. D here
    changes the props of `InspectBody`, so each rebuilt or added copy passes
    its Selection section through the new `selection` prop. Neither answer
    depends on the other.
  - `plans/follow-ups/design-panels-scroll-only-in-chromium.md`: the same
    details and the same Selection section. Its recommended B changes the
    scroll region of `.cv-ins-details`
    (`examples/basic/design-canvas-sections.css:57-64`), for example to a
    reversed column that opens at its end. A reversed column shows the
    Selection section last, not first, where D here draws it. The branch
    that comes second keeps the order that the other one sets. Neither
    answer depends on the other.
  - The loading note of element details stands directly below the head of
    the Selection section, and above the hint, under Cal's answer A of
    2026-12-04 to
    [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md).
    Milestone 19 of the element inspection plan built the last part of that
    answer on 2026-12-09 and deleted the item. The wrapper of D here must
    keep that order.
  - `plans/follow-ups/design-catalogue-test-at-line-cap.md`: the same test
    file. **Left out** here uses the cap of that file as one reason against
    a diagnostic line. Room from that item does not bring the line back,
    because nobody reads the diagnostics of a passing run.
- **Recommendation:** D. It removes the lost section and an element
  between the tree and the details for every copy that `InspectBody`
  builds, keeps the generated markup, and needs no decision from the user.
  It does not close the gap of a copy that `InspectBody` does not build.
  Each new caller of `InspectBody` adds work to D, so the fix costs more
  while it waits. C best protects the codebase against a copy outside
  `InspectBody`, but it needs the user.
- **Action:** fix after merge, apply D, because it changes the mockup source
  of the example, which the branch that found the gap did not change.
