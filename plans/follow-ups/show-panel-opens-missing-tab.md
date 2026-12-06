# showPanel opens the sheet for a missing tab

- **Severity:** Medium. **Likelihood:** Common. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from finding 28 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `packages/viewer/src/shell/store_panel_tab.ts` (`choose`,
  `showPanel`), `packages/viewer/src/viewer/host_bridge.tsx`, and the Host Tab
  section of `docs/protocol/mokly-viewer-api.md`.
- **Reason:** The review that followed the third fix round found it, and
  the branch had used its fix rounds (Cal, item 27 C).

- **Source:** Review.
- **Category:** Product bug.
- **Background:** `showPanel(tab)` chooses a tab and, on a phone, opens the
  panel's sheet. A choice of a tab that the mounted panel does not have does
  nothing; the panel reports its tabs once it knows whether the entry has
  Changes (`panelTabs`).
- **Problem:** `showPanel` opens the sheet also when the choice was declined,
  so `showPanel("changes")` on an entry without Changes opens Inspect. While
  the entry loads, or while no entry shows, `panelTabs` is unknown, so
  `showPanel("host")` without a host tab still emits `"host"`. The API page
  does not say which rule wins for `showPanel` with a missing tab.
- **Impact if no action:** An app control can open the wrong panel, and the
  app can hear a tab that the viewer cannot show.
- **Root question:** What should `showPanel(tab)` do with a tab that the panel
  cannot show, for the event and for the sheet, also while no entry shows or
  the entry loads?
- **Options:**
  - **A.** Check availability before `showPanel` opens the sheet, and check
    the host tab apart during loading. Effort: Small.
  - **B.** One availability check for the choice and for the sheet. Effort:
    Small.
  - **D.** The API page says that `showPanel` with a missing tab opens the
    panel on the current tab and emits nothing; fix only the `"host"` event.
    Effort: Small.
  - **E.** B, and the store knows whether a host tab exists, so `"host"`
    without one is declined in every state. Effort: Small.
  - **F.** While the panel has not settled, `showPanel` waits, and opens the
    sheet only if the tab is offered. Effort: Medium.
- **Left out:** Checking only after the entry loads, because the `"host"` event
  still gets through.
- **Wider fix:** `panel-tab-model-shared.md`, option B.
- **Previous examples:** Finding 20 of this branch.
- **Related:** `panel-tab-model-shared.md` (shared wider fix),
  `selection-pill-waits-for-host-tab.md` and `show-panel-twice-untested.md`
  (same code; keep each call reopening the sheet for an available tab).
- **Recommendation:** E, with the API page stating the rule.
- **Action:** fix after merge, apply E, because the branch used its fix rounds.
