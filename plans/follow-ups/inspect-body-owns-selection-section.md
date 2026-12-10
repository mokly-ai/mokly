# An Inspect copy can lose its Selection section

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-layers-mark-check-m32-ie6u`, review round 1.
  It is the wider fix that the branch split off its finding 1.
- **Location:**
  - `docs/design/specs/canvas/parts/inspect_layers.tsx:105-118`,
    `InspectBody`, the only part that writes `cv-ins-details`.
  - The four components that draw the Selection section:
    `InspectSelection` at
    `docs/design/specs/canvas/parts/inspect.tsx:249-261`, which
    draws it through `InspectSection` at `:57-83`, `InspectSelected` at
    `docs/design/specs/canvas/parts/inspect_selection.tsx:50` and
    `InspectFrameSelected` at `:111`, and `InspectElementSelected` at
    `docs/design/specs/canvas/parts/inspect_element.tsx:74`.
  - `SelectionSection` at
    `docs/design/specs/canvas/parts/inspect_screen.tsx:81-108`,
    which picks one of three of these components for a screen's Inspect, and
    its call at `:206`.
  - The two `sectionClass` functions:
    `docs/design/specs/canvas/parts/inspect.tsx:49-51` and
    `docs/design/specs/canvas/parts/inspect_selection.tsx:38-40`.
  - The eight calls of `InspectBody`:
    `docs/design/specs/canvas/props/parts/inspect.tsx:60`,
    `docs/design/specs/canvas/parts/set_inspect.tsx:39` and `:100`,
    `docs/design/specs/canvas/parts/inspect_screen.tsx:189`,
    `docs/design/specs/canvas/outcomes/parts/invoice_inspect.tsx:111`,
    `docs/design/specs/canvas/stories/parts/inspect.tsx:88`,
    `docs/design/specs/canvas/components/parts/inspect_states.tsx:60`,
    and
    `docs/design/specs/canvas/components/parts/inspect_default.tsx:95`.
- **Reason:** The fix changes the mockup source under `docs/design/specs`, and the
  branch that found the gap changed only tests and plans.

- **Source:** Review.
- **Category:** Mockup.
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
- **Background:**
  - On 2026-12-06 Cal approved a design test for each Inspect copy with a
    Layers tree and a Selection section. A selected instance or element
    marks one row. The hint and the selected frame of a variant set mark
    no row. The design test suite was later removed.
  - On 2026-12-07 the mark check read 284 Inspect copies in 866 documents.
    It found 114 hints, 54 selected instances, 22 selected elements, and
    94 selected frames. Each copy had one Selection section as its first
    detail. The 22 library samples had no details beside their trees.
  - In review rounds 1 and 2 on 2026-12-08, removing a mark from the
    selection in `design/canvas/layers/element/index.desktop.html` failed
    the check. Renaming its Selection label or its `cv-ins-details` class
    made the same check pass. The branch corrected the test comment.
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
- **Problem:** `InspectBody` accepts the tree and details as nodes that
  each caller assembles. A caller can omit the Selection section or insert
  an element between the Layers tree and its details.
- **Impact if no action:** A mockup can lose the section that explains what
  the Layers tree marks, or show the tree apart from its details.
- **Root question:** How does each Inspect copy keep its Selection section
  beside the Layers tree?
- **Options:** The earlier option A corrected the comment in the former
  mark check. D still applies to the mockup source.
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
    - `InspectBody` takes the props of `InspectLayers` in place of the free
      `layers` prop, and it draws the Layers tree itself, directly before
      the details. The pairing then belongs to `InspectBody`.
    - The generated markup stays the same. The job needs a one-time diff of
      the strict build before and after, and the mockup check, but no new
      test.
    - Cost: the eight calls of `InspectBody`, the four components, and
      `SelectionSection` in the mockup source. Each call changes its
      `layers` and `selection` props. D adds no rejection.
- **Left out:** Options B and C changed the former mark check. The design
  test suite was removed.
- **Wider fix:** D. One owner of the tree, the details, and the Selection
  section keeps those parts together in each copy it builds.
- **Previous examples:** `design-stop-check-skips-focusable-anchors.md`
  recorded another omission in the former design checks.
- **Related:**
  - [right-panel-tabs-share-one-scroller.md](./right-panel-tabs-share-one-scroller.md): the same Inspect body and its Selection section, which share one scroller with the other tab bodies. Neither answer depends on the other.
  - `design-helpers-copy-html-reads.md` covered the former mark helper. It
    closed when the design tests were removed.
  - `plans/follow-ups/phone-frame-pick-keeps-old-panel.md`: the same part.
    Its option A rebuilds the cleared copy that `ScreenInspect` draws
    through `InspectBody` at
    `docs/design/specs/canvas/parts/inspect_screen.tsx:124-157`,
    and it adds copies for each picked frame of a variant set. D here
    changes the props of `InspectBody`, so each rebuilt or added copy passes
    its Selection section through the new `selection` prop. Neither answer
    depends on the other.
  - `plans/follow-ups/design-panels-scroll-only-in-chromium.md`: the same
    details and the same Selection section. Its recommended B changes the
    scroll region of `.cv-ins-details`
    (`docs/design/design-canvas-sections.css:57-64`), for example to a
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
  - `design-catalogue-test-at-line-cap.md` tracked room in the former test
    file. It closed when the design tests were removed.
- **Recommendation:** D. It gives each `InspectBody` copy a Selection section
  and keeps the tree beside its details.
- **Action:** fix after merge, apply D, because it changes the mockup source
  under `docs/design/specs`, which the branch that found the gap did not
  change.
