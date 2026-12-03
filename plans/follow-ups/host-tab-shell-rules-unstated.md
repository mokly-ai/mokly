# Shell tab rules under host control are unstated

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 25 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `docs/protocol/mokly-component-inspector-design.md`,
  `docs/protocol/mokly-viewer-selection.md` (the **Panel** bullet), and the
  Host Tab section of `docs/protocol/mokly-viewer-api.md`.
- **Reason:** Cal chose on 2026-12-03 (item 27 C) to fix only findings 18, 19
  and 20 in the third round.

- **Source:** Review.
- **Category:** Docs or spec.
- **Background:** The inspector page lists Inspect and Changes as the whole
  strip, and gives a first-load default tab. A host can add a host tab and
  choose the first tab with `panelTab`.
- **Problem:** The inspector and selection pages do not mention the host tab,
  and their default tab ignores `panelTab`. No page lists which shell tab
  rules give way to `panelTab`.
- **Impact if no action:** Two pages give different answers on which tabs can
  appear and which tab starts selected.
- **Root question:** Which tab rules of the shell still apply while the host
  controls `panelTab`, and where does the strip's full tab list live?
- **Options:**
  - **A.** Link the inspector's tab list to the Host Tab rules, and qualify
    the default on each page. Effort: Small.
  - **B.** Scope the default and the list to standalone Browse. Effort: Small.
  - **C.** One rule in the Host Tab section names each shell tab rule that
    gives way to `panelTab`: the first-load default, the comparison link, and
    the fallback to Inspect. The other pages link to it. Effort: Small.
- **Left out:** Every viewer starts on Inspect, because it removes the host's
  control.
- **Wider fix:** C.
- **Previous examples:** None found.
- **Related:** `comparison-link-under-host-tab-control.md` decides what the
  comparison link does. Write C after its answer.
- **Recommendation:** C.
- **Action:** fix after merge, apply C, because Cal chose to fix only findings
  18 to 20 now.
