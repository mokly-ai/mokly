# Comparison pages restate the deployment-file triggers

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from the fix pass of the final review of the smaller
  catalogue JSON change, branch `calummoore/json-optimisation-plan-4bg8`: a
  problem outside the scope of the fix that made the section Fetch And Fences
  the one home of the deployment-file triggers.
- **Location:** `docs/protocol/mokly-comparison-serving.md:153-156`,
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
  - That section says that a static catalogue requests the file with each
    detail request of an in-shell navigation, and before it opens a
    comparison or a removed entry. At lines 19-20 it says: "It requests the
    file again on each change of the shown views or the mode of an open
    comparison, once for each change and not for each row." It also says
    that an unreadable or missing file changes nothing.
  - `docs/protocol/mokly-comparison-serving.md:153-156` says: "A static shell
    checks `mokly-viewer/deployment.json` before it opens a comparison,
    changes its view or mode, or opens a removed entry. Serve has no
    deployment file and performs no such request." #224 (`f93afceaa`,
    2026-10-29) added this rule.
  - `docs/protocol/mokly-selected-comparisons.md:46-49` says that the shell
    checks the deployment file "once for each change, when it opens the
    comparison or changes the shown views or the mode, not once for each
    row". Its link for the deployment file goes to the section Static
    Navigation of `docs/protocol/mokly-export-delivery.md`. #488
    (`6d4f4f6cf`, 2026-11-24) added this sentence.
  - The Serve column of the route table at
    `docs/protocol/mokly-shell-delivery.md:25` gives the deployment file as
    absent in Serve.
  - The viewer code does what the three pages say:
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
  - So the three pages agree with the code today. The two comparison pages
    restate triggers that the one home already states.
- **Problem:** Two comparison pages restate the comparison triggers of the
  deployment check. The section Fetch And Fences states the same triggers as
  their one home.
- **Impact if no action:** Today no reader gets a wrong rule. A later change
  of the comparison triggers must edit three pages, and a missed page then
  states a wrong rule.
- **Root question:** Where do the pages state that a static shell checks the
  deployment file when the reader opens or changes a comparison?
- **Options:**
  - **A.** Replace the static deployment sentences of the two comparison
    pages with a link to the section Fetch And Fences, and keep on each page
    only what that section does not state. The behaviour does not change. A
    moves the later line pointers of
    `docs/protocol/mokly-comparison-serving.md`. Effort: Small.
    - Fetch And Fences does not say that Serve requests no deployment file.
      `docs/protocol/mokly-viewer.md:69-70` says that "Serve viewers do not"
      request it, and the route table at
      `docs/protocol/mokly-shell-delivery.md:25` gives the file as absent in
      Serve.
    - So A keeps the sentence "Serve has no deployment file and performs no
      such request." of `docs/protocol/mokly-comparison-serving.md`, in its
      section Serve, after the new link.
  - **B.** Keep both comparison sentences, and add to each a link to the
    section Fetch And Fences as the home of the triggers. A reader then finds
    the home. Cost: the two copies stay, and a later change of the
    comparison triggers still edits three pages. Effort: Small.
  - **C.** Change nothing. Cost: the two copies stay, and nothing on the two
    comparison pages points a reader to the home. Effort: Small.
- **Left out:**
  - Remove the trigger from the code. It fails the goal: the check before
    the panes change stops a comparison from mixing a new deployment with
    the loaded index, and all three pages require it.
  - Make the two comparison pages the home of the comparison triggers, and
    remove those triggers from the section Fetch And Fences. A is better on
    every point: it also leaves one statement of each trigger, and it keeps
    all triggers in one section, as the fix of 2026-12-09 chose.
- **Wider fix:** A. It leaves one statement of each trigger, so a later
  change edits one page. The `documentation` skill already says that each
  fact lives in one place, so no new rule is needed.
- **Previous examples:** On 2026-12-09 the same fix pass removed the
  restated triggers from the viewer, export and viewer guide pages, left the
  section Fetch And Fences as their one home, and added to that section the
  check on a change of the shown views or the mode of an open comparison.
- **Related:**
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): it
    records the same fact, that the two comparison pages restate the
    comparison checks. Its options A, D and G add comparison triggers to the
    section Fetch And Fences. Until A here lands, they also edit the two
    comparison pages. Its option C, which the user chose on 2026-12-02,
    binds each deployment to its own fixed addresses, which can change the
    triggers. Neither item waits for the other.
  - [static-tabs-mix-held-details.md](./static-tabs-mix-held-details.md):
    the same triggers. Its option A changes the navigation triggers in the
    section Fetch And Fences. A here edits only the two comparison pages, so
    the two options do not conflict. Neither item waits for the other.
  - [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md):
    the same section. Its option A adds a deployment check after the stage
    frames load, and its option C, which the user chose on 2026-12-02, binds
    the viewer to a deployment-specific origin, which can change the
    triggers. When C there changes a comparison trigger before A here lands,
    C also edits the two comparison pages. Neither item waits for the other.
  - [comparison-generation-name-rule.md](./comparison-generation-name-rule.md):
    the same page. A here replaces the deployment sentences of
    `docs/protocol/mokly-comparison-serving.md:153-156`, so it moves the
    pointers `:157-158` and `:160-162` of that item. The branch that lands
    second updates those pointers. Neither item waits for the other.
  - [strict-warning-summaries.md](./strict-warning-summaries.md): the same
    class. It records, as a previous example, the docs fix of 2026-12-09
    that left the section Fetch And Fences as the home of the triggers, and
    names the two comparison pages here as the open rest. Neither item waits
    for the other.
- **Recommendation:** A. It removes the two copies at the same cost as B,
  and it leaves no copy to drift.
- **Action:** fix after merge, apply A, because the two sentences come from
  `main` and lie outside the change that found them.
