# No check keeps a cause next to its control

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Wider fix of review finding 2307.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m48-agent-tab-drawing-fixes-nmhm`, review finding 2307.
- **Location:** `docs/mockups/src/components/write-failure.tsx` and the mockup policy tests.
- **Reason:** Blocked: a test for a class needs the user's approval, as the `testing` skill says.

- **Terms:**
  - **Write-failure fragment:** the registered part with a `control` slot, which draws the cause above it and Details beneath it.
- **Background:** Finding 2307 found rows between the cause and the composer in the slot of the limit refusal. This branch moved them above the fragment.
- **Problem:** The `control` slot takes any content, so a drawing can again put a part between the cause and the control.
- **Impact if no action:** A later refusal can break the Write failure rule with no test that fails.
- **Root question:** How does every drawing keep its cause directly above its control?
- **Options:**
  - **A.** A policy test: in each drawn fragment, the part directly after the cause holds the control. Effort: Medium.
- **Left out:** A second slot of the fragment, because it does not stop other parts in the control slot.
- **Wider fix:** A.
- **Previous examples:** Review finding 2307; `app-write-failure-test-checks-order-only.md`.
- **Recommendation:** A.
- **Action:** decide after merge: the user approves a test for the class.
