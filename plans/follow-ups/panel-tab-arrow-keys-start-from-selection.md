# Panel tab arrow keys start from the selection

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 4 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/ui/src/panel-tabs/panel-tabs.tsx`, `keyDown` of
  `PanelTabs`.
- **Reason:** The likelihood is Rare and the severity Medium, so the fix rule
  defers it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Panel tab strip:** `PanelTabs`, the tab list of the right panel. The
    arrow keys, Home and End move focus and propose the next tab.
- **Background:** A host that passes `panelTab` controls the tab, so a
  reader's choice is a proposal. The strip computes the next tab from the
  selected tab.
- **Problem:** When a host holds `panelTab` steady or applies it late, focus
  and selection differ. Two Right Arrow presses from Inspect then focus
  Changes twice, because each press starts from the selected tab, not from
  the focused one.
- **Impact if no action:** Keyboard readers cannot move through the strip
  while a host delays or declines a choice. A host that passes back each
  reported tab never meets this.
- **Root question:** How should the arrow keys move when focus and selection
  are on different tabs?
- **Options:**
  - **A.** Handle the key on each tab button and move from that button's
    position. Each choice stays a proposal. Effort: Small.
  - **B.** Track the focused tab as its own state. Effort: Medium.
- **Left out:** A fix in the viewer's store, because the strip owns focus.
  Arrow keys that only move focus, because the inspector design states that
  each key selects the tab it moves to (Cal, 2026-12-03).
- **Wider fix:** A. The event gives the starting tab for every user of the
  strip.
- **Previous examples:** `account-shell-remounts-drop-focus.md`.
- **Recommendation:** A. It keeps today's keyboard behaviour and needs no new
  state.
- **Action:** fix after merge, apply A, because the likelihood is Rare and
  the severity Medium.
