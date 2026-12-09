# Design checks miss an unregistered package link

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-28, from the branch
  `calummoore/storybook-track-g-storybook-links-gkdf`, review round 1,
  finding 56. It holds the options C and D of the finding check. Both are
  blocked, because each adds a test for the class.
- **Location:**
  - `tests/helpers/design_rules.ts:147`, `adoptionViolations`, the check of
    each design view against its required components. The test "each design
    view records the shared components of its family" at
    `tests/design_catalogue.test.ts:74` runs it.
  - `tests/helpers/design_expectations.ts:123`, `requiredComponents`.
  - `tests/fixtures/design/adoption.json`, the adoption table, and its part
    for `controls/external-link` at lines 711 to 720.
  - `tests/helpers/design_catalogue_checks.ts:107`, where each shared
    component needs one consumer in each viewport.
  - `tests/helpers/served_design.ts:21`, `ServedView`, whose `document` is the
    parsed document of a served design view.
  - `packages/ui/src/external-link/external-link.tsx:50`, `ExternalLink`, which
    draws the `a` element with the class `mbk-external-link`.
- **Reason:** A test for the class waits for the user, and the branch that
  found it covered only the three pages that draw the link.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **Registered component:** A shared design component of
    `examples/basic/specs/design/library` that `defineComponent` declares.
    Mokly records each use of it and links its stylesheet.
  - **Instance range:** The region between a `mokly-instance:start` comment,
    such as `<!--mokly-instance:start id="r-3" path="…" instance="…" props="…"-->`,
    and its
    `mokly-instance:end` comment. Served and built documents keep it around
    each rendered registered component.
  - **Adoption table:** `tests/fixtures/design/adoption.json`. Each part
    names a shared component and the design screens that must record it.
  - **Test for the class:** A test that catches every case of a defect class.
    The `decisions-and-findings` skill of the shared skills lists such a
    test as a blocked option, so its choice waits for the user.
- **Background:**
  - `AGENTS.md` builds the design mockups from the shared design components.
    A shared component that `@mokly/ui` provides renders the package
    component.
  - A view that renders a registered component records its use. The
    `$componentStylesheets` rule of `examples/basic/mokly.config.json` then
    links the stylesheet of that component.
  - `ExternalLink` of `@mokly/ui` draws the Storybook link as an `a` element
    with the class `mbk-external-link`. The design library registers it as
    `controls/external-link`, with one saved variant, `storybook`. Its sheet,
    `examples/basic/design-library/controls/external-link.css`, imports
    `packages/ui/src/external-link/external-link.css`.
  - That package sheet hides the label `(opens in a new tab)` from sight.
    Without the registered use, a view loses the sheet, and the label shows
    as visible text.
  - `adoptionViolations` requires, for each design view, the components that
    `requiredComponents` names. The three startup pages under
    `design/canvas/loading/catalogue` require only `preview/empty-state`.
    Every other view requires the top bar and the appearance selector, the
    catalogue navigation on desktop, and each matching part of the adoption
    table.
  - Before the branch fix, `controls/external-link` was the only shared
    component that no view had to record. The check at
    `tests/helpers/design_catalogue_checks.ts:107` asks only for one consumer
    in each viewport.
  - On 2026-11-28 the branch added a part for `controls/external-link` to
    the adoption table. It lists `design/canvas/stories/failed`,
    `design/canvas/stories/storybook` and
    `design/canvas/stories/storybook/changes-filter`, in both viewports, as
    the tag picker part does.
  - That part lists pages by hand. A new page that draws the package link
    without its registered use passes while no part lists the page.
  - The design checks parse each served view with parse5 into
    `ServedView.document`. A parse5 document keeps comment nodes, so a check
    can read the instance ranges.
- **Problem:** The design checks require a registered link only on the pages
  that the adoption table lists. A view that draws `mbk-external-link`
  without its registered use passes on every other page.
- **Impact if no action:** Such a view loses the link's stylesheet and its
  usage record, and its new-tab label shows as visible text, while the
  design checks pass.
- **Root question:** How do the design checks make sure that each shared
  component that a design view draws is a registered use?
- **Options:** The letters follow the options of the finding check on the
  source branch. The branch applied A, the adoption part for the three story
  pages. B is under **Left out**.
  - **C.** In each design view, check that each element with the class
    `mbk-external-link` lies inside an instance range whose `path` is
    `design/library/controls/external-link`. Effort: Small.
  - **D.** Apply the check of C to the root element of every shared
    component. Effort: Medium.
    - It needs a map from each shared component to the class of the root
      element that it draws.
    - It can find views that draw a package component directly today. Many
      screen mockups import package components, for example
      `examples/basic/specs/design/canvas/parts/component_props.tsx:8`. Each
      such view then needs a fix or a listed exception.
- **Left out:**
  - B, which makes the Storybook view facts of
    `tests/helpers/design_view_facts.ts` require the recorded link wherever
    they require the row. It gives the adoption rule a second home, and it
    covers the Storybook row only.
  - A source check of the link's class. It misses a direct import of the
    package component.
  - An import rule for the screen mockups. Many of them import package
    components directly on purpose, so the rule cannot tell a direct use
    from a registered one.
  - Change nothing after A. A new page that draws the link directly then
    passes.
- **Wider fix:** D. It is a detection fix for every shared component. C is
  the same check for the link only.
- **Previous examples:**
  - Commit `65505ca68` of 2026-11-19 added the per-view adoption
    expectations of the original Storybook mockups.
  - The review of 2026-11-28 found that the Menu mockup could draw the
    package link directly and still pass.
- **Related:**
  - `plans/follow-ups/storybook-row-rule-single-source.md`: options that
    conflict. Its option B adds a registered design component for a package
    row, and that row draws `ExternalLink` itself. The link then lies in the
    instance range of the row, not of `controls/external-link`. C here must
    then accept the link inside the range of a registered component whose
    package component draws it. D must do the same for `MetadataRow`.
  - `plans/follow-ups/design-screen-lists-single-source.md`: the same test
    data. Its option D keeps the adoption table as a list by hand. C and D
    here need no page list for the rule that they check.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: a shared wider
    fix, in part. Its option C moves the rule that hides the new-tab label to
    `packages/ui/src/reset/reset.css`, which every design view loads. A view
    that draws the link without its registered use then still hides the
    label. The missing usage record and stylesheet link stay for this item.
  - `plans/follow-ups/design-rows-anchor-readers-by-css.md`: options that
    conflict, for one way of that item only. Its option C makes the presence
    views draw the package `RowReaders` inside the instance range of
    `chrome/catalogue-navigation`, and they stop recording
    `chrome/row-readers`. D here must then accept a package part inside the
    range of a registered component that renders it, as for `MetadataRow`.
    Its option B keeps the record of `chrome/row-readers` inside that range,
    and its option D retires that part, so neither conflicts with D here.
  - `plans/follow-ups/design-canvas-parts-copy-package-parts.md`: a shared
    wider fix, in part. Its option D checks that a design view renders the
    package part where `@mokly/ui` provides one. D here checks that each
    shared component lies in the range of its registered part. Both checks
    need a map from design parts to package parts.
  - `plans/follow-ups/design-catalogue-test-at-line-cap.md`: room in the same
    test file. `tests/design_catalogue.test.ts` has 297 of its 300 lines, so
    a new test for C or D here fails the file-length gate. Under option D of
    that item, the new check adds a row to a table of design checks and no
    line to the test file. Neither answer depends on the other.
  - `plans/follow-ups/design-helpers-copy-html-reads.md`: the same cause.
    The check of C or D here reads the class `mbk-external-link`, so it
    needs a class read. After option C of that item, it imports `hasClass`
    from `tests/helpers/html.ts` and adds no private copy. If C or D here
    lands first, that item moves its copy too. Neither answer depends on
    the other.
- **Recommendation:** C. It closes the gap for the one shared component that
  no view had to record, at Small effort and with no page list. D best
  protects the codebase, because it covers every shared component.
- **Action:** ask the user, because C and D each add a test for the class,
  which the shared skills list as a blocked option.
