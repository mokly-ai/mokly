# Hosted document requests check the probe twice

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, review round 2,
  finding 11.
- **Location:**
  - `crates/mokly-server/src/backend_render.rs:122-149`, `Renders::settle`,
    and `:187-204`, `Renders::check_artifact`, which calls
    `frame_probe::check` at line 196 when Serve has a host origin.
  - `crates/mokly-server/src/backend_render.rs:210-246`,
    `GraphDocuments::render`, which settles the render and then calls the
    `deliver` closure under the render gate of the route.
  - `crates/mokly-server/src/backend_render.rs:214`, the `deliver` closure
    of `GraphDocuments::render`, which takes the `Arc<Artifact>` of the
    render.
  - `crates/mokly-server/src/backend.rs:152-154`, `Documents::generated`,
    which passes `GraphDocuments::document_file` as that closure, and
    `:155-160`, `Documents::element_map`, which uses the same `render` and
    needs only the verdict.
  - `crates/mokly-server/src/background_read.rs:77`, `Miss::complete`, and
    `:113`, `GraphDocuments::read_background`, the two background callers of
    `Renders::settle`. They need only the verdict.
  - `crates/mokly-server/src/backend_document.rs:15-41`,
    `GraphDocuments::document_file`, which calls `frame_probe::inject` at
    line 25 when Serve has a host origin.
  - `crates/mokly-server/src/backend_preview.rs:17-27`,
    `GraphDocuments::preview_document`, which calls `document_file` for the
    HTML document of each temporary preview.
  - `crates/mokly-static/src/frame_probe.rs:49-73`, `check`, `:76-143`,
    `inject`, which calls `check` at line 77, `:151-191`, `links`, and
    `:207-222`, `head`.
  - `crates/mokly-static/src/assembly_views.rs:156`, where the static build
    calls `inject` for each view.
  - `crates/mokly-static/src/_tests_/frame_probe_tests.rs`, the tests of
    `check` and `inject`. `crates/mokly-server/src/_tests_/render_state_tests.rs`
    and `crates/mokly-server/tests/http/host_verdict_tests.rs`, the tests of
    the hosted probe verdict in Serve.
- **Reason:** The cost is one extra walk of a document tree, and nobody
  measured it, so the fix can wait for the merge of the branch that added
  `check`.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Frame probe:** the script and its map that Serve adds to each current
    document and each preview HTML document when Serve has a host origin.
    A host page on another origin uses it to mount the document.
  - **Host origin:** the one origin of a host page that may read, frame, and
    call Serve, under `docs/protocol/mokly-serve-host.md`.
  - **Probe check:** `frame_probe::check` in `mokly-static`. It walks the
    whole document tree once. It refuses a document that holds a reserved
    frame probe attribute, `data-mokly-frame-probe` or
    `data-mokly-frame-probe-link`, and a document without a `head`.
  - **Settle:** `Renders::settle`, the only writer of the usage and the
    render result of a route. It runs under the render gate of the route.
- **Background:**
  - With a host origin, a document that fails the probe check is a failed
    render of its view: the view gets `unavailable` usage, the build state
    lists it as failed, and its document and element map requests answer 500. Cal chose this on 2026-12-10, and
    `docs/protocol/mokly-serve-host.md`, section "Frame Probe", states it.
  - So `Renders::settle` runs the probe check for every hosted render: a
    background lookup, a background miss, an element map request, and a
    document request. Background renders and element map requests need only
    the verdict. A document request also needs the HTML with the probe.
  - `frame_probe::inject` builds that HTML. It runs `check` first, at
    `frame_probe.rs:77`. Then it clones the tree, walks it in `links`, and
    walks it again in `head` to add the probe. On `main` at `8066064e9`,
    `inject` had no separate `check`: `links` refused a reserved attribute
    inside its own walk, and `head` refused a document without a head.
- **Problem:** A hosted document request walks the same tree twice for the
  probe check: once in `Renders::settle`, and once more in `inject`, which
  `document_file` calls. Both walks run under the render gate of the route.
  Since `inject` runs `check` as a separate walk, each static build view and
  each hosted preview also walks its document once more than on `main`.
- **Impact if no action:** Each hosted document request spends one more
  full tree walk under the render gate, so another request for the same
  route waits longer. Each static build view and each hosted preview spends
  one more walk too.
- **Root question:** How can Serve and the static build apply the frame probe
  rules to a document with one walk of its tree, and still record the probe
  verdict before Serve answers?
- **Options:**
  - **A.** Use the injector as the check when settlement needs the HTML.
    `GraphDocuments::render` tells `Renders::settle` that the caller is a
    document request. Then settle runs `inject` in place of `check`, records
    its verdict, and passes the bytes to delivery, so `document_file` does
    not run `inject` again. The `deliver` closure of `render` then takes
    those bytes as well as the artifact. Callers that need only a verdict
    keep `check`: the element map request and the two background callers.
    `preview_document` does not settle, so it keeps `document_file` with
    `inject`. Add a Serve test that a hosted document request still answers
    the probed bytes and still records a refusal. The change stays in
    `mokly-server` and changes no interface between crates. It does not
    remove the extra walk of the static build and the previews. Effort:
    Medium.
  - **B.** Make validation return a value tied to the document that it
    checked, for example a checked document type that only `check` creates.
    Delivery inserts the probe from that value, without a second check. The
    static build and the previews get the same value through validation.
    This changes the public API of `mokly-static::frame_probe`. Effort:
    Medium.
  - **C.** Change nothing. Each hosted document request keeps the extra
    walk. Effort: Small.
  - **D.** Apply the rules inside the walks of `inject` again, as on `main`:
    `links` refuses a reserved attribute, and `head` refuses a document
    without a head. Keep one shared rule for each element, which `check` and
    the walks of `inject` both call. Add a table test that runs `check` and
    `inject` on the same cases and expects the same verdict. This removes
    the extra walk of the static build and the previews. Risk: two walks
    apply the rules, so a later change can make them differ. Effort: Small.
  - **E.** Keep the probe verdict with each cached artifact, so that no
    render of a cached document checks it again. `Artifact` in
    `crates/mokly-graph/src/cache.rs:20-31` gets a field. `inject` takes that
    verdict and skips its own `check`, so delivery walks the tree only to
    add the probe. `mokly-static`
    depends on `mokly-graph`, so the verdict type moves below
    `mokly-static`, for example into `mokly-graph` or `mokly-html`. Effort:
    Large.
- **Left out:** Removing the check from the public `inject` would leave the
  static build and the previews without validation. A second cache that
  shares the verdict within one request adds retention and eviction work for
  one walk.
- **Wider fix:** E. A verdict kept with the artifact removes every repeated
  check of a cached document, in Serve and in the static build. It is Large,
  so it waits for a measured cost.
- **Previous examples:** `plans/follow-ups/duplicate-head-closure-walk.md`,
  where a closure read walks the closure of a view twice because the first
  call discards its result.
- **Related:**
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same code. That
    item may change `Renders::settle` and the render record. The change that
    lands second keeps one probe check for each settled render.
  - `plans/follow-ups/frame-probe-script-follows-an-authored-base.md`: the
    same `inject`, `head`, and `document_file`. That item says that a new
    refusal in `inject` must go into `check` too. Option D here moves the
    rules back into the walks of `inject`, so the change that lands second
    keeps `check` and `inject` on the same rules.
  - `plans/follow-ups/frame-probe-trusts-any-framing-origin.md`: the same
    `inject` and `document_file`. Its option C passes the host origin into
    `inject` through `document_file`. Option A here runs `inject` inside
    `Renders::settle`, so `settle` would then need the host origin too.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same render
    gate. Its fix must keep each call of `Renders::settle` under the gate of
    the route. Option A here changes `GraphDocuments::render` and `settle`,
    so the change that lands second keeps that rule.
  - `plans/follow-ups/rebuild-misses-verdict-after-install.md`: the same
    code. Its option A shares the render record of a reused view across a
    rebuild, and its tests sit beside the hosted verdict tests. The change
    that lands second keeps one probe check for each settled render.
  - `plans/follow-ups/native-html-head-usage-overhead.md`: a weak link. It
    notes that `settle` runs `frame_probe::check` once for each view of the
    background pass. Options A and E change that walk.
  - `plans/follow-ups/disconnected-render-failure-never-printed.md`: the same
    code, `GraphDocuments::render`. Its option B prints each failed render
    in the job. The change that lands second keeps one print for each failed
    render.
  - Neither item waits for the other in each case above.
- **Recommendation:** A. It removes the extra walk under the render gate,
  which is the cost on the path of a request, in files of `mokly-server`
  only. D can follow for the static build and the previews.
- **Action:** fix after merge, apply A, because the cost is one tree walk
  under the route gate and A is Medium.
