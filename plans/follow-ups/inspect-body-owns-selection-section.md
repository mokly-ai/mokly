# An Inspect copy can lose its Selection section

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-layers-mark-check-m32-ie6u`, review round 1.
  It is the wider fix that the branch split off its finding 1.
- **Location:**
  - `tests/helpers/design_layers_marks.ts:134-155`, `inspectCopies`, which
    finds the copies, and `:174-179`, where `layersMarkViolations` looks for
    the Selection section by its `aria-label` and skips a copy without one.
  - `examples/basic/specs/design/canvas/parts/inspect_layers.tsx:105-118`,
    `InspectBody`, the only part that writes `cv-ins-details`.
  - The four components that draw the Selection section:
    `InspectSelection` at
    `examples/basic/specs/design/canvas/parts/inspect.tsx:232-244`, which
    draws it through `InspectSection` at `:53-79`, `InspectSelected` at
    `examples/basic/specs/design/canvas/parts/inspect_selection.tsx:50` and
    `InspectFrameSelected` at `:111`, and `InspectElementSelected` at
    `examples/basic/specs/design/canvas/parts/inspect_element.tsx:74`.
  - `SelectionSection` at
    `examples/basic/specs/design/canvas/parts/inspect_screen.tsx:81-108`,
    which picks one of three of these components for a screen's Inspect, and
    its call at `:206`.
  - The two `sectionClass` functions:
    `examples/basic/specs/design/canvas/parts/inspect.tsx:45-47` and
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
  - **Inspect copy:** one drawing of the Inspect tab in a design document: a
    Layers tree and, as its next sibling element, the details of Inspect,
    the element with the class `cv-ins-details`.
  - **Selection section:** the section of the details with
    `aria-label="Selection"`. It shows the hint, a selected instance, a
    selected element, or a selected frame of a variant set.
  - **Marked row:** a row of the Layers tree with
    `data-cv-state="selected"`.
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
- **Problem:** One Inspect copy can lose its Selection section alone, for
  example when its `aria-label` changes, and the mark check then reports
  nothing. The review proved it in memory on the static build: in the copy
  of `design/canvas/layers/element/index.desktop.html`, a removed mark
  failed the check, but a removed mark with a renamed Selection label
  passed.
- **Impact if no action:** A later mockup change can drop or rename the
  Selection section of some copies. Their Layers marks then leave Cal's rule
  without a failing test.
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
    violation. This closes the gap in the test. It adds a rejection that
    Cal's answer of 2026-12-06 does not state, so it needs the user. Effort:
    Small.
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
    - The generated markup stays the same. The job needs a one-time diff of
      the strict build before and after, and the mockup check, but no new
      test.
    - Cost: the eight calls of `InspectBody`, the four components, and
      `SelectionSection` in the mockup source. D adds no rejection.
- **Left out:**
  - Change nothing after A. The silent gap then stays.
  - A marker attribute on each Inspect copy, which the check reads. A new
    drawing without the marker still escapes the check, and the current
    search by shape finds more copies.
  - A diagnostic line for each skipped copy. Nobody reads the diagnostics of
    a passing run. Also, `tests/design_catalogue.test.ts` has 299 lines, and
    the file-length gate fails it above 300.
  - One shared report of skipped inputs for every design check. For this
    check, C gives the same protection at a lower cost.
  - A unit test of the helper on a parsed snippet. A test helper gets its
    tests only through the tests that use it.
- **Wider fix:** D. It is a structural fix: only `InspectBody` writes
  `cv-ins-details`, so one owner of the Selection section removes the wrong
  case. C is the detection fallback, and it needs the user.
- **Previous examples:**
  `plans/follow-ups/design-stop-check-skips-focusable-anchors.md` records
  another design check that skips one kind of element with no message.
- **Related:**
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
  - `plans/follow-ups/inspect-first-click-before-map.md`: the same note.
    That item draws the loading note of element details directly below the
    head of the Selection section, and above the hint. The wrapper of D here
    must keep that order. Neither answer depends on the other.
  - `plans/follow-ups/design-catalogue-test-at-line-cap.md`: the same test
    file. **Left out** here uses the cap of that file as one reason against
    a diagnostic line. Room from that item does not bring the line back,
    because nobody reads the diagnostics of a passing run.
- **Recommendation:** D. It removes the gap for every copy at its source,
  keeps the generated markup, and needs no decision from the user. Each new
  caller of `InspectBody` adds work to D, so the fix costs more while it
  waits.
- **Action:** fix after merge, apply D, because it changes the mockup source
  of the example, which the branch that found the gap did not change.
