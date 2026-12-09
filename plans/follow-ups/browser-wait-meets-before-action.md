# A browser wait can pass before its action

- **Severity:** Medium. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-09, from branch `calummoore/reliable-mode-selection-8jpl`, review item 2.
- **Location:** The `testing` skill of `Firna-AI/skills`, `references/browser-tests.md`, its Waiting section. In this repository: `tests/browser/browser_test.ts`.
- **Reason:** The wider fix changes the shared skills repository, which needs its own pull request and the user's agreement.

- **Terms:**
  - **Media change event:** the `change` event of `matchMedia("(prefers-color-scheme: dark)")`, which the standalone appearance listens to.
- **Background:** The browser spec "under Auto, a system change sets the previews after a scheme address" in `tests/browser/standalone_appearance_history.spec.ts` once made two system changes in a row. Its check after the first change was already true before that change, so it waited for nothing. Chromium delivers a media change event only at its next rendering update. Two changes before that update reach the page as one event with the final value. A scratch probe lost the first change in 38 to 49 of 100 runs. The branch fixed the spec with one system change whose result shows.
- **Problem:** No rule stops a browser test from waiting for a state that already holds before its action. Such a wait passes at once, and the next action can race the first.
- **Impact if no action:** A later spec can add the same race and fail at random in the Browser suite.
- **Root question:** How do browser tests make sure that each wait proves that its action took effect?
- **Options:**
  - **A.** Fix each case when it appears. Effort: Small.
  - **B.** Add a shared helper that changes the system scheme and waits until the page received the change, through an init script that records each media change event. Effort: Medium.
  - **C.** Make the shared fixture in `tests/browser/browser_test.ts` wrap `page.emulateMedia` and wait for each delivered change. Every spec then gets the wait. It changes a Playwright method in place, which a spec reader cannot see. Effort: Medium.
  - **D.** Add a rule to the Waiting section of the `testing` skill: after an action, wait for a state that the action produces. When an action has no visible result, choose a start state where it has one, or test the step in a unit test. Effort: Small.
- **Left out:** A fixed wait, a retry, or a longer limit: the flaky-test rule of the `testing` skill forbids them. A wait for animation frames: it depends on an engine detail.
- **Wider fix:** D. It covers every action whose wait already holds, not only a system scheme change.
- **Previous examples:** None found.
- **Recommendation:** D. It covers the class at Small effort.
- **Action:** decide after merge, because the change is in the shared skills repository and needs the user's agreement.
