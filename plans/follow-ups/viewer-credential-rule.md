# Viewer READMEs and a comment misstate credentials

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-01, from the branch `calummoore/mokly-viewer-responsibilities`: outside the scope of the options check of the plan for the viewer's leftover layers. Rewritten on 2026-12-02 in the index 11 branch and after round 2 of `calummoore/comparison-copies-by-reference-nvrk`: the user decided the credential rule on 2026-11-12, so the item no longer needs a decision.
- **Location:** `packages/viewer/README.md:206-207`, `packages/viewer/src/previews/README.md:28`, `packages/viewer/src/catalogue/sources.ts:68` and `:76`, `docs/protocol/mokly-shell-fences.md:61-66`, `docs/protocol/mokly-comparison-panes.md:30-34`, `packages/viewer/src/standalone/data_source.ts:34-37`, `packages/viewer/src/standalone/shell.tsx:139-141`, `packages/viewer/src/shell/comparison_request.ts:58` and `:101`, `packages/viewer/src/previews/presentation.ts:174`, and `packages/viewer/src/previews/request.ts:159-164`.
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
    #289 (`b1c6d6be4`). `docs/protocol/mokly-shell-fences.md:61-66` records
    it. The standalone shell sends `credentials: "same-origin"` with every
    read, and an embedded viewer sends `credentials: "omit"`. The decision
    rejected `omit` for the standalone shell, because a private preview proxy
    then rejects every read after the page loads.
  - `docs/protocol/mokly-comparison-panes.md:30-34` gives pane documents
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
      `packages/viewer/src/catalogue/sources.ts:76`, and pinned pane
      documents with `omit`, at `packages/viewer/src/previews/presentation.ts:174`.
  - So the standalone shell sends `same-origin` in Serve and in a static
    build: with the index, the details, the deployment file, the live
    routes, the Serve selection and its renewal, and the pane and preview
    documents.
  - `packages/viewer/README.md:206-207` says that the viewer "reads no
    cookie, and uses no ambient credential".
  - `packages/viewer/src/previews/README.md:28` says that `renewPreview`
    omits credentials. `renewPreview`, at
    `packages/viewer/src/previews/request.ts:159-164`, asks for `omit`, but
    the comparison environment of the standalone shell sends `same-origin`.
  - The doc comment of `fetchJson`, at
    `packages/viewer/src/catalogue/sources.ts:68`, says "An ordinary
    same-origin GET without custom headers or credentials". `fetchJson` asks
    for `omit` at line 76, but in the standalone shell `ownOriginFetch`
    replaces that with `same-origin`.
  - Serve reads no cookie. It checks only the origin and a token header, in
    `crates/mokly-server/src/security.rs:23-34`.
- **Problem:** Two READMEs and one doc comment misstate the recorded rule.
  `packages/viewer/README.md:206-207` promises no ambient credential, and
  `packages/viewer/src/previews/README.md:28` and
  `packages/viewer/src/catalogue/sources.ts:68` say that `renewPreview` and
  `fetchJson` send none. The standalone shell sends `same-origin` with every
  read.
- **Impact if no action:** A reader of the READMEs trusts a promise that the
  standalone shell breaks on purpose. A later change that follows the README
  can make every read fail behind a private preview proxy.
- **Root question:** How do the viewer READMEs and doc comments describe the
  credentials that each viewer request sends?
- **Options:**
  - **A.** Correct both READMEs. In `packages/viewer/README.md:206-207`, say
    that the standalone shell sends same-origin credentials with every read,
    in Serve and in a static build, and that an embedded viewer sends none.
    Link the [shell fetch rules](../../docs/protocol/mokly-shell-fences.md#fetch-and-fences),
    the home of the decision, in place of a credential promise of the README.
    In `packages/viewer/src/previews/README.md:28`, say that `renewPreview`
    asks for no credentials, and that the standalone shell sends same-origin
    credentials. In the doc comment of `fetchJson`, at
    `packages/viewer/src/catalogue/sources.ts:68`, say that it asks for no
    credentials and that the fetch of the caller can set them. It changes
    no code. Risk: each request site still sets its own mode, so a new
    request can pick the wrong mode, and the READMEs must follow each site.
    Effort: Small.
  - **B.** Make every viewer request omit credentials, and edit
    `docs/protocol/mokly-shell-fences.md:61-66` and
    `docs/protocol/mokly-comparison-panes.md:30-34`. It reverses the user's
    decision of 2026-11-12. A private preview proxy then rejects every read
    of the standalone shell after the page loads. Effort: Medium.
  - **C.** Do A, and give each host one credential mode that its fetch applies to every request. Effort: Medium.
    - The standalone fetches keep same-origin. The embedded fetch at `environment.ts:50` and the default fetch of `fetchJson` at `sources.ts:74` set `omit`.
    - Remove the request-site modes at `sources.ts:76`, `request.ts:162`, `presentation.ts:174`, and `comparison_request.ts:58` and `:101`. Send the live render and the expiry HEAD of `live_source.ts:52-77` through `ownOriginFetch`.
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
  - `plans/follow-ups/viewer-readme-passes-300-lines.md`: the same file. It splits `packages/viewer/README.md`, and it cites this item for the sentence at lines 206-207. The branch that lands second moves or rewrites that sentence.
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
    it states the same rule at lines 20-21. Its option B adds a host
    transport for every read of an embedded viewer, which changes the text
    "an embedded viewer sends none" that A here writes into the README. If
    that option lands first, A here describes the transport. Neither item
    waits for the other.
  - [private-comparison-overlay-blocks-current.md](./private-comparison-overlay-blocks-current.md):
    its Background, at line 22, relies on the standalone `same-origin` rule
    that B here reverses. Neither item waits for the other.
  - [record-position-text-rule.md](./record-position-text-rule.md): a weak link, the same page at other lines. Its option D gives the Fail-Closed row at `docs/protocol/mokly-shell-fences.md:82` the term "a position that names no record". Neither item waits for the other.
  - [private-comparison-after-read-unchecked.md](./private-comparison-after-read-unchecked.md):
    the same rule. Its lines 48-55 state that the comparison and
    removed-preview reads of the embedded viewer send no credentials, with
    `omit` in pinned delivery. C here moves that mode out of
    `packages/viewer/src/previews/presentation.ts:174` into the fetch of the
    embedded host. Neither item waits for the other.
- **Recommendation:** The index 11 branch proposed C on 2026-12-02 to
  centralize the rule. The #667 review proposed A on 2026-12-02 to correct
  the docs and comment without changing request sites. Both apply the
  credential policy of 2026-11-12.
- **Action:** fix after merge. Correct the docs under the recorded rule.
  The choice of a direct fix or a shared request implementation remains with
  this follow-up.
