# Comparison link does nothing under host tab control

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Ask the user.
- **Added:** 2026-12-03, from the check of finding 25 (item 26) of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/comparison_intent.ts`,
  `packages/viewer/src/shell/store_panel_tab.ts` (`setPanelTab`), and the Host
  Tab section of `docs/protocol/mokly-viewer-api.md`.
- **Reason:** The behaviour is new at the host boundary, and no requirement
  covers it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Background:** A link with a comparison, such as `?comparison=side`,
  selects the Changes tab and opens the comparison. While a host gives
  `panelTab`, a shell rule cannot change the tab.
- **Problem:** While a host controls the tab, the comparison link selects
  nothing and sends no `onPanelTabChange`, so the comparison does not open and
  the host is not told.
- **Impact if no action:** In a host that controls the tab, such as the cloud
  app with the agents panel, a shared comparison link opens without its
  comparison.
- **Root question:** What should a comparison link do while a host controls
  the right panel's tab?
- **Options:**
  - **A.** The link proposes Changes through `onPanelTabChange`, as the pill
    proposes Inspect. Effort: Small.
  - **B.** The docs say that a comparison link does not choose the tab while
    a host controls it. Effort: Small.
  - **C.** The viewer shows Changes for the comparison while the host names
    another tab. Effort: Medium.
- **Left out:** None.
- **Wider fix:** `host-tab-shell-rules-unstated.md`, option C.
- **Previous examples:** The pill proposes Inspect in the same way.
- **Recommendation:** A.
- **Action:** ask the user, because the behaviour is new at the host boundary.
