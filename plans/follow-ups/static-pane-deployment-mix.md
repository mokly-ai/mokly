# Static comparisons can mix two deployments

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from finding 1 of round 1 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`, and
  its finding check. Corrected on 2026-12-02 after round 2 of that review:
  option D names the requests that start after its check, option A needs a
  fresh deployment read, option G watches the later loads, and the fence
  clause of the static delivery page is the guarantee that the options keep. On
  2026-12-02 the user chose option C, as its own change.
- **Location:** `packages/viewer/src/shell/comparison_request.ts:44` and
  `:81`, `packages/viewer/src/shell/comparison_selection.ts:105-110`,
  `packages/viewer/src/shell/comparison_documents.ts:130`,
  `packages/viewer/src/shell/use_comparison_documents.ts:115`,
  `packages/viewer/src/shell/comparison_deployment_check.ts:22`,
  `docs/protocol/mokly-comparison-panes.md:37-40`,
  `docs/protocol/mokly-export-delivery.md:19-21`,
  `docs/protocol/mokly-shell-fences.md:17-26`,
  `docs/protocol/mokly-comparison-serving.md:153-156`, and
  `docs/protocol/mokly-selected-comparisons.md:46-49`.
- **Reason:** On 2026-12-02 the user chose option C as its own change, which
  needs its own plan and two user decisions first.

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
    `packages/viewer/src/shell/comparison_deployment_check.ts`. That function
    keeps the first answer of its check for every caller, at line 22, so a
    later caller of the shared check reads no new deployment file.
  - The view states, the evidence, and the `sameDocument` marker come from
    the entry detail that the open tab loaded from its own deployment.
  - A static catalogue runs the check before it opens a comparison, under
    `docs/protocol/mokly-shell-fences.md:19-21`. It runs the check again on
    each change of the shown views or the mode of an open comparison, once
    for each change and not once for each row, under
    `docs/protocol/mokly-shell-fences.md:21-22`. An embedded viewer runs it
    only when it fetched the index from a URL, so an object index runs no
    check, under `docs/protocol/mokly-shell-fences.md:24-25`.
  - The section Fetch And Fences of `docs/protocol/mokly-shell-fences.md`,
    at lines 17-26, holds the deployment-file triggers. The viewer, export and
    viewer guide pages link it and do not restate them. So the deployment
    checks of A, D, and G here edit that section as new triggers.
  - That section holds both comparison triggers: the check before it opens
    a comparison, and the check on a change of the shown views or the mode
    of an open comparison. The viewer makes the first in `requestComparison`,
    at `packages/viewer/src/shell/comparison_request.ts:45`, and the second
    in `renewComparison`, at `:88`.
    `docs/protocol/mokly-comparison-serving.md:153-156` and
    `docs/protocol/mokly-selected-comparisons.md:46-49` restate both
    triggers, so a new comparison trigger edits those two pages too.
    [comparison-pages-restate-deployment-trigger.md](./comparison-pages-restate-deployment-trigger.md)
    records them, and its option A replaces those two statements with a link
    to that section.
  - After the viewer accepts a document, the pane frame loads the document's
    resources. In the Current pane they resolve to the replaceable files
    under `static/`, under `docs/protocol/mokly-comparison-panes.md:37-40`.
  - Some pane requests start long after the pane loads: lazy images and
    frames, and images and fonts that a hover or focus rule starts. Pane
    frames take pointer hover, because
    `packages/ui/src/comparison-pane/comparison-pane.css:46-48` turns off
    pointer events only on the spacer.
  - `tests/browser/comparison_deployment_fixture.ts:43-55` builds two
    deployments whose Current HTML differs by the text "New head content".
    `tests/browser/static_comparison_deployment.spec.ts:23-25` asserts that
    both deployments keep the same comparison URL. The spec checks the full
    page load at the next interaction. No test replaces the deployment
    between the check and the pane fetch.
  - `docs/protocol/mokly-export-delivery.md:19-21` asks the consumer to
    publish atomically or as an immutable host deployment. It says that the
    shell's deployment fence turns a mixed read into a full page load. That
    clause is the guarantee that each option of this item keeps. Since
    2026-12-02 the status line of that page says that the fence does not
    catch a replacement after its check yet, and it links this item and
    [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md).
  - Mokly Cloud gives each publication its own host,
    `p-{publication UUID}.{catalogue domain}`, under
    `docs/protocol/cloud/catalogue-hosting.md:16`, and its stored files never
    change. So the race needs a host that replaces files in place, such as a
    generic static server.
  - Commit `f93afceaa` (PR #224, 2026-10-29) added the deployment file, the
    deployment check, and the content ids of entry details, to fence reads
    from replaced static deployments.
  - The Current stage frames have the same gap on `origin/main`, which
    [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md)
    records.
  - On 2026-12-02 the user chose option C as its own change, so that each
    static deployment keeps its own fixed addresses. The plan of that change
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
        catalogue v11, under `docs/protocol/mokly-format-versions.md:93`.
        Its receiver answers HTTP 426 to a version that it does not
        support, under line 90 of that page. So its gate changes too.
      - The layout rule of `docs/protocol/mokly-format-versions.md`
        (Comparison Generation Layout), which takes no number. An earlier
        viewer then reads the new layout, and each request for a moved file
        fails. The rule records a user decision of 2026-12-01. That decision
        rejected a new number, because the viewer then rejects stored
        publications, and Mokly Cloud refuses or cannot show uploads from
        released CLIs.
- **Problem:** When a host that replaces files in place replaces them after
  the deployment check answers, the pane fetch can read the replacement
  HTML. The viewer accepts that HTML with the comparison evidence of the old
  tab. The Current pane's stylesheets, images, fonts, and nested frames load
  from `static/` after the viewer accepts the document, and some start much
  later, so a replacement in that window mixes deployments too.
- **Screenshot:** None, because no run has replaced a deployment between the
  check and the pane fetch yet.
- **Impact if no action:** A reviewer can see and act on HTML from another
  deployment than the one that the comparison evidence describes.
- **Root question:** How does a pinned comparison show only the files of the
  deployment whose detail supplies its evidence: each pane's document, and
  the stylesheets, images, fonts, and nested frames that the pane loads?
- **Options:**
  - **A.** Run a fresh deployment check after the viewer reads new pane
    documents and before it accepts them, in `present`, at its call in
    `use_comparison_documents.ts:115`. The shared check of
    `comparison_deployment_check.ts` keeps its first answer, so `present`
    needs its own read of the deployment file. Add a regression test that
    replaces the deployment between the check and the pane fetch. It adds one
    deployment read when new panes load. It covers only the hosts that run
    the deployment check: a static catalogue, and an embedded viewer that
    fetched its index from a URL. It leaves the Current pane's resources,
    which load after acceptance, in the same race. Effort: Medium.
  - **B.** Record the digest of each current document in its entry detail,
    and verify the fetched bytes before the viewer shows them. It adds a
    field beside `sameDocument`, which the section Same Document of
    `docs/protocol/mokly-entry-details.md:84-100` defines, and a
    compatibility rule in
    `docs/protocol/mokly-format-versions.md`. The browser hash needs
    WebCrypto, which plain-HTTP origins other than `localhost` lack. It binds
    documents, not their resources. Effort: Medium.
  - **C.** Bind the viewer to a deployment-specific immutable origin, or a
    deployment path inside the output, for documents and their resources.
    It changes the static hosting contract of
    `docs/protocol/mokly-export-delivery.md`. It also closes the gap of the
    Current stage frames. Effort: Large.
  - **D.** Do A. Also run a fresh deployment check after the pane frames of
    the selection have loaded. On a change, the shell performs a full page
    load, and an embedded host gets one `onError`.
    - It covers the requests that end before that check: the stylesheets,
      images, fonts, and nested frames that load with the pane from
      `static/`.
    - It does not cover a request that starts after the check, such as a
      lazy image or frame, or an image or a font that a hover or focus rule
      starts.
    - Like A, it covers only the hosts that run the deployment check.
    - It costs one more deployment read than A for each new set of panes. A
      mixed pane stays visible until the second check answers. Effort:
      Medium.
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
  - **G.** Do D. After the check that follows the pane load, also watch the
    later resource loads of each pane frame through the resource timing
    entries of that frame, and run a fresh deployment check after each later
    load. It covers a request that starts after the check, such as an image
    that a hover rule starts. A mixed resource stays visible until that check
    answers, and each later load costs one deployment read. Risk: a browser
    check must first show that the parent sees the loads that CSS starts in a
    script-disabled `srcdoc` frame. Effort: Medium.
- **Left out:**
  - Rely on atomic replacement alone. A replacement can be atomic and still
    fall between two requests.
  - Restore the after copies in the generation. It reverses the user
    decision of 2026-11-30 that the after side reads the current page.
  - Accept the race, as the Current stage frames do now. It fails the goal.
  - Prefetch the pane documents before the check. It pins nothing.
- **Wider fix:** C. It binds each document and resource to one deployment,
  also a request that starts after any check, and also for the Current stage
  frames. B binds only the pane HTML, and its browser hash needs WebCrypto.
- **Previous examples:** Commit `f93afceaa` (PR #224) added the deployment
  check and the content ids of entry details to fence reads from replaced
  static deployments.
- **Related:**
  - [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md):
    the same race for the Current stage frames. C here is option C there, so
    one change closes both gaps. Neither item waits for the other.
  - [unread-comparison-snapshots.md](./unread-comparison-snapshots.md): the
    same loader, `packages/viewer/src/shell/comparison_documents.ts:129-133`,
    where one missing pane document fails the whole row. That item decides
    which before snapshots exist. Neither item waits for the other.
  - [generation-layout-requirement.md](./generation-layout-requirement.md):
    it asks which result an earlier viewer gets when a later layout omits or
    moves files. The deployment-folder form of C moves the documents and
    their resources, and the plan of C asks the user the version rule above.
    Neither item waits for the other.
  - [private-comparison-fonts-load-without-cookie.md](./private-comparison-fonts-load-without-cookie.md):
    a weak link, the same mechanism. Its option D fetches the protected
    resources of a pane through the host transport, as option F here fetches
    every resource. Neither answer depends on the other.
  - [snapshot-resource-copies.md](./snapshot-resource-copies.md): its skip
    list and its rewritten snapshots make before panes read current files
    under `static/`, the reads that can mix two deployments here. Neither
    item waits for the other.
  - The deleted item `private-comparison-after-read-unchecked.md`
    checked the same after read of #667. The element inspection change, #808, closed it: the app's host transport reads each pane document of a private comparison with the catalogue cookie, and `packages/app/src/_tests_/viewer/access.spec.ts:64-87` records each such read under `/mokly-viewer/diffs/` and `/static/mokly-generated/`, which the step at `:156-174` checks. That check selects
    the after read by its path under `/static/mokly-generated/`, which C
    here moves, so the check then follows the new path.
  - [static-tabs-mix-held-details.md](./static-tabs-mix-held-details.md):
    the same cause. In both items a static host replaces files that an open
    tab reads after its deployment check, or with no check. Its option B, a
    preview address unique to each deployment, is option C here. Its
    option C, a document key in each preview page, is close to option E
    here. One change of C here also gives its option B. Neither item waits
    for the other.
  - [cloud-comparison-check-after-deploy.md](./cloud-comparison-check-after-deploy.md):
    a weak link with the same cause. The pinned after pane and the before
    pane of a marked view read the current document from the origin root.
    That item checks those reads on Mokly Cloud after a deploy, and this item
    handles a static host that replaces its files between them. Neither item
    waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    that item holds the user question about the conflicting fixes of
    `static-stage-frame-deployment-mix.md` and
    `static-tabs-mix-held-details.md`, so a branch asks the user before it
    applies either fix.
  - [comparison-pages-restate-deployment-trigger.md](./comparison-pages-restate-deployment-trigger.md):
    the same fact. Its option A replaces the comparison triggers of the two
    comparison pages with a link to the section Fetch And Fences of
    `docs/protocol/mokly-shell-fences.md`, which states them. After it, a new
    comparison trigger of A, D or G here edits only that section. Neither
    item waits for the other.
  - [mcp-pictures-can-mix-two-serve-states.md](./mcp-pictures-can-mix-two-serve-states.md):
    the third case of this class, added on 2026-12-11: a `render_entry`
    picture of the Mokly MCP server can load a later Serve state than its
    caption names. Its option C binds a capture to one Serve revision. One
    design of state-bound addresses can serve that item and the comparison panes here, so
    decide the form of C with that item in mind. Neither item waits for the
    other.
- **Recommendation:** C. The user chose C on 2026-12-02: each deployment
  keeps its own fixed addresses, so an open tab reads only the files of its
  own deployment, also in a request that starts after any check. The agent
  had recommended D, which closes only the requests that end before its
  check.
- **Action:** decide after merge, because C, which the user chose on 2026-12-02, needs two more answers of the user first: its form, a separate origin or a deployment folder, and the version rule for an earlier viewer.
- **Done when:** C is merged. The status line of
  `docs/protocol/mokly-export-delivery.md` no longer names the comparison
  panes.
