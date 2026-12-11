# The page's prop declaration flattens two type unions

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, a problem outside the scope that review round 8 of part 5 of the agents panel work (Milestone 66) found, widened by its check to the selection props.
- **Location:**
  - `docs/protocol/mokly-viewer-api.md:135-138`: the declaration lists `defaultSelection?`, `selection?` and `onSelectionChange?` as optional props; `:142-143`: it lists `panelTab?` and `onPanelTabChange?` as optional props.
  - `packages/viewer/src/host/types.ts:169-179`: `SelectionProps` requires `onSelectionChange` with `selection` and refuses `defaultSelection` with it; `:186-193`: `PanelTabProps` requires `onPanelTabChange` with `panelTab`; `:237-246`: `ViewerCommonProps` joins them as `SelectionProps & PanelTabProps & ViewerEvents & {...}`.
  - `docs/protocol/mokly-viewer-api.md:211-212`, section "Host Tab": "A host that gives `panelTab` also gives `onPanelTabChange`".
  - `docs/protocol/mokly-viewer-selection.md:36-38`: when `selection` is present, require `onSelectionChange` and do not also accept `defaultSelection`.
- **Reason:** It is a declaration on a page whose rule sentences and type already agree; the selection half is on `origin/main`, and the `panelTab` half came on the base branch `calummoore/adding-agents-panel-plan-brrd`, both before this branch.

- **Background:** `MoklyViewer` of `@mokly/viewer` takes two pairs of controlled props: `selection` with `onSelectionChange`, which name the shown entry and its filters, and `panelTab` with `onPanelTabChange`, which name the right panel's tab. A host that gives the value controls it, so it must hear each change through the callback. The exported type enforces each pair as a union, and the rule sentences of the pages say the same. The API page's TypeScript declaration lists the props one by one as optional.
- **Problem:** The page's declaration lets a host give `selection` or `panelTab` alone, and `selection` with `defaultSelection`, while the exported type and the pages' own rule sentences forbid each.
- **Impact if no action:** A reader of the page's declaration can write a host that the type rejects.
- **Root question:** How does the page's declaration say what the type requires?
- **Options:**
  - **A.** Write the declaration as the type does: a `SelectionProps` union and a `PanelTabProps` union, joined to the other props as `ViewerCommonProps` joins them. The page keeps 250 lines or fewer, so the union may replace the flat lines. It changes no rule, because the rule sentences already state the pairs. Effort: Small.
- **Left out:** Loosening the type, because a controlled value with no callback cannot hear the reader, against the pages' rule sentences. Fewer than three approaches are real, because the page either follows the type or the type changes.
- **Wider fix:** None. The `documentation` skill already holds the class: a doc stays aligned with the code.
- **Previous examples:** The selection half of this item, on `origin/main` since before the host tabs.
- **Related:** `plans/follow-ups/panel-tab-changes-request-shows-browse.md`, weak link: it changes the same `panelTab` bullet of the "Host Tab" section, next to the rule that this item cites. Neither waits for the other.
- **Recommendation:** A. The declaration then says what the type and the rule sentences already say.
- **Action:** fix after merge, apply A, because the pages' rule sentences already say it in words.
