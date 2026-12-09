# Comparison pages restate a deployment-file trigger

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the fix pass of the final review of the smaller
  catalogue JSON change, branch `calummoore/json-optimisation-plan-4bg8`: a
  problem outside the scope of the fix that made the section Fetch And Fences
  the one home of the deployment-file triggers.
- **Location:** `docs/protocol/mokly-comparison-serving.md:148-151`,
  `docs/protocol/mokly-selected-comparisons.md:46-49`, and the section Fetch
  And Fences of `docs/protocol/mokly-shell-fences.md:15-24`.
- **Reason:** The two sentences come from `main`, and they lie outside the
  change that found them.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Deployment file:** `mokly-viewer/deployment.json`, which `mokly build`
    writes with the deployment id of the static output, and Serve does not
    write.
  - **Deployment check:** a static shell's request of the deployment file,
    which stops the step and reports a new deployment when its id differs
    from the loaded index.
  - **Trigger:** a step of the shell that makes a deployment check first.
- **Background:**
  - Since 2026-12-09 the section Fetch And Fences of
    `docs/protocol/mokly-shell-fences.md`, at lines 15-24, is the one home of
    the triggers. `docs/protocol/mokly-viewer.md`,
    `docs/protocol/mokly-export-delivery.md`,
    `docs/protocol/mokly-export-browser.md` and the viewer guides
    `packages/viewer/docs/concepts/README.md` and
    `packages/viewer/docs/deployment/README.md` link that section.
  - That section says that a static catalogue requests the file "with each
    detail request from that in-shell navigation, and before it opens a
    comparison or a removed entry". It does not name a change of the shown
    views or of the mode of an open comparison. It also says that an
    unreadable or missing deployment file changes nothing.
  - `docs/protocol/mokly-comparison-serving.md:148-151` says: "A static shell
    checks `mokly-viewer/deployment.json` before it opens a comparison,
    changes its view or mode, or opens a removed entry." #224
    (`f93afceaa`, 2026-10-29) added this rule.
  - `docs/protocol/mokly-selected-comparisons.md:46-49` says that the shell
    checks the deployment file "once for each change, when it opens the
    comparison or changes the shown views or the mode, not once for each
    row". #488 (`6d4f4f6cf`, 2026-11-24) added this sentence.
  - The viewer code does what the two comparison pages say:
    - Each comparison row has a key of its scope, the mode and the viewport
      and scheme of each shown frame, at
      `packages/viewer/src/shell/comparison_presentation.ts:121-152`.
    - When the key of a row changes, `demand`, at
      `packages/viewer/src/shell/comparison_row_lifecycle.ts:164-180`, starts
      a new operation for the row only when the row has no pending operation
      of the same scope, at line 177. A pending operation of the same scope
      takes the new key instead, at line 176, so no new check runs. The mode
      and the shown frames are in the key, not in the scope.
    - `start`, at `comparison_row_lifecycle.ts:105-145`, gives the rows that
      start together one shared check, through `shareDeploymentCheck` at
      line 109. Each row then calls `requestComparison` or
      `renewComparison`, and each of them awaits the check first, at
      `packages/viewer/src/shell/comparison_request.ts:44` and `:81`.
    - The test "a static comparison checks the deployment once for the rows
      that start together and gives each row the packaged root" in
      `packages/viewer/tests/comparison_row_static.test.tsx:34` expects one
      check when the reader selects Overlay and a second one when the reader
      selects Difference.
  - So the code makes the trigger that the two comparison pages name, also
    when a change of the key joins a pending operation and its check. The one
    home of the triggers lacks this trigger.
- **Problem:** Two comparison pages restate the deployment-file triggers,
  and they hold one trigger, a change of the shown views or the mode, that
  the one home of the triggers lacks.
- **Impact if no action:** A reader of the one home misses a trigger that the
  code makes. A later change of the comparison triggers must edit three
  pages, and a missed page states a wrong rule.
- **Root question:** Where do the pages state that a static shell checks the
  deployment file when the reader changes an open comparison?
- **Options:**
  - **A.** State the trigger once in the section Fetch And Fences of
    `docs/protocol/mokly-shell-fences.md`: before it opens a comparison,
    changes the shown views or the mode of an open comparison, or opens a
    removed entry, once for each change and not once for each row. Replace
    the deployment sentences of the two comparison pages with a link to that
    section, and keep on each page what only that page states. The
    behaviour does not change. Effort: Small.
  - **B.** Add the trigger to the section Fetch And Fences, and keep both
    comparison sentences. The three pages then agree today. Cost: a later
    change of the comparison triggers edits three pages. Effort: Small.
  - **C.** Change nothing. Cost: the one home stays incomplete, and the two
    copies stay. Effort: Small.
- **Left out:** Remove the trigger from the code, so that the section Fetch
  And Fences is right. It fails the goal: the check before the panes change
  stops a comparison from mixing a new deployment with the loaded index, and
  the two comparison pages require it.
- **Wider fix:** A. It leaves one statement of each trigger, so a later
  change edits one page. The `documentation` skill already says that each
  fact lives in one place, so no new rule is needed.
- **Previous examples:** On 2026-12-09 the same fix pass removed the
  restated triggers from the viewer, export and viewer guide pages, and left
  the section Fetch And Fences as their one home.
- **Related:**
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): it
    records the same fact, that the comparison checks are also stated in the
    two comparison pages. Its options A, D and G add comparison triggers.
    After A here, they edit only the section Fetch And Fences. Its option C,
    which the user chose on 2026-12-02, binds each deployment to its own fixed
    addresses, which can change the triggers. Neither item waits for the
    other.
  - [static-tabs-mix-held-details.md](./static-tabs-mix-held-details.md):
    the same section. Its option A changes the triggers in the section Fetch
    And Fences. The branch that lands second keeps the sentence of the
    other. Neither item waits for the other.
  - [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md):
    the same section. Its option A adds a deployment check after the stage
    frames load, and its option C, which the user chose on 2026-12-02, binds
    the viewer to a deployment-specific origin, which can change the
    triggers. The branch that lands second keeps the change of the other.
    Neither item waits for the other.
  - [comparison-generation-name-rule.md](./comparison-generation-name-rule.md):
    the same page. A here replaces the deployment sentences of
    `docs/protocol/mokly-comparison-serving.md:148-151`, so it moves the
    pointers `:152-153` and `:155-157` of that item. The branch that lands
    second updates those pointers. Neither item waits for the other.
  - [strict-warning-summaries.md](./strict-warning-summaries.md): the same
    class. It records, as a previous example, the docs fix of 2026-12-09
    that left the section Fetch And Fences as the home of the triggers, and
    names the two comparison pages here as the open rest. Neither item waits
    for the other.
- **Recommendation:** A. It completes the one home at the same cost as B,
  and it leaves no copy to drift.
- **Action:** fix after merge, apply A, because the two sentences come from
  `main` and lie outside the change that found them.
