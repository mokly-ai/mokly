# Host tab ID change goes unreported

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 11 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/store_panel_tab.ts`,
  `usePanelTabControl`, and `packages/viewer/src/viewer/ready.tsx`, where
  `panelTab` is mapped.
- **Reason:** The likelihood is Rare, and the fix depends on the answer to
  `host-tab-id-can-shadow-built-in-tabs.md`.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **`onPanelTabChange`:** the callback that reports the right panel's tab
    to the host: `"inspect"`, `"changes"`, or the host tab's `id`.
- **Background:** Without `panelTab`, the viewer keeps the tab and reports
  each change. The store holds the internal value `host` for the host tab.
- **Problem:** The report compares the internal value, not the value that the
  host receives. When a host replaces the `id` of its selected tab, such as
  `agent` with `activity`, the panel keeps the tab and reports nothing.
- **Impact if no action:** The host keeps an old tab ID. Passed back as
  `panelTab`, it shows Inspect.
- **Root question:** How can an app keep its record of the current tab in sync
  when it replaces the tab?
- **Options:**
  - **A.** Compare and store the public value that the callback receives.
    Effort: Small.
  - **B.** Keep the host tab's identity in the store. Effort: Medium.
  - **C.** A fixed public value for the one host tab, option B of
    `host-tab-id-can-shadow-built-in-tabs.md`. Effort: Medium.
  - **D.** State that the callback reports changes by the reader or the
    shell, and that a host that replaces its ID updates its own record.
    Effort: Small.
- **Left out:** A report at each render of the slot, because a label edit
  would emit a change.
- **Wider fix:** A. The value that the host receives decides whether it
  hears a change.
- **Previous examples:** None found.
- **Related:** `host-tab-id-can-shadow-built-in-tabs.md`: its option B makes
  this item go away. Decide it first.
- **Recommendation:** A if the host keeps its own IDs, and C through the
  related item otherwise.
- **Action:** fix after merge, apply A, because the likelihood is Rare and the
  related item can remove the case.
