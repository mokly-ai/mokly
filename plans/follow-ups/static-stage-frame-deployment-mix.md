# Current stage frames can mix two deployments

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the implementation review of the
  branch `calummoore/comparison-copies-by-reference-nvrk`: an outside-scope
  note of the check of finding 1, which found the same race in the
  comparison panes. Updated on 2026-12-02 after round 2 of that review: the
  status line of the static delivery page links this item. On 2026-12-02
  the user chose option C of static-pane-deployment-mix.md as its own change.
  That option is the same change as option C here.
- **Location:** `packages/viewer/src/shell/canvas_live_frame.tsx:145`,
  `packages/viewer/src/shell/canvas_use_case_frame.tsx:111`,
  `packages/viewer/src/shell/canvas_reading.tsx:74`,
  `packages/viewer/src/shell/stage_frame.tsx:123`,
  `packages/viewer/src/shell/document_stage_frame.tsx:95`,
  `packages/viewer/src/shell/frame_source_hook.ts:49-63`,
  `packages/viewer/src/shell/data_loading.ts:35-50` and `:57-73`,
  `packages/viewer/src/shell/data_requests.ts:114-115`,
  `packages/viewer/src/shell/data_detail_loader.ts:46-62`, `:84-99`, and
  `:104-117`, `docs/protocol/mokly-shell-fences.md:17-26`, and
  `docs/protocol/mokly-export-delivery.md:19-21`.
- **Reason:** On 2026-12-02 the user chose option C of
  static-pane-deployment-mix.md as its own change, which needs its own plan
  and two user decisions first.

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
      `packages/viewer/src/shell/canvas_live_frame.tsx:145`.
    - The frame of a use case step, at
      `packages/viewer/src/shell/canvas_use_case_frame.tsx:111`.
    - The reading frame of a page or a Markdown document, at
      `packages/viewer/src/shell/canvas_reading.tsx:74`.
  - The first two get their URL from `useViewFrame`, through `useFrameSource`
    at `packages/viewer/src/shell/stage_frame.tsx:123`. The reading frame
    gets it from `useDocumentFrame`, at
    `packages/viewer/src/shell/document_stage_frame.tsx:95`. `useFrameSource`
    in `packages/viewer/src/shell/frame_source_hook.ts:49-63` resolves the
    URL.
  - A static catalogue requests the deployment file with the detail requests
    of an in-shell navigation, before it opens a comparison or a removed
    entry, and on each change of the shown views or the mode of an open
    comparison, under `docs/protocol/mokly-shell-fences.md:17-26`. An embedded
    viewer checks only when it fetched the index from a URL. That section,
    Fetch And Fences, holds the deployment-file triggers. The viewer, export
    and viewer guide pages link it and do not restate them, so the new
    trigger of A edits that one section.
  - The navigation check runs beside the detail loads, not before them.
    `startDeploymentCheck`, at
    `packages/viewer/src/shell/data_loading.ts:35-50`, starts it.
    `loadFencedDetail`, at `:57-73`, accepts a detail without the deployment
    file. When the check answers with another deployment,
    `packages/viewer/src/shell/data_detail_loader.ts:104-117` replaces the
    page, with `replace()` at line 112. So the stage frames of such a
    navigation do not wait for the check.
  - One check holds the stage. Since a review fix of pull request #649 on
    2026-12-02,
    `heldScreenToCheck`, at `data_detail_loader.ts:46-62`, checks the first
    in-shell visit to a screen whose family file arrived with another entry.
    `routeDetailDelivery` keeps the stage loading until that check answers,
    at `packages/viewer/src/shell/data_requests.ts:114-115`.
    `docs/protocol/mokly-shell-fences.md:22-24` states that rule.
  - Three loads run with no check at all: the first load, a later navigation
    whose details the shell already holds, at `data_detail_loader.ts:84-99`,
    and a frame load after the check answered.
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
    `docs/protocol/cloud/catalogue-hosting.md:15`, and its stored files never
    change. So the gap needs a host that replaces files in place, such as a
    generic static server.
  - `tests/browser/static_deployment.spec.ts:92` tests the reload of a
    navigation that meets another deployment. No test replaces the
    deployment while a stage frame loads.
  - The gap is on `origin/main` at `41d89192c`, outside the scope of the
    branch that found it.
  - Before the branch `calummoore/comparison-copies-by-reference-nvrk`, the
    comparison panes read only the files of the comparison generation, which
    never change, so only the stage frames had this gap. Since that branch,
    the pinned panes read the current documents too.
    [static-pane-deployment-mix.md](./static-pane-deployment-mix.md) records
    the race of the panes. The harm is the same in both items: a page of
    another deployment beside the evidence of the old one.
  - On 2026-12-02 the user chose option C of
    [static-pane-deployment-mix.md](./static-pane-deployment-mix.md) as its
    own change, so that each static deployment keeps its own fixed addresses.
    That option is the same change as option C here. The plan of that change
    first asks the user two questions:
    - The form of C. A separate origin for each deployment needs a host that
      serves each deployment at its own immutable origin. It need not change
      the output layout. A deployment folder inside the output puts the
      documents and resources of each deployment under its own folder, so it
      changes the output layout.
    - The version rule: what an earlier viewer gets when it reads the new
      layout. An earlier viewer is the `@mokly/viewer` of an earlier release
      that reads a catalogue of a later CLI. Examples are a viewer that a
      React host pins and the viewer that a desktop app bundles. It reads
      current documents under `static/mokly-generated/` at the origin root.
      So when C moves files, as a deployment folder does, an earlier viewer
      requests paths that the new layout does not hold. The user chooses one
      of two answers.
      - A new index version. An earlier viewer then rejects the catalogue
        with its version error before it reads a file. Mokly Cloud reads
        catalogue v11, under `docs/protocol/mokly-format-versions.md:94`.
        Its receiver answers HTTP 426 to a version that it does not
        support, under line 90 of that page. So its gate changes too.
      - The layout rule of `docs/protocol/mokly-format-versions.md`
        (Comparison Generation Layout), which takes no number. An earlier
        viewer then reads the new layout, and each request for a moved file
        fails. The rule records a user decision of 2026-12-01. That decision
        rejected a new number, because the viewer then rejects stored
        publications, and Mokly Cloud refuses or cannot show uploads from
        released CLIs.
  - On 2026-12-05, before the merge, the presence branch's probe had 13,263 bytes under the 13,312-byte cap of that day.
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
      `data_detail_loader.ts:104-117` does.
    - On a change, the shell performs a full page load, and an embedded
      viewer emits one `onError`.
    - It adds one deployment read to the first load and to each navigation.
      `docs/protocol/mokly-shell-fences.md:17-18` says that the first load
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
      unknown keys, under `docs/protocol/mokly-frame-probe-wire.md:59-60`,
      and the probe sends `ready` with no fields, at
      `packages/frame/src/probe/index.ts:78`. To keep cross-origin inspection
      for pages from earlier releases, the adapter needs to support their
      wire versions. The [earlier probe rules](../../docs/protocol/mokly-frame-probe-wire.md#earlier-probes)
      give the example of version 6 supporting versions 5 and 4.
    - The probe needs bytes to send the key. Build and measure it under the
      [probe budget rule](../../docs/protocol/mokly-frame-probe.md#delivery-constraints).
      The active frame change in #642 built a 12,580-byte probe. That left
      732 bytes under the 13,312-byte cap at the time.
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
    `docs/protocol/mokly-shell-fences.md:63-70`: the standalone shell sends
    `same-origin` credentials, and an embedded viewer sends none. That item
    corrects the READMEs that misstate the rule. Neither item waits for the
    other.
  - [canvas-frame-note-single-prop.md](./canvas-frame-note-single-prop.md):
    the same file, `packages/viewer/src/shell/canvas_live_frame.tsx`. That
    item changes the props of the frame note, not the loads of the frame.
    Neither item waits for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    it asks which result an earlier viewer gets when a later layout omits or
    moves files. The deployment-folder form of C moves the documents and
    their resources, and the plan of C asks the user the version rule above.
    Neither item waits for the other.
  - [static-tabs-mix-held-details.md](./static-tabs-mix-held-details.md):
    the same cause and the same code, `data_detail_loader.ts`. Its problem
    is a new preview beside held details with no deployment check, which is
    this race for a navigation whose details the tab holds. Its option B, a
    preview address unique to each deployment, is C here. Its option C, a
    document key that the frame probe sends, is close to B here. The two
    items can be one item. The branch that takes one of them reads the other
    first. Neither item waits for the other.
  - [route-failure-drops-decoder-message.md](./route-failure-drops-decoder-message.md): a weak link, the same files at other lines. Its option B changes the failed branch of `packages/viewer/src/shell/data_detail_loader.ts` and the hosts in `data_controller.ts`. Neither item waits for the other.
  - [canvas-touch-pinch-over-frames.md](./canvas-touch-pinch-over-frames.md),
    [probe-nested-range-candidate-search.md](./probe-nested-range-candidate-search.md),
    [probe-error-withholds-geometry.md](./probe-error-withholds-geometry.md),
    and
    [viewer-hover-keeps-instance-after-error.md](./viewer-hover-keeps-instance-after-error.md):
    the same cap. Each of them also needs probe bytes under the 13,312-byte
    cap that option B here needs. The first fix can reduce the bytes
    available for the next. Each fix can proceed on its own.
  - [refresh-restart-refetches-files.md](./refresh-restart-refetches-files.md):
    a weak link, the same code. Its option D changes the fetch and abort rules
    of `DetailLoader.request` in `packages/viewer/src/shell/data_detail_loader.ts`,
    whose deployment check option A here changes. The options do not
    conflict. The change that lands second adapts.
  - [route-delivery-mapped-in-each-consumer.md](./route-delivery-mapped-in-each-consumer.md):
    the same code. Its option C reports a replaced catalogue as `loading` at
    `packages/viewer/src/shell/data_requests.ts:115`, the deployment wait
    that the **Location** here names. The change that lands second adapts.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    that item holds the user question about the conflicting fixes of
    `static-stage-frame-deployment-mix.md` and
    `static-tabs-mix-held-details.md`, so a branch asks the user before it
    applies either fix.
  - [frame-probe-answers-previous-wire-version.md](./frame-probe-answers-previous-wire-version.md):
    option B here needs a new wire version and probe bytes. Option C there,
    which the user chose on 2026-12-02, keeps the previous wire version in the
    probe and adds probe bytes too. The change that lands second measures the
    probe again under the
    [probe budget rule](../../docs/protocol/mokly-frame-probe.md#delivery-constraints).
  - [frame-probe-trusts-any-framing-origin.md](./frame-probe-trusts-any-framing-origin.md):
    the same probe map. Its option C adds a host field to the map, at
    `crates/mokly-static/src/frame_probe.rs:14-20`, and changes the key count
    of `readMetadata`, at `packages/frame/src/probe/metadata.ts:46-50`, as
    option B here does. Both spend the same probe budget, so the
    first change to land reduces the bytes left for the second.
  - [comparison-pages-restate-deployment-trigger.md](./comparison-pages-restate-deployment-trigger.md):
    the same section. Its option A replaces the comparison triggers of the
    two comparison pages with a link to the section Fetch And Fences of
    `docs/protocol/mokly-shell-fences.md`, which states them. Option A here
    adds a trigger to that section, and option C here can change its
    triggers. When C here changes a comparison trigger before A there lands,
    C also edits the two comparison pages. Neither item waits for the other.
- **Recommendation:** C. On 2026-12-02 the user chose option C of
  [static-pane-deployment-mix.md](./static-pane-deployment-mix.md) for the
  comparison panes, as its own change. C here is the same change, so it
  closes both gaps. The agent had recommended A.
- **Action:** decide after merge, because C, which the user chose on 2026-12-02 for the panes, needs two more answers of the user first: its form, a separate origin or a deployment folder, and the version rule for an earlier viewer.
- **Done when:** C is merged. The status line of
  `docs/protocol/mokly-export-delivery.md` no longer names the frames of the
  Current stage.
