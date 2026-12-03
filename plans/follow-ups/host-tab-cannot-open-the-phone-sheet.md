# Host tab cannot open the phone sheet

- **Severity:** High. **Likelihood:** Common. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Ask the user.
- **Added:** 2026-12-03, from finding 1 of the review of the branch
  `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:**
  - `docs/protocol/mokly-viewer-api.md`, the Host Tab section and its
    Decision paragraph: "so that a control of the host can open the panel on
    it".
  - `packages/viewer/src/viewer/ready.tsx`, where `panelTab` is mapped.
  - `packages/viewer/src/shell/sheets.tsx`, `ShellDock`, which opens the
    panel's sheet.
  - `packages/viewer/src/host/types.ts`, `MoklyViewerHandle`.
- **Reason:** Each option adds public viewer API that no requirement covers.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Host tab:** the one tab that a host of `@mokly/viewer` adds to the
    right panel, after Inspect and Changes, through `slots.hostTab`.
  - **Compact sheet:** the right panel as a bottom sheet in the compact
    layout, below 900px. It shows only while it is open.
  - **Dock:** the compact layout's controls at the bottom of the canvas:
    Catalogue, the current tab, which opens the sheet, and Fit.
- **Background:** A host selects the right panel's tab with `panelTab` and
  hears choices through `onPanelTabChange`. The agents panel plan
  (decision 72 B) wants the cloud's Agent control to open the Agent tab, and
  on a phone to open the sheet on it. Agent is pressed only while the tab
  shows, so on a phone it is not pressed while the sheet is closed.
- **Problem:** At 390px, a change of `panelTab` to the host tab changes the
  dock's label and leaves the sheet closed. The handle has no action that
  opens the sheet, and no event tells the host when the reader closes it.
  The protocol's Decision paragraph promises that a host control can open
  the panel on the tab.
- **Impact if no action:** A host cannot open its tab with one press on a
  phone, and the cloud's Agent control cannot show its pressed state.
- **Root question:** How does a host control show the right panel on a
  chosen tab in every layout, on each press, and how does the host learn
  whether that tab still shows?
- **Options:**
  - **A.** A handle action that opens the sheet. The host sets `panelTab`
    for the tab. Effort: Medium.
  - **B.** A prop that carries a new open request on each press. Effort:
    Medium.
  - **C.** Controlled sheet visibility with a change callback. Effort:
    Medium.
  - **D.** A handle method `showPanel(tab)`: it proposes or sets the tab and
    opens the sheet in the compact layout. It also serves a host without
    `panelTab`. Effort: Medium.
  - **E.** D's `showPanel(tab)` plus an event such as
    `onPanelShownChange(shown)` when the sheet opens or closes. The viewer
    keeps the sheet state. Effort: Medium.
- **Left out:** Opening the sheet on each `panelTab` change, because a second
  press after the reader closes the sheet changes nothing. A hook for slot
  content only, because a host control can sit outside the viewer.
- **Wider fix:** C or E, a public way to see the panel's visibility. E costs
  less.
- **Previous examples:** None found.
- **Related:** `host-tab-id-can-shadow-built-in-tabs.md`: D and E take a tab
  value, whose type depends on that item. Both items change the same public
  API, so decide them together. Every option needs a rule for a press while
  no entry is selected, when no panel exists.
- **Recommendation:** E. It meets the pressed rule of decision 72 B and keeps
  the sheet state in the viewer. C fits only if a host must also close the
  sheet itself.
- **Done when:** A host control opens the compact layout's panel sheet on a
  tab, and the status line of `docs/protocol/mokly-viewer-api.md` goes.
- **Action:** ask the user, because each option adds public viewer API that
  no requirement covers.
