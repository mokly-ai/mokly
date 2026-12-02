# Current stage frames can mix two deployments

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from round 1 of the implementation review of the
  branch `calummoore/comparison-copies-by-reference-nvrk`: an outside-scope
  note of the check of finding 1, which found the same race in the
  comparison panes. Updated on 2026-12-02 after round 2 of that review: the
  status line of the static delivery page links this item.
- **Location:** `packages/viewer/src/shell/canvas_live_frame.tsx:135`,
  `packages/viewer/src/shell/canvas_use_case_frame.tsx:99`,
  `packages/viewer/src/shell/canvas_reading.tsx:70`,
  `packages/viewer/src/shell/stage_frame.tsx:111`,
  `packages/viewer/src/shell/document_stage_frame.tsx:92`,
  `packages/viewer/src/shell/frame_source_hook.ts:49-63`,
  `packages/viewer/src/shell/data_requests.ts:98-114` and `:128-131`,
  `packages/viewer/src/shell/data_detail_loader.ts:66-69` and `:74-82`,
  `docs/protocol/mokly-shell-fences.md:12-19`, and
  `docs/protocol/mokly-export-delivery.md:19-21`.
- **Reason:** The gap is on `origin/main` at `41d89192c`, outside the scope of
  the branch that found it.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Current stage frame:** a canvas frame that shows a current document
    outside the compare modes. It loads its document by URL, as the frame's
    `src`, and the viewer inspects it through a frame probe adapter.
  - **Deployment check:** a read of `mokly-viewer/deployment.json` that lets
    the viewer detect that a static host replaced its files. On another
    `deploymentId`, the standalone shell performs a full page load, and an
    embedded viewer emits one `onError`.
  - **Current document:** the rendered page of a view, a page, or a Markdown
    document under `static/mokly-generated/`. A host that replaces files in
    place replaces it with each deployment.
- **Background:**
  - Three canvas frames load a current document by URL, as the frame's
    `src`:
    - The live frame of a screen or component view, at
      `packages/viewer/src/shell/canvas_live_frame.tsx:135`.
    - The frame of a use case step, at
      `packages/viewer/src/shell/canvas_use_case_frame.tsx:99`.
    - The reading frame of a page or a Markdown document, at
      `packages/viewer/src/shell/canvas_reading.tsx:70`.
  - The first two get their URL from `useViewFrame`, through `useFrameSource`
    at `packages/viewer/src/shell/stage_frame.tsx:111`. The reading frame
    gets it from `useDocumentFrame`, at
    `packages/viewer/src/shell/document_stage_frame.tsx:92`. `useFrameSource`
    in `packages/viewer/src/shell/frame_source_hook.ts:49-63` resolves the
    URL.
  - A static catalogue requests the deployment file with the detail requests
    of an in-shell navigation, and before it opens a comparison or a removed
    entry, under `docs/protocol/mokly-shell-fences.md:12-19`. An embedded
    viewer checks only when it fetched the index from a URL.
  - The check runs beside the detail loads, not before them.
    `startDeploymentCheck`, at `packages/viewer/src/shell/data_requests.ts:98-114`,
    starts it. `loadFencedDetail`, at `:128-131`, accepts a detail without
    the deployment file. When the check answers with another deployment,
    `packages/viewer/src/shell/data_detail_loader.ts:74-82` replaces the
    page. So the stage frames do not wait for the check.
  - Three loads run with no check at all: the first load, a navigation whose
    details the shell already holds, at `data_detail_loader.ts:66-69`, and a
    frame load after the check answered.
  - A host that replaces its files in such a window serves the page of the
    new deployment to a tab that holds the index and the details of the old
    one.
  - `docs/protocol/mokly-export-delivery.md:19-21` asks the consumer to
    publish atomically or as an immutable host deployment. It says that the
    shell's deployment fence turns a mixed read into a full page load. For
    the loads above, the fence does not do that. Since 2026-12-02 the status
    line of that page says so, and it links this item and
    [static-pane-deployment-mix.md](./static-pane-deployment-mix.md).
  - Mokly Cloud gives each publication its own host,
    `p-{publication UUID}.{catalogue domain}`, under
    `docs/protocol/cloud/catalogue-hosting.md:17`, and its stored files never
    change. So the gap needs a host that replaces files in place, such as a
    generic static server.
  - `tests/browser/static_deployment.spec.ts:92` tests the reload of a
    navigation that meets another deployment. No test replaces the
    deployment while a stage frame loads.
  - Before the branch `calummoore/comparison-copies-by-reference-nvrk`, the
    comparison panes read only the files of the comparison generation, which
    never change, so only the stage frames had this gap. Since that branch,
    the pinned panes read the current documents too.
    [static-pane-deployment-mix.md](./static-pane-deployment-mix.md) records
    the race of the panes. The harm is the same in both items: a page of
    another deployment beside the evidence of the old one.
- **Problem:** When a host that replaces files in place replaces them while a
  Current stage frame loads, the frame can show the page of the new
  deployment. The shell keeps the index and the details of the old
  deployment, and no check runs after the frame loads.
- **Screenshot:** None, because no run has replaced a deployment while a
  stage frame loads yet.
- **Impact if no action:** A reader can see the page of another deployment
  beside the index, the details, and the Changes evidence of the old one,
  until a later check or a reload.
- **Root question:** How does a Current stage frame show only the page of the
  deployment whose index and details the tab holds?
- **Options:**
  - **A.** Run the deployment check once more after the stage frames have
    loaded, on the first load and after each navigation, like option D of
    [static-pane-deployment-mix.md](./static-pane-deployment-mix.md).
    - Start it as `startDeploymentCheck` in `data_requests.ts` starts the
      navigation check, and replace the page on another deployment, as
      `data_detail_loader.ts:74-82` does.
    - On a change, the shell performs a full page load, and an embedded
      viewer emits one `onError`.
    - It adds one deployment read to the first load and to each navigation.
      `docs/protocol/mokly-shell-fences.md:12-17` says that the first load
      reads no deployment file, so that rule and the list of requests
      change.
    - A mixed frame stays visible until the check answers. A resource that a
      frame loads later, such as a lazy image, is not covered.
    - Test it beside
      `tests/browser/static_deployment.spec.ts:92`, with a replacement
      while the frames load. Effort: Medium.
  - **B.** The build writes the `documentKey` of each view, page, and
    Markdown document into the frame probe map of its current document. The
    viewer reads it through the frame probe adapter and compares it with the
    index record, in `useViewFrame` and `useDocumentFrame`, for each of the
    three frames above. On a mismatch, it acts as the deployment check does:
    the standalone shell performs a full page load, and an embedded viewer
    emits one `onError`.
    - The postMessage adapter needs a new wire version. The wire rejects
      unknown keys, under `docs/protocol/mokly-frame-probe-wire.md:56-57`,
      and the probe sends `ready` with no fields, at
      `packages/frame/src/probe/index.ts:63`. Each peer accepts only its own
      version, under `mokly-frame-probe-wire.md:136-137`. So pages that an
      earlier release built lose cross-origin inspection in the new viewer,
      unless the change keeps two versions.
    - The probe must send the key, so it needs probe bytes. The probe budget
      is 12,288 bytes, under `docs/protocol/mokly-frame-probe.md:93-94`, and
      the built probe has 12,251 bytes, in
      `crates/mkc-mokly-contract/fixtures/inventory.json`. So 37 bytes are
      free, and a higher budget changes a protocol rule.
    - The bytes of every current document change once. It binds the
      document, not its resources. It also covers the first load. Effort:
      Medium.
  - **C.** Bind the viewer to a deployment-specific immutable origin, or a
    deployment path inside the output, for documents and their resources.
    It changes the static hosting contract of
    `docs/protocol/mokly-export-delivery.md`. It is option C of
    static-pane-deployment-mix.md, so one change closes both gaps. Effort:
    Large.
- **Left out:**
  - Accept the race, and keep the rule of
    `docs/protocol/mokly-export-delivery.md:19-21` that the consumer
    publishes atomically. It fails the goal, because a replacement can be
    atomic and still fall between two requests.
  - Fetch the current document and present it in a script-disabled
    `srcdoc` frame, as the panes do. A cross-origin host inspects a stage
    frame through the postMessage adapter, which needs the document on its
    own real origin, under `docs/protocol/mokly-export-delivery.md:27-35`. A
    `srcdoc` frame has no such origin.
  - Prefetch the documents before the check. It pins nothing.
- **Wider fix:** C. It binds every document and resource to one deployment,
  for the stage frames and for the comparison panes.
- **Previous examples:** Commit `f93afceaa` (PR #224, 2026-10-29) added the
  deployment file and the deployment check, to fence reads from replaced
  static deployments.
- **Related:**
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): the same
    race for the comparison panes. C here is option C there, so one change
    closes both gaps. Neither item waits for the other.
  - [viewer-credential-rule.md](./viewer-credential-rule.md): option A here
    adds a deployment read, which follows the recorded shell fetch rule of
    `docs/protocol/mokly-shell-fences.md:52-57`: the standalone shell sends
    `same-origin` credentials, and an embedded viewer sends none. That item
    corrects the READMEs that misstate the rule. Neither item waits for the
    other.
  - [probe-clip-reads-every-ancestor.md](./probe-clip-reads-every-ancestor.md):
    option B here needs probe bytes from the same 37 free bytes under the
    budget. Neither item waits for the other, but the first fix can use up
    the bytes of the second.
  - [canvas-frame-note-single-prop.md](./canvas-frame-note-single-prop.md):
    the same file, `packages/viewer/src/shell/canvas_live_frame.tsx`. That
    item changes the props of the frame note, not the loads of the frame.
    Neither item waits for the other.
- **Recommendation:** A. It closes the window after the first load and after
  each navigation, as option D of static-pane-deployment-mix.md does for the
  panes, with no change of a wire or a hosting contract. C protects best.
- **Action:** ask the user, because each fix adds a deployment read that the
  request rules of `docs/protocol/mokly-shell-fences.md:12-17` do not allow,
  a frame probe field, or a change of the hosting contract, and the options
  have real trade-offs.
- **Done when:** The fix of the option that the user chooses is merged. The
  status line of `docs/protocol/mokly-export-delivery.md` no longer names the
  frames of the Current stage, or names only the frame requests that the
  chosen option leaves open.
