# The strip's arrow keys ignore a held tab and the direction

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-11, from branch `calummoore/agents-panel-m13-agents-panel-aae3`, review finding 2982 of round 7, part 5 of the agents panel work (Milestone 66), which its check removed as outside the scope, and a problem outside the scope that the check of finding 2985 found.
- **Location:**
  - `packages/ui/src/panel-tabs/panel-tabs.tsx:43-47` and `:121-134`: the key handler, which starts from the selected tab and maps ArrowRight to the next tab in list order.
  - `packages/viewer/src/shell/store_panel_tab.ts:76-80`: while a host names the tab, `choosePanelTab` only calls the host's `onPanelTabChange`, so the selected tab does not move until the host passes it.
  - `docs/protocol/mokly-component-inspector-design.md:39`: the strip's keys.
- **Reason:** The cloud app names `panelTab` for one commit only, and no right-to-left host embeds the viewer yet. Both defects were on the base branch before Milestone 66.

- **Terms:**
  - **Held tab:** the tab that a host keeps through `panelTab` while it handles the reader's choice.
- **Background:** The strip moves keyboard focus to each tab that an arrow key names, and it asks the host through `onPanelTabChange`.
- **Problem:**
  - While a host holds Browse, two Right Arrow presses send `inspect` twice, and the focus stays on Inspect.
  - In a right-to-left host, ArrowRight selects the next tab in list order, which stands to its left.
- **Screenshot:** In a controlled strip with Browse held, after two Right Arrow presses, the box marks the focus ring that stays on the second tab.
- **Impact if no action:** A keyboard reader can stick on one tab while a host handles or declines a request, and arrows move the wrong way on a right-to-left page.
- **Root question:** How does each arrow press reach the next tab in the reader's direction while a host owns the selection?
- **Options:**
  - **A.** Find the pressed key's tab in the strip and use that index, with the selected tab as the fallback for keys from the list itself. Effort: Small.
  - **B.** Give each tab button a key handler that uses that button's position, and map the arrows by the strip's computed direction. Test two presses with a held selection and a right-to-left case. Effort: Small.
  - **C.** Give the strip a keyboard focus state of its own, reconciled when the focus leaves or a tab goes. Effort: Medium.
- **Left out:** Waiting for the host to accept each request, because the keys then depend on the host's speed.
- **Wider fix:** B. The button that takes the key gives its own position for every press.
- **Previous examples:** The branch switcher tracks the active keyboard item while the current branch stays selected, commit `812769a99`.
- **Related:** `plans/follow-ups/panel-strip-reveal-misses-cases.md`, same code: the key handler and its reveal. Take both in one branch.
- **Recommendation:** B. It works with a slow host and in either direction, with no extra state.
- **Action:** fix after merge, apply B, because both cases are rare and were on the base branch.
