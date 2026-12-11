# The viewer copies package records

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from review round 2 of pull request #797, the branch
  `calummoore/element-inspection-layers-tree-m19-igr2`: a new problem of the
  check of finding 305.
- **Location:** `packages/viewer/src/shell/view_status.ts:5` (`EntryStatus`),
  a copy of `ChangeStatusValue` at
  `packages/ui/src/change-status/change-status.tsx:9`, which reaches
  `ChangeStatus` at `packages/viewer/src/shell/canvas_stage.tsx:237`; and
  `packages/viewer/src/shell/comparison_scroll_owner.ts:4` (`ComparisonSide`),
  a copy of `ComparisonSide` at
  `packages/ui/src/comparison-pane/comparison-pane.tsx:13`, which reaches
  `ComparisonPane` at `packages/viewer/src/shell/comparison_side.tsx:78`.
- **Reason:** Both copies are older than the branch that found the class.

- **Terms:**
  - **Package record:** a type of `@mokly/ui` that a package component takes
    as a prop.
- **Background:**
  - `packages/viewer/package.json` depends on `@mokly/ui`, and `@mokly/ui`
    has no dependencies, so the package owns its records and the viewer can
    import them, as `packages/viewer/src/shell/nav_rows.ts` does with
    `@mokly/ui/catalogue-tree`.
  - Review round 2 of pull request #797 found that the viewer's Layers model
    declared its own copies of the Layers tree's head records and of the
    element-details status, and it moved the model onto the package's
    records.
  - The `typescript` skill says: "Define a value in its owner module and
    import it from there".
  - `EntryStatus` and the package's `ChangeStatusValue` hold the same four
    words, and `ComparisonSide` is declared twice with the same two values.
    TypeScript checks only that the viewer's value fits the package's prop.
  - `packages/viewer/src/shell/workspace_data.ts:22` re-exports
    `EntryStatus`, and `public_workspace.ts` imports it from there. Ten other
    viewer modules use `EntryStatus`, and seven use the viewer's
    `ComparisonSide`.
- **Problem:** Two viewer types repeat package records. A state that the
  package adds compiles, and the viewer never gives it. A rename in one place
  leaves the old name in the other.
- **Impact if no action:** Each later change of these states edits two
  declarations, and TypeScript finds a drift in one direction only.
- **Root question:** Where do the change status and the comparison side live,
  so that the viewer and the package read one declaration?
- **Options:**
  - **A.** The viewer imports `ChangeStatusValue` from
    `@mokly/ui/change-status` and `ComparisonSide` from
    `@mokly/ui/comparison-pane`, and deletes `EntryStatus` and its own
    `ComparisonSide`, with the re-export of `workspace_data.ts`. The change
    is type-only, and the typecheck proves it. Cost: about seventeen viewer
    modules change their imports.
    Effort: Small.
- **Left out:**
  - One declaration in `@mokly/model`, because these are the states of
    package components, not catalogue rules.
  - A type test that the copies stay equal, because A removes the copies.
  - Fewer than three approaches are real, because the dependency direction
    leaves the package as the only owner that both sides can read.
- **Wider fix:** None. The rule of the `typescript` skill holds the class, and
  each fix must name its copies.
- **Previous examples:** The same review moved the Layers head's records and
  the element-details status onto the package's records.
- **Related:**
  - `plans/follow-ups/type-only-reexports-escape-export-audit.md`: a weak
    link. It names `workspace_data.ts:24`, two lines below the re-export that
    A deletes, and applies the same owner-module rule to viewer types.
  - [affected-view-check-has-two-copies.md](./affected-view-check-has-two-copies.md):
    a weak link, the same module. Its option B adds `affectedViewShown` to
    `packages/viewer/src/shell/view_status.ts`, the module whose `EntryStatus`
    at `:5` A here deletes. Neither item waits for the other.
- **Recommendation:** A. One declaration for each record, with no behaviour
  change.
- **Action:** fix after merge, apply A, because the copies are older than the
  branch that found the class.
