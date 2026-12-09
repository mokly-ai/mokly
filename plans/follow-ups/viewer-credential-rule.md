# A viewer README and a comment misstate credentials

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-01, from the branch `calummoore/mokly-viewer-responsibilities`: outside the scope of the options check of the plan for the viewer's leftover layers. Updated on 2026-12-01 after the decision on the host transport. Rewritten on 2026-12-02 in the index 11 branch and after round 2 of `calummoore/comparison-copies-by-reference-nvrk`: the user decided the credential rule on 2026-11-12, so the item no longer needs a decision. Updated on 2026-12-02 on the branch `calummoore/element-inspection-answered-follow-ups-b9o4`: the **Related** link to the deleted item of the private comparison overlay went, because that overlay is gone.
- **Location:** `packages/viewer/README.md:217-218`, `packages/viewer/src/catalogue/sources.ts:68` and `:76`, `docs/protocol/mokly-shell-fences.md` (Fetch And Fences and Host Transport), `docs/protocol/mokly-comparison-panes.md` (Presentation), `packages/viewer/src/standalone/data_source.ts:34-37`, `packages/viewer/src/standalone/shell.tsx:139-141`, `packages/viewer/src/shell/comparison_request.ts:58` and `:101`, `fetchDocument` in `packages/viewer/src/previews/presentation.ts`, and `renewPreview` in `packages/viewer/src/previews/request.ts`.
- **Reason:** Each line to fix is an unchanged line of the branch that found it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Standalone shell:** the viewer page that `mokly serve` and a static
    build serve from their own origin.
  - **Embedded viewer:** a `@mokly/viewer` instance that a host application
    mounts with an index object or an index URL.
  - **Pinned delivery:** a comparison that reads the generation that the
    index's `comparisonUrl` names, as in a static build. Live delivery is a
    comparison that Serve prepares on request.
- **Background:**
  - On 2026-11-12 the user chose the credential rule, as decision 1A of PR
    #289 (`b1c6d6be4`). The "Fetch And Fences" section of `docs/protocol/mokly-shell-fences.md` records
    it. The standalone shell sends `credentials: "same-origin"` with every
    read, and an embedded viewer sends `credentials: "omit"`. The decision
    rejected `omit` for the standalone shell, because a private preview proxy
    then rejects every read after the page loads.
  - The "Presentation" section of `docs/protocol/mokly-comparison-panes.md` gives pane documents
    `omit` in pinned delivery and `same-origin` in live delivery. The
    standalone shell sends `same-origin` for both.
  - The code follows the rule:
    - `ownOriginFetch`, at `packages/viewer/src/standalone/data_source.ts:34-37`,
      sends `same-origin` with each standalone read of the index, the
      details, and the live routes.
    - The comparison environment of the standalone shell, at
      `packages/viewer/src/standalone/shell.tsx:139-141`, sends `same-origin`
      with each comparison and preview request, also when the request asks
      for `omit`.
    - The Serve selection and its renewal ask for `same-origin` themselves,
      at `packages/viewer/src/shell/comparison_request.ts:58` and `:101`.
    - An embedded viewer reads a URL index and its details with `omit`, at
      `packages/viewer/src/catalogue/sources.ts:76`. It also uses `omit` for
      pinned pane documents by default, through `fetchDocument`.
  - On 2026-12-01 Cal chose an optional host transport for element maps,
    comparison documents, and previous versions. The host chooses the
    credentials for those reads. The "Host Transport" section of
    `docs/protocol/mokly-shell-fences.md` gives the rule. The viewer now
    reads element maps, through `fetchElementMap` in
    `packages/viewer/src/catalogue/element_map_fetch.ts`. Without a
    transport, an embedded viewer reads a map with `omit`. The standalone
    shell reads a map with `same-origin`
    (`packages/viewer/src/shell/store.tsx:182`).
  - So the standalone shell sends `same-origin` in Serve and in a static
    build: with the index, the details, the deployment file, the live
    routes, the Serve selection and its renewal, the element maps, and the
    pane and preview documents.
  - `packages/viewer/README.md:217-218` says that the viewer "reads no
    cookie, and uses no ambient credential".
  - `renewPreview` asks for `omit`. The standalone shell sends `same-origin`,
    as `packages/viewer/src/previews/README.md` now states.
  - The doc comment of `fetchJson`, at
    `packages/viewer/src/catalogue/sources.ts:68`, says "An ordinary
    same-origin GET without custom headers or credentials". `fetchJson` asks
    for `omit` at line 76, but in the standalone shell `ownOriginFetch`
    replaces that with `same-origin`.
  - Serve reads no cookie. It checks only the origin and a token header, in
    `crates/mokly-server/src/security.rs:27-42`. A proxy can still need its
    own cookie. Viewer code itself reads no cookies, as the viewer contract
    states.
- **Problem:** `packages/viewer/README.md:217-218` promises no ambient
  credential. The comment above `fetchJson` also says the request has no
  credentials. The standalone shell sends `same-origin` with every read.
- **Impact if no action:** A reader of the README trusts a promise that the
  standalone shell breaks on purpose. A later change that follows the README
  can make every read fail behind a private preview proxy.
- **Root question:** How do the viewer README and doc comment describe the
  credentials that each viewer request sends?
- **Options:**
  - **A.** Correct the README and comment. In `packages/viewer/README.md:217-218`, say
    that the standalone shell sends same-origin credentials with every read,
    in Serve and in a static build. The embedded viewer omits them by default.
    A host transport chooses the credentials of its reads.
    Link the [shell fetch rules](../../docs/protocol/mokly-shell-fences.md#fetch-and-fences),
    the home of the decision, in place of a credential promise of the README.
    In the doc comment of `fetchJson`, at
    `packages/viewer/src/catalogue/sources.ts:68`, say that it asks for no
    credentials and that the fetch of the caller can set them. It changes
    no code. Risk: each request site still sets its own mode, so a new
    request can pick the wrong mode, and the READMEs must follow each site.
    Effort: Small.
  - **B.** Make every viewer request omit credentials, and edit
    the fetch rules of `docs/protocol/mokly-shell-fences.md` and
    `docs/protocol/mokly-comparison-panes.md`. It reverses the user's
    decision of 2026-11-12. A private preview proxy then rejects every read
    of the standalone shell after the page loads. Effort: Medium.
  - **C.** Do A, and give each host one credential mode that its fetch applies to every request. Effort: Medium.
    - The standalone fetches keep same-origin. The embedded fetch at `environment.ts:50` and the default fetch of `fetchJson` at `sources.ts:74` set `omit`.
    - Remove the request-site modes at `sources.ts:76`, `request.ts:169`, `presentation.ts:185`, and `comparison_request.ts:58` and `:101`. Send the live render and the expiry HEAD of `live_source.ts:52-77` through `ownOriginFetch`.
    - Move the mode checks of `removed_preview_renewal.test.tsx:112-118`, `comparison_request.test.ts:28` and `sources.test.ts:108-110` to tests of each host's fetch.
    - No request changes, so the protocol pages stay as they are.
    - Cost: it edits about six source files and three tests. Risk: a request that does not go through the fetch of its host gets the browser default, `same-origin`, so an embedded read could then send credentials.
- **Left out:**
  - Change nothing. It fails the goal, because the READMEs and the requests
    disagree.
  - Describe only the live Serve requests. It leaves the reads of a static
    build out, so it fails the goal.
- **Wider fix:** C. Each host owns the mode once. A corrects the docs and comment under the current fetch rule.
- **Previous examples:** This item, from 2026-11-01: live Serve requests
  already sent `same-origin` while the README promised no ambient
  credential. PR #289 (`b1c6d6be4`, 2026-11-12) then changed every read of
  the standalone shell from `omit` to `same-origin`, for private preview
  proxies, and the README kept its promise.
- **Related:**
  - `plans/follow-ups/viewer-readme-passes-300-lines.md`: the same file. It splits `packages/viewer/README.md`, and it cites this item for the sentence at lines 217-218. The branch that lands second moves or rewrites that sentence.
  - [static-pane-deployment-mix.md](./static-pane-deployment-mix.md): the
    same request file, `packages/viewer/src/shell/comparison_request.ts`.
    Its options A, D, F, and G add deployment and pane reads, which follow
    the recorded shell fetch rule that A here describes. Neither item waits
    for the other.
  - [static-stage-frame-deployment-mix.md](./static-stage-frame-deployment-mix.md):
    its option A adds a deployment read, which follows the recorded shell
    fetch rule that A here describes. Both items name
    `docs/protocol/mokly-shell-fences.md`. Neither item waits for the other.
  - [private-catalogues-lose-changes-and-blocked-cookie-access.md](./private-catalogues-lose-changes-and-blocked-cookie-access.md):
    its option C needs the standalone `same-origin` rule that option B here
    reverses. The app already uses the transport that its former option B
    proposed. Neither item waits for the other.
  - `plans/follow-ups/private-comparison-overlay-leftovers.md`, same lines:
    it lists the stale facts of this item that a later branch updates.
  - [record-position-text-rule.md](./record-position-text-rule.md): a weak link, the same page at other lines. Its option D gives the Fail-Closed row at `docs/protocol/mokly-shell-fences.md:123` the term "a position that names no record". Neither item waits for the other.
  - The deleted item `private-comparison-after-read-unchecked.md`
    stated the same rule: the comparison and removed-preview reads of the
    embedded viewer send no credentials, with `omit` in pinned delivery. The
    element inspection change, #808, closed it, because the app's host
    transport now reads them with the catalogue cookie, under
    `docs/protocol/cloud/catalogue-hosting.md:204-206`. C here still moves
    the `omit` mode of `packages/viewer/src/previews/presentation.ts:185` into
    the fetch of the embedded host.
  - [direct-fetch-readers-leave-bodies-open.md](./direct-fetch-readers-leave-bodies-open.md): the same readers. `fetchJson` and `requestComparison` leave the body of a rejected answer open. Neither answer depends on the other.
  - [map-read-credentials-have-two-owners.md](./map-read-credentials-have-two-owners.md):
    the same rule. Its option D removes the store's mode at
    `packages/viewer/src/shell/store.tsx:182`, which **Background** here
    cites, and keeps the standalone `same-origin` rule in the read
    environment of the standalone shell. The change that applies D updates
    the pointer here. Neither item waits for the other.
- **Recommendation:** The index 11 branch proposed C on 2026-12-02 to
  centralize the rule. The #667 review proposed A on 2026-12-02 to correct
  the docs and comment without changing request sites. Both apply the
  credential policy of 2026-11-12.
- **Action:** fix after merge. Correct the docs under the recorded rule.
  The choice of a direct fix or a shared request implementation remains with
  this follow-up.
