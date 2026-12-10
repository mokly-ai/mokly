# A disconnected render failure is never printed

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, the fix checks
  of review round 3, the check of finding 13, new problem 1.
- **Location:**
  - `crates/mokly-server/src/backend_render.rs:210-245`,
    `GraphDocuments::render`, the blocking job of a document request and an
    element map request. Lines 236-241 print the error only for a probe
    refusal, through `self.renders.probes.diagnostics()`.
  - `crates/mokly-server/src/backend_render.rs:122-149`, `Renders::settle`,
    which stores the failure text of each failed render in the render record
    at lines 136-147.
  - `crates/mokly-server/src/backend_render.rs:249-255`,
    `GraphDocuments::background_document`, and
    `crates/mokly-server/src/background_read.rs:88-90`,
    `GraphDocuments::read_background`. Both skip a route whose render record
    already holds usage.
  - `crates/mokly-server/src/generated_routes.rs:56-65`, the document handler,
    `:84-98`, the element map handler, and `:101-117`, `view_failed` and
    `document_failed`, which print every other failure.
  - `crates/mokly-server/src/backend.rs:152-160`, `Documents::generated` and
    `Documents::element_map`, which call `render` with `report` set to true,
    and `:187-189`, `probe_completions`, which returns `None` without a host
    origin.
  - `crates/mokly-server/src/probe_completion.rs:52-54`,
    `ProbeCompletions::diagnostics`, and
    `crates/mokly-server/src/publication.rs:176-178` and `:202-204`, which
    attach the shared `ProbeWake`, and with it the diagnostics handle, only
    to a backend with a host origin.
  - `crates/mokly-server/src/application_evidence.rs:49-50`,
    `CompletionQueue::new`, which takes the wake from
    `Publications::probe_wake` and puts the diagnostics handle on it. Only
    `SharedPublication` returns a wake, at
    `crates/mokly-server/src/shared_publication.rs:128-130`. The default at
    `crates/mokly-server/src/publication.rs:70-72` returns `None`.
  - `crates/mokly-server/src/generated_routes.rs:60` and `:88`, where the
    two handlers call `app.publisher.completed` after the render.
  - `crates/mokly-server/src/build_state.rs:76-81`, which lists the stored
    failure text as the `diagnostics` of a failed view.
  - `crates/mokly-server/tests/http/host_disconnect_tests.rs:21`, the only
    disconnect test, which covers a probe refusal.
  - `docs/protocol/mokly-serve-build-state.md:137`, section "Diagnostics".
- **Reason:** The fix needs a diagnostics handle in every document backend
  and a disconnect test with and without a host origin, and the timing is
  rare, so it waits
  until after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Host origin:** the one origin of a host page that may read, frame, and
    call Serve. With a host origin, Serve checks each document for the frame
    probe, and a refusal is a failed render.
  - **Render record:** the record that `RenderSlot` keeps for one route of a
    catalogue generation. It holds the usage with its source, and the
    failure text of the newest render when that render failed.
  - **ProbeWake:** the wake that the successive document backends of one
    Serve application share. It carries the handle through which a blocking
    job can print a diagnostic.
  - **Build state:** the answer of `/mokly-viewer/build.json`. It lists the
    pending views and the failed views, each failed view with its
    diagnostics.
  - **Background pass:** the pass of Serve that renders each view of the
    catalogue that no render has settled yet.
- **Background:**
  - A document request and an element map request run their render in a
    blocking job on the worker pool. The HTTP handler awaits that job.
  - When the client disconnects, the server drops the handler future. The
    blocking job keeps running and settles the render record of the route.
  - The job prints the warnings of a render and, with a host origin, a probe
    refusal. The handler prints every other failure through
    `document_failed`. `view_failed` skips the probe refusal, so Serve prints
    it once.
  - `docs/protocol/mokly-serve-build-state.md:137` says: "Each diagnostic is
    one error that Serve prints for the failure." The rule holds with and
    without a host origin.
- **Problem:** A disconnected request whose render fails for a reason other
  than the probe, such as a sidecar timeout, stores the failure in the render
  record, but Serve never prints it. The background pass then skips the view,
  because its record already holds usage. The build state lists the failed
  view with a diagnostic that the terminal never showed.
- **Impact if no action:** A developer sees a failed view in the build state,
  or a tool reads it, with no matching error in the terminal. The failure
  stays unprinted until a later request renders the view again.
- **Root question:** How does Serve print each failed render that the build
  state lists, also when the request that started the render disconnects?
- **Options:**
  - **A.** Detach the request from the connection.
    - The document handler and the element map handler spawn three steps as
      one task, and await its handle: the render, the completion notice of
      the request, and the print.
    - The completion notice of the request is the call
      `app.publisher.completed` at `generated_routes.rs:60` and `:88`. It
      tells the completion queue that the usage of the route may need a
      publication. A disconnect skips this call today too. `Renders::settle`
      records its own completion notice only for a probe usage change.
    - A disconnect then drops only the wait.
    - Cost: one spawned task for each request, and request work that
      outlives its connection. Each new caller of `GraphDocuments::render`
      must follow the same pattern, or it gets the same gap.
    - Effort: Small.
  - **B.** Print each foreground render failure in the blocking job, as the
    probe refusal does at `backend_render.rs:236-241`.
    - Give each document backend a diagnostics handle, also without a host
      origin. Today the job reaches `Diagnostics` only through the
      `ProbeWake`. `SharedPublication` attaches that wake to a backend only
      when `probe_completions` returns a value, which needs a host origin.
    - `CompletionQueue::new` at `application_evidence.rs:49-50` puts the
      diagnostics handle on the wake that `Publications::probe_wake`
      returns. Only `SharedPublication` returns a wake. Another
      `Publications` keeps the default at `publication.rs:70-72`, which
      returns `None`, so its backends get no handle. B must give the handle
      to every backend in that case too, or make the handle independent of
      the wake.
    - `view_failed` then prints only an error that the job did not print,
      such as an error of the `deliver` closure after a good render, or a
      task error.
    - Add a disconnect test for a render error without a host origin, and one
      with a host origin.
    - Effort: Medium.
- **Left out:**
  - Printing a stored failure that nobody printed when the background pass
    or the build state reads it. The print then comes late, or never when no
    pass runs, and B is better on every point.
  - Letting the background pass render a failed view again. It repeats a
    failing render, and it breaks the rule that a view is pending only until
    one render of it ends.
  - A sentence on the build state page that excepts a disconnected request.
    It fails the goal, because the terminal would then miss a failure that
    the build state lists.
- **Wider fix:** B. The job is the one place where each foreground render
  ends, so a failure is printed there whatever happens to the handler.
- **Previous examples:** Commit `a6d58c049` moved the print of a hosted probe
  refusal into the blocking job for the same disconnect, and added the test
  `a_disconnected_hosted_request_publishes_and_reports_its_refusal`.
- **Related:**
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same skip of a
    settled route by the background pass, and the same host-origin condition
    of `probe_completions` at `backend.rs:187-189`. Its option A removes that
    condition for the completion notice. Option B here removes it for the
    diagnostics handle. Neither item waits for the other.
  - `plans/follow-ups/hosted-document-checks-probe-twice.md`: the same code,
    `GraphDocuments::render`. The change that lands second keeps one print
    for each failed render.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same path. That
    item changes `Workers::file_delivery`, `Workers::prepared_file_delivery`,
    and the render gate of a route, which option A here wraps in a spawned
    task. The change that lands second keeps the print and the completion
    notice of a disconnected request. Neither item waits for the other.
  - `plans/follow-ups/serve-file-delivery-shutdown.md`: a weak link. Option A
    here lets request work outlive its connection, and that item makes
    shutdown wait less for such work. The change that lands second keeps
    both rules. Neither item waits for the other.
- **Recommendation:** B. It prints each failure where the render ends, which
  covers every caller and keeps one print path for the probe refusal and
  the other failures.
- **Action:** fix after merge, apply B, because it is a Rare product bug that
  can wait.
