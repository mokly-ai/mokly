# Name the slot owner consistently

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from PR #199 and the completed Rust rebuild plan: user item 161, W2 decision 2.
- **Location:** `packages/viewer/src/shell/selection_details.ts:129-138`,
  which writes the slot lines that `@mokly/ui`'s `InspectSelection` shows
  through `PropSlots`, at
  `packages/ui/src/inspect-selection/inspect-selection.tsx:121`.
- **Reason:** Option B adds a new fact to user-visible text, and no protocol
  page or current mockup states the slot line.

- **Source:** Review.
- **Category:** UX wording.
- **Terms:**
  - **Slot line:** the line in the Selection section of Inspect that names a
    supplied slot and the entry or component that supplied its content.
- **Background:** When the user selects a component instance on the canvas,
  the Selection section of Inspect lists the slots that the instance fills.
  `selectionDetails` in `packages/viewer/src/shell/selection_details.ts`
  writes `{slot} · Supplied by this page` at lines 129-138 when the owner of
  the slot is the entry, and `{slot} · Supplied by a parent component`
  otherwise. Until commit `6d4f4f6cf` of 2026-11-24, `workspace_props.tsx`
  wrote the same line for the Props panel. No test checks which text the
  function gives for each owner kind:
  `packages/ui/tests/inspect-selection.test.tsx:40` and
  `packages/ui/tests/props-panel.test.tsx:75` pass a fixed line to the
  package components, and no viewer test names the text. The design mockups named the owner by its title, as in "Supplied by
  Welcome." and "Supplied by Main toolbar.", in
  [`instance_details.tsx`](https://github.com/mokly-ai/mokly/blob/7edabc306d6983c43824e1425782215e44e0d7f0/examples/basic/specs/design/components/parts/instance_details.tsx?plain=1#L78-L85),
  until the shell views plan made them render the shipped `PropsPanel` on
  2026-10-31. No mockup shows a slot line now, because no depicted instance
  supplies a slot.
- **Problem:** The product says "this page" for every entry kind, also for
  a screen, and "a parent component" without naming it. No test checks
  which of the two texts each owner kind gets.
- **Impact if no action:** A user can misread which entry supplied the
  slot.
- **Root question:** How should the slot line name the entry that supplied
  the content?
- **Options:** Each option also adds a viewer test that the slot line of an
  entry-owned slot and of an instance-owned slot gives its own text, because
  none exists. No viewer test imports `selection_details.ts` today, so the
  test goes in a new file, such as
  `packages/viewer/tests/selection_details.test.ts`, and calls the exported
  `selectionDetails` at `packages/viewer/src/shell/selection_details.ts:63`.
  - **A.** Keep "this page". Effort: Small.
  - **B.** Name the owner by its title, as the design mockups did. Effort:
    Small.
  - **C.** Design one shared entry noun first, then use it in every owner
    message. Effort: Large.
- **Left out:** Using an internal entry kind name leaks implementation
  words into the product.
- **Wider fix:** C. One shared entry noun prevents copy drift across
  screens and components.
- **Previous examples:** The shell already keeps shared copy for each entry
  kind in `packages/viewer/src/shell/entry_wording.ts`.
- **Related:**
  [workspace-evidence-screen-copy.md](./workspace-evidence-screen-copy.md)
  has the same class: "Page" in shell copy that also shows on screens. One
  noun source per entry kind would serve both.
- **Recommendation:** B. It gives the user the specific owner, as the
  earlier design did. C best protects the wording class.
- **Action:** decide after merge, because B adds the owner's title, a new fact,
  to user-visible text, which the copy rules treat as a change beyond the
  contract.

The full historical record is in the [Rust rebuild plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/rust-rebuild.md?plain=1#L6189).
