# Static comparisons can mix two deployments

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from finding 1 of round 1 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`, and
  its finding check.
- **Location:** `packages/viewer/src/shell/comparison_request.ts:44` and
  `:81`, `packages/viewer/src/shell/comparison_selection.ts:105-110`,
  `packages/viewer/src/shell/comparison_documents.ts:130`,
  `packages/viewer/src/shell/use_comparison_documents.ts:115`,
  `packages/viewer/src/shell/comparison_deployment_check.ts`,
  `docs/protocol/mokly-comparison-panes.md:52-55`, and
  `docs/protocol/mokly-export-delivery.md:17-19`.
- **Reason:** Each fix adds a new deployment fence, a frame probe field, or a
  change of the static hosting contract, at a boundary that no requirement
  covers, and the options have real trade-offs.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Deployment check:** a read of `mokly-viewer/deployment.json` that lets
    the viewer detect that a static host replaced its files. On another
    `deploymentId`, the standalone shell performs a full page load, and an
    embedded viewer emits one `onError`.
  - **Pinned comparison:** a comparison that reads the generation that the
    index's `comparisonUrl` names: in a static build, in Mokly Cloud, and in
    an embedded viewer. Serve's live comparisons are not pinned.
  - **Current document:** the rendered page of a view under
    `static/mokly-generated/`. A host that replaces files in place replaces it
    with each deployment.
  - **Pane:** one side of a comparison, Before or Current. The viewer fetches
    the pane document, then presents it in a script-disabled frame, which
    loads the document's stylesheets, images, fonts, and nested frames.
  - **Frame probe parts:** the probe script, the inert
    `template[data-mokly-frame-probe]` map, and the
    `data-mokly-frame-probe-link` attributes that the build adds to each
    current document, under `docs/protocol/mokly-frame-probe.md:9-41`.
- **Background:**
  - In a pinned comparison, the Current pane fetches the current document
    `static/mokly-generated/{viewRoute}` from the source origin root. The
    Before pane of a view with `sameDocument: true` fetches the same current
    document. Since the branch `calummoore/comparison-copies-by-reference-nvrk`,
    a static generation holds no after snapshot, so these reads go to files
    that a host can replace in place. The files of a generation never change.
  - The viewer runs the deployment check before each pass that loads pane
    documents: when it opens a comparison, at
    `packages/viewer/src/shell/comparison_request.ts:44`, and when it changes
    the view or the mode, at `:81`. It derives the current document address
    at `packages/viewer/src/shell/comparison_selection.ts:105-110`. Then it
    fetches and accepts the pane documents of a row at
    `packages/viewer/src/shell/comparison_documents.ts:130`. Nothing checks
    the deployment again during or after that fetch.
  - `createComparisonDocuments` in `comparison_documents.ts` gets no
    deployment check. `packages/viewer/src/shell/use_comparison_documents.ts:115`
    calls its `present`. The comparison operations that start together share
    one check through `shareDeploymentCheck`, in
    `packages/viewer/src/shell/comparison_deployment_check.ts`.
  - The view states, the evidence, and the `sameDocument` marker come from
    the entry detail that the open tab loaded from its own deployment.
  - A static catalogue runs the check before it opens a comparison, under
    `docs/protocol/mokly-shell-fences.md:14-19`. An embedded viewer runs it
    only when it fetched the index from a URL. An object index runs no check,
    under `docs/protocol/mokly-viewer.md:69-73`.
  - After the viewer accepts a document, the pane frame loads the document's
    resources. In the Current pane they resolve to the replaceable files
    under `static/`, under `docs/protocol/mokly-comparison-panes.md:52-55`.
  - `tests/browser/comparison_deployment_fixture.ts:43-55` builds two
    deployments whose Current HTML differs by the text "New head content".
    `tests/browser/static_comparison_deployment.spec.ts:23-25` asserts that
    both deployments keep the same comparison URL. The spec checks the full
    page load at the next interaction. No test replaces the deployment
    between the check and the pane fetch.
  - `docs/protocol/mokly-export-delivery.md:17-19` asks the consumer to
    publish atomically or as an immutable host deployment. It says that the
    shell's deployment fence turns a mixed read into a full page load.
  - Mokly Cloud gives each publication its own host,
    `p-{publication UUID}.{catalogue domain}`, under
    `docs/protocol/cloud/catalogue-hosting.md:17`, and its stored files never
    change. So the race needs a host that replaces files in place, such as a
    generic static server.
  - Commit `f93afceaa` (PR #224, 2026-10-29) added the deployment file, the
    deployment check, and the content ids of entry details, to fence reads
    from replaced static deployments.
  - The Current stage frames have the same gap on `origin/main`, which
    [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md)
    records.
- **Problem:** When a host that replaces files in place replaces them after
  the deployment check answers, the pane fetch can read the replacement
  HTML. The viewer accepts that HTML with the comparison evidence of the old
  tab. The Current pane's stylesheets, images, fonts, and nested frames load
  from `static/` after the viewer accepts the document, so a replacement in
  that window mixes deployments too.
- **Screenshot:** None, because no run has replaced a deployment between the
  check and the pane fetch yet.
- **Impact if no action:** A reviewer can see and act on HTML from another
  deployment than the one that the comparison evidence describes.
- **Root question:** How does a pinned comparison show only the files of the
  deployment whose detail supplies its evidence: each pane's document, and
  the stylesheets, images, fonts, and nested frames that the pane loads?
- **Options:**
  - **A.** Run the deployment check again after the viewer reads new pane
    documents and before it accepts them. Give `present` the shared check of
    `comparison_deployment_check.ts`, at its call in
    `use_comparison_documents.ts:115`. Add a regression test that replaces
    the deployment between the check and the pane fetch. It adds one
    deployment read when new panes load. It leaves the Current pane's
    resources, which load after acceptance, in the same race. Effort: Medium.
  - **B.** Record the digest of each current document in its entry detail,
    and verify the fetched bytes before the viewer shows them. It adds a
    field beside `sameDocument` in the Entry Detail section of
    `docs/protocol/mokly-shell-delivery.md`, and a compatibility rule in
    `docs/protocol/mokly-format-versions.md`. The browser hash needs
    WebCrypto, which plain-HTTP origins other than `localhost` lack. It binds
    documents, not their resources. Effort: Medium.
  - **C.** Bind the viewer to a deployment-specific immutable origin, or a
    deployment path inside the output, for documents and their resources.
    It changes the static hosting contract of
    `docs/protocol/mokly-export-delivery.md`. It also closes the gap of the
    Current stage frames. Effort: Large.
  - **D.** Do A. Also run the deployment check once more after the pane
    frames of the selection have loaded. On a change, the
    shell performs a full page load, and an embedded host gets one
    `onError`. It covers the stylesheets, images, fonts, and nested frames
    from `static/`. It costs one more deployment read than A for each new set
    of panes. A mixed pane stays visible until the second check answers.
    Lazy images that load later are not covered. Effort: Medium.
  - **E.** The build writes the `documentKey` of each view into the frame
    probe parts of its current document. The viewer compares it with the
    index record before it accepts a document. The bytes of every current
    document change once, and the frame probe contract and its fixtures
    change. It binds the inputs of a document, not its resources, and it
    needs no deployment file. Effort: Medium.
  - **F.** The viewer fetches every resource that a pane references, uses
    `blob:` copies of them, and then runs the check. The viewer needs its own
    walk of each pane's stylesheets, images, fonts, and nested frames, beside
    the closure walk of the build. It must rewrite those addresses in the
    pane document and in its stylesheets, and it holds the bytes of every
    resource in memory. An embedded host must also allow `blob:` sources in
    its Content Security Policy. Effort: Large.
- **Left out:**
  - Rely on atomic replacement alone. A replacement can be atomic and still
    fall between two requests.
  - Restore the after copies in the generation. It reverses the user
    decision of 2026-11-30 that the after side reads the current page.
  - Accept the race, as the Current stage frames do now. It fails the goal.
  - Prefetch the pane documents before the check. It pins nothing.
- **Wider fix:** C. It binds each document and resource to one deployment,
  also for the Current stage frames. B binds only the pane HTML, and its
  browser hash needs WebCrypto.
- **Previous examples:** Commit `f93afceaa` (PR #224) added the deployment
  check and the content ids of entry details to fence reads from replaced
  static deployments.
- **Related:**
  - [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md):
    the same race for the Current stage frames. C here is option C there, so
    one change closes both gaps. Neither item waits for the other.
  - [viewer-credential-rule.md](./viewer-credential-rule.md): the same
    request file, `packages/viewer/src/shell/comparison_request.ts`, and the
    credential rule of pane reads. The reads that options A, D, and F add
    follow the credential rule that that item decides. Neither item waits
    for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): the
    same loader, `packages/viewer/src/shell/comparison_documents.ts:129-133`,
    where one missing pane document fails the whole row. That item decides
    which before snapshots exist. Neither item waits for the other.
- **Recommendation:** D. A leaves the Current pane's stylesheets and images
  in the same race, and D closes it for the resources that load with the
  pane, with no change of a wire format or a hosting contract. C protects
  best, at a larger cost.
- **Action:** ask the user, because each fix adds a new deployment fence, a
  frame probe field, or a change of the hosting contract, at a boundary that
  no requirement covers, and the options have real trade-offs.
