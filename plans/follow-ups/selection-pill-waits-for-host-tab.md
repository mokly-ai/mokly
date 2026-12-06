# Selection pill shows the host tab first

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 21 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/workspace_selection_view.tsx`, the
  pill's `onOpen`, and `docs/protocol/mokly-shell-device-chrome.md`, the pill
  rule.
- **Reason:** Cal chose on 2026-12-03 (item 27 C) to fix only findings 18, 19
  and 20 in the third round.

- **Source:** Review.
- **Category:** Product bug.
- **Background:** On a phone, the selection pill chooses Inspect and opens the
  panel's sheet (Cal's answer 16 B). A host that passes `panelTab` hears the
  choice through `onPanelTabChange` and applies it when it passes the value.
- **Problem:** The pill opens the sheet at once. A host that applies the choice
  late shows its own tab until then, and a host that declines it never shows
  the selection. The pill also copies the order of `store.showPanel` in place
  of calling it.
- **Impact if no action:** A reader sees the host's tab after a press of the
  pill, in a host that applies the tab late.
- **Root question:** When a host controls the tab, what should the pill open
  before the host applies its Inspect request, or after it declines it?
- **Options:**
  - **A.** Keep it, and document the delay. Effort: Small.
  - **B.** Request Inspect, and open the sheet when Inspect becomes current.
    Effort: Medium.
  - **C.** The pill selects Inspect for a time while the host keeps its
    choice. Effort: Medium.
  - **D.** The pill calls `store.showPanel("inspect")`, and the device chrome
    page and the Host Tab rules say that the host's `panelTab` decides the
    shown tab for the pill and for `showPanel`. Effort: Small.
- **Left out:** A fixed delay, because the viewer cannot know when the host
  applies the tab. Hiding the pill, because answer 16 rejected it.
- **Wider fix:** D. One action and one rule serve every caller that requests a
  tab and then opens the sheet.
- **Previous examples:** `panel-tab-arrow-keys-start-from-selection.md`.
- **Recommendation:** D.
- **Action:** fix after merge, apply D, because Cal chose to fix only findings
  18 to 20 now.
