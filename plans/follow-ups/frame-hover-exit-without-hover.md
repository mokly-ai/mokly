# Frame reports a hover exit without a hover

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the implementation review of the branch `calummoore/live-channel-foundation-implementation-n1hi`: a question that PR #507 left in its description only.
- **Location:** `docs/protocol/mokly-viewer-selection.md:93-96`, the frame probe under `packages/frame/src/probe/`.
- **Reason:** The question is about the frame probe, which the live channel work does not touch.

- **Source:** Implementation.
- **Category:** Docs or spec.
- **Terms:**
  - **Frame probe:** the script of `@mokly/frame` that runs inside each published page and reports hover and click events to the viewer.
  - **Hover exit:** a hover event with a null instance and empty boxes, which tells the viewer that the pointer left the instance it hovered.
- **Background:**
  - `docs/protocol/mokly-viewer-selection.md` says that instance hover and click report scoped keys and frame-relative boxes, and that a hover exit uses null and empty boxes.
  - The probe also reports a hover exit when no hover came before it. An example is a new document that loads under a resting pointer while the canvas moves the frame.
  - This made the browser spec `tests/browser/viewer_readiness.spec.ts` flaky. PR #507 (`894f5f4dd`) fixed the spec by moving the pointer away and opening the link with the keyboard. It did not change the probe, and its description records this question.
- **Problem:** The protocol does not say whether a hover exit needs an earlier hover, so the probe's behaviour is neither required nor forbidden.
- **Impact if no action:** A viewer listener or a test that counts hover events can see an exit for a hover that never happened. The next spec that reads hover events after a navigation can flake the same way.
- **Root question:** Does the viewer get a hover exit only after a hover?
- **Options:**
  - **A.** Keep the behaviour, and state in the protocol that a hover exit can come with no earlier hover, so listeners must ignore it. Effort: Small.
  - **B.** Make the probe send a hover exit only after it sent a hover for that document, and state the rule. Effort: Small.
- **Left out:** No third approach is real: the exit either needs an earlier hover or it does not.
- **Wider fix:** B. Listeners then never see an unpaired exit.
- **Previous examples:** PR #507, the flaky readiness spec.
- **Recommendation:** B. An exit that pairs with a hover is the simpler contract for every listener.
- **Action:** ask the user, because both options set a rule that the protocol does not state today.
