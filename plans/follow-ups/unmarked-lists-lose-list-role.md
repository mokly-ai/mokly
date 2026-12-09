# Unmarked package lists lose their list role

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-04, from the branch
  `calummoore/expandable-file-cards-in-comparison-ngb7`, review round 1,
  finding 2. It is the wider fix D that the branch split off. It also holds
  the five lists that the finding check found outside the scope.
- **Location:**
  - The five lists without markers and without `role="list"`, each with the
    rule that removes its markers:
    - `packages/ui/src/comparison-evidence/comparison-evidence.tsx:127`, the
      Compared frames list, and its rule
      `.mbk-comparison-evidence .mbk-comparison-outcomes` at
      `packages/ui/src/comparison-evidence/comparison-evidence.css:24`.
    - `packages/ui/src/usage-list/usage-list.tsx:58`, the usage list, and
      `.mbk-usage-list` at `packages/ui/src/usage-list/usage-list.css:3`.
    - `packages/ui/src/layers-tree/layers-rows.tsx:62`, the rows of a static
      depiction of the Layers tree, which the mockups draw, and
      `.mbk-layers-rows` at `packages/ui/src/layers-tree/layers-tree.css:64`.
      The interactive tree is a `ul` with `role="tree"`, so it needs no fix.
    - `packages/ui/src/inspect-panel/inspect-variants.tsx:135`, the Variants
      list, and `.mbk-inspect-variants` at
      `packages/ui/src/inspect-panel/inspect-panel.css:153`.
    - `packages/ui/src/compared-rail/compared-rail.tsx:51`, the Compared rail,
      an `ol`, and `.mbk-compared-rail` at
      `packages/ui/src/compared-rail/compared-rail.css:6`.
  - `packages/ui/src/comparison-evidence/evidence-list.tsx:18`,
    `EvidenceList`, the list component that the branch added for the three
    evidence lists, and its rule `.mbk-evidence-list` at
    `packages/ui/src/comparison-evidence/comparison-evidence.css:40`.
  - The tests that pin the markup of two of the five lists:
    `packages/ui/tests/usage-list.test.tsx:48` and
    `packages/ui/tests/compared-rail.test.tsx:26`. The test "a static tree
    draws links and pictures, the current page, the selection, and the hover"
    of `packages/ui/tests/layers-tree.test.tsx:149` reads the rows of the
    static Layers list.
  - The tests that pin the markup of `EvidenceList`:
    `tests/helpers/evidence_card_markup.ts:65`, `:84`, and `:90`, and
    `packages/ui/tests/comparison-evidence.test.tsx:109`, `:113`, `:117`,
    `:170`, and `:250`.
  - `packages/ui/README.md:832`, the file entry of `evidence-list.tsx`, which
    gets the rule that each list without markers uses the component.
- **Reason:** The wider fix reaches five package components outside the diff
  of the branch that found it, and outside the scope of its task.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **List without markers:** A `ul` or `ol` whose rule sets
    `list-style: none`, so that it shows no bullets or numbers.
  - **List role:** The role that assistive technology gives a list. A screen
    reader then names the list and its item count, and moves from list to list.
  - **`EvidenceList`:** The list component of the comparison evidence. It draws
    the files, the excluded stylesheets, and the selectors of an outcome as a
    `ul` with `role="list"`.
- **Background:**
  - `@mokly/ui` draws eight kinds of list, and each one hides its markers.
    Three are lists of the comparison evidence: the changed files, the
    stylesheets that were examined and excluded, and the selectors of an
    outcome.
  - The other five are the Compared frames list of the evidence, the usage
    list, the rows of a static Layers tree, the Variants list, and the
    Compared rail. Milestone 19 of [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md#milestone-19-the-layers-tree) deleted the
    instance tree, one of the five lists, on 2026-12-09. It added the Layers
    tree, whose static rows take its place among the five.
  - WebKit, the engine of Safari, exposes a `ul` or `ol` that has no ARIA role
    and shows no markers as a group. A navigation landmark around the list
    keeps it a list. `role="list"` with at least one item keeps it a list too.
  - The WebKit function `determineListRoleWithCleanChildren`, in
    `Source/WebCore/accessibility/AccessibilityNodeObject.cpp`, holds that
    rule.
  - No navigation landmark holds these lists. They stand in the right panel,
    in its Browse tab, its Inspect tab, and its Changes tab.
  - On 2026-12-04 the branch moved the three evidence lists to `EvidenceList`.
    It draws `role="list"`, and its rule `.mbk-evidence-list` removes the
    markers for all three.
  - `playwright.config.ts` runs only Chromium. Testing Library and Playwright
    compute roles from the ARIA spec, so they find a list with or without the
    role. So no test of the repository shows the Safari effect. Only a check
    with VoiceOver in Safari on a Mac shows it.
  - `eslint.config.js` loads no accessibility plugin, so `role="list"` on a
    `ul` or an `ol` passes the lint.
- **Problem:** The five other lists remove their markers without
  `role="list"`. So Safari exposes each of them as a group.
- **Impact if no action:** VoiceOver users in Safari can still read each
  item. They lose the list bounds, the item count, and the move from list to
  list. Each new list without markers adds one more case.
- **Root question:** How can screen-reader users move through every list of
  `@mokly/ui` as a list, while the lists keep their look without markers?
- **Options:** The letters follow the options of the finding and of its
  finding check. The branch applied B. B is under **Left out**.
  - **A.** Add `role="list"` to each of the five lists. Each list states the
    role on its own, so a new list can miss it. Effort: Small.
  - **C.** Replace `list-style: none` on the five lists with
    `list-style-type: ""`. WebKit treats only the `none` keyword as "no
    marker", so Safari keeps the list role. It changes no markup and no test.
    Risk: the fix depends on an internal WebKit detail that goes against the
    intent of WebKit's rule. A WebKit release can change it, and no test here
    can catch that. Effort: Small.
  - **D.** One internal list component for every list that the package draws
    without markers. Effort: Medium.
    - The component always renders `role="list"`, and its one rule removes
      the markers and the indent.
    - Grow `EvidenceList` into this component, or replace it.
    - Move the five lists of **Location** to it. The Compared rail needs an
      `ol`.
    - Keep each list's own class for its own layout, and delete the marker
      declarations from its rule.
    - Add a rule to `packages/ui/README.md`: each list without markers uses
      the component. Update the file entry of `evidence-list.tsx` at line 832.
    - Update the expected markup of the tests of the five lists in
      **Location**. Update the tests of `EvidenceList` too when its class or
      its name changes.
    - The Canvas mockups import `comparison-evidence.css`, `usage-list.css`,
      and `layers-tree.css`, through
      `examples/basic/design-canvas-changes.css`,
      `examples/basic/design-canvas-sections.css`, and
      `examples/basic/design-library/inspector/layers-tree.css`. So run the mockup check of
      `AGENTS.md`: `npm run build`, then
      `npx mokly build --config examples/basic/mokly.config.json --strict --out ../../.context/example`.
      Then smoke-test the changed pages through `npm run dev`.
    - Check once with VoiceOver in Safari that each list reads as a list. Save
      the result under `.context/`, because no test of the repository can run
      it.
    - Cost: it reaches five components and their tests.
- **Left out:**
  - B, which the branch applied on 2026-12-04: `EvidenceList` for the three
    evidence lists. It covers those three lists only.
  - Visible markers. They change the approved designs of these lists. For the
    evidence, they also break Cal's decision of 2026-12-03 for file cards,
    which rejected the nested bullets.
  - Change nothing. It fails the goal, because Safari keeps exposing the lists
    as groups.
  - A marker that a `::before` rule draws. C is better on every point,
    because it adds no generated content to each item.
  - A lint that rejects a list without the role in `packages/ui/src`. It is a
    detection fix, and D is a structural fix, which ranks above it. A new lint
    also needs the user.
  - Markup without lists, such as a heading for each item. It fails the goal,
    because readers then get no lists to move through.
- **Wider fix:** D. Every list without markers then gets the role from one
  component, also a list in a component that does not exist yet.
- **Previous examples:**
  - Commit `9f68de169` of 2026-10-31 moved the usage list and the instance
    tree into `@mokly/ui` with their marker rules.
  - Commit `6d4f4f6cf` of 2026-11-24, the Canvas redesign, added the variants
    of Inspect, the Compared rail, and the marker rule of the Compared frames
    list.
  - The branch that found this item added three more evidence lists without
    markers, and gave them the role through `EvidenceList`.
- **Related:**
  - `plans/follow-ups/evidence-cards-keep-state-across-pages.md`: the same
    code. Its options C and E change `FileList`, which draws the list of the
    changed files through `EvidenceList`. Build them on the component that D
    grows.
  - `plans/follow-ups/evidence-type-in-package-sheet.md`: the same Compared
    frames list. Its option C moves the type of the outcome lines into
    `comparison-evidence.css`, and D moves the marker rule of the list into
    the list component. Keep the type rule on the list's own class.
  - `plans/follow-ups/wrapping-parts-shared-component.md`: the same list of
    selectors in `packages/ui/src/comparison-evidence/file-card.tsx`. D can
    change the component that draws the list, and C of that item changes the
    parts inside each item. They do not conflict.
  - `plans/follow-ups/inspect-long-words-overflow.md`: the same Variants
    list, in `inspect-variants.tsx` and `inspect-panel.css`. That item changes
    the label and the height of a variant row, and D changes the list around
    the rows. They do not conflict.
  - `plans/follow-ups/hidden-labels-copy-clipping-rule.md`: the same Variants
    list and the same README. That item moves the hidden word of a
    changed variant row to a shared class, and D changes the list around the
    rows. They do not conflict.
  - `plans/follow-ups/weight-comments-name-deleted-inspector.md`: the same
    `compared-rail.css`. D deletes the marker declarations of the rail, and
    that item rewords a comment of the same sheet. They do not conflict.
  - `plans/follow-ups/evidence-paired-props-unstyled.md`: the same
    `comparison-evidence.css`. That item adds the rules of the paired props to
    the sheet. D moves the marker rule of the Compared frames list out of it.
    They do not conflict.
  - `plans/follow-ups/canvas-redesign-real-device-check.md`: a shared check.
    That task opens the viewer in Safari on a Mac, and D needs one VoiceOver
    check in Safari. Run the check of D in that session when both are open.
  - `plans/follow-ups/evidence-cards-share-state-across-a-variant-set.md`: the
    same `FileList`. Its option C passes each card's open state through it,
    and D grows the list component that it draws. Build that C on the
    component. They do not conflict.
  - `plans/follow-ups/moved-code-pointers-have-no-report.md`: the same class.
    A split of `inspect-head.tsx` on 2026-12-08 left this item's pointer on
    the old file. Its option C, which waits for the user, would list such
    pointers at the change.
  - `plans/follow-ups/waiting-lines-copied-per-status.md`: a weak link, the
    same `packages/ui/src/usage-list/usage-list.tsx`. Its option C moves the
    waiting line of `UsageStatus`, at lines 145-152, into one package part,
    and D here moves the usage list at line 58 to the list component. They do
    not conflict.
  - `plans/follow-ups/usage-rows-link-only-the-title.md`: the same file.
    That item stretches the link of each usage row over the row in
    `usage-list.tsx`, and D here moves the usage list at line 58 to the list
    component. A fix of either touches the same markup and the same test.
  - `plans/follow-ups/design-panels-scroll-only-in-chromium.md`: the same kind
    of gap. Safari and Firefox ignore `scroll-initial-target`, so the design
    panels that the mockups draw open at a section or a selected Layers row
    open at their top there. It is another Safari difference that the
    Chromium-only tests cannot show. Neither answer depends on the other.
- **Recommendation:** D. One component gives every list without markers its
  role, also a list that a later component adds.
- **Action:** fix after merge, apply D, because D reaches five components
  outside the diff and the task scope of the branch that found it.
