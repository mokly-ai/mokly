# Inspector design does not say whether arrows select

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the check of finding 4 of the review of the
  branch `calummoore/extract-browse-inspect-panels-gpkr`.
- **Location:** `docs/protocol/mokly-component-inspector-design.md:21`, and
  the comment of `packages/ui/src/panel-tabs/panel-tabs.tsx`.
- **Reason:** The wording is already on `origin/main`.

- **Source:** Review.
- **Category:** Docs or spec.
- **Background:** The design page says that the arrow keys "move between the
  tabs". The strip's code and its test select the tab on each arrow press.
- **Problem:** The page does not say whether an arrow press selects the tab.
- **Impact if no action:** A later change can switch the strip to manual
  selection, or keep automatic selection, and no requirement decides.
- **Root question:** Does an arrow press in the panel's tab strip select the
  tab?
- **Options:**
  - **A.** The page states automatic selection, as the code does. Effort:
    Small.
  - **B.** The page states manual selection, and the strip changes. Effort:
    Small.
- **Left out:** None.
- **Wider fix:** None.
- **Previous examples:** None found.
- **Related:** `panel-tab-arrow-keys-start-from-selection.md`.
- **Recommendation:** A. It records the behaviour on `main`.
- **Action:** ask the user, because the page states a requirement.
