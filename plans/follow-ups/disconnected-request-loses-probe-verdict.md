# A disconnected request can lose a verdict

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-10, from the branch
  `calummoore/agents-panel-m33-serve-build-state-route-dvre`, pull request
  #813, review round 3, finding 13, with the new options of its check and a
  problem that the check of the reporter test found.
- **Location:**
  - `crates/mokly-server/src/backend_render.rs:106-124`, `Renders::settle`,
    which records the probe verdict at line 122.
  - `crates/mokly-server/src/work_delivery.rs:58-60`, the wait for a worker,
    and `:65`, the blocking render job.
  - `crates/mokly-server/src/generated_routes.rs:56-60` and `:84-88`, where
    the document route and the element map route call
    `app.publisher.completed` after the job returns.
  - `crates/mokly-server/src/generated_routes.rs:101-108`,
    `document_failed`, which prints the failure at line 102.
  - `crates/mokly-server/src/application_evidence.rs:16`, the trait
    `EvidencePublisher`, and `:60-90`, `CompletionQueue::completed`, which
    wakes the queue task at line 88. The queue task publishes through
    `completed_many` on a blocking thread, at lines 155-157.
  - `crates/mokly-server/src/application.rs:58`, which builds the
    `CompletionQueue`, and `crates/mokly-cli/src/serve_state.rs:92-102`,
    which builds each `GraphDocuments`.
  - `crates/mokly-server/src/backend.rs`, which holds the `GraphDocuments`
    of a generation.
  - `crates/mokly-server/src/clients.rs:74`, the HTTP connection of a
    client.
  - `docs/protocol/mokly-serve-build-state.md:131`, section "Diagnostics".
- **Reason:** This review ran after the second fix round, and the finding is
  not critical, so it waits until after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Usage:** the per-view record in an entry detail that says which
    components a view uses. It is `pending` before a render, `ready` after a
    good render, and `unavailable` after a failed render.
  - **Host origin:** the one origin of a host page that may read, frame, and
    call Serve. With a host origin, Serve checks each document for the frame
    probe, and a refusal is a failed render.
  - **Render record:** the record that `RenderSlot` keeps for one route: the
    usage, the source of that usage, and the newest render result.
    `Renders::settle` is its only writer.
  - **Completion notice:** the call `EvidencePublisher::completed`, which
    asks the completion queue to publish the usage of one route.
  - **Build state:** the answer of `/mokly-viewer/build.json`. It lists the
    pending views and the views whose newest render failed.
- **Background:**
  - On 2026-12-10 Cal decided this rule for hosted Serve. One settle
    function is the only writer of the usage and the render result. With a
    host origin, it checks the probe first. A refusal writes `unavailable`
    usage and the failure. So hosted Serve publishes `unavailable` in place
    of `ready`, and prints the error when the background pass reaches the
    view. Cal also asked that a background pass, a document request, an
    element map request, and a rebuild that reuses a view each give one
    result for a refused hosted view.
  - The same day, the branch above made the usage of a route follow its
    newest probe verdict in both directions. A refusal after `ready` writes
    `unavailable`. A pass after a refusal writes the usage of the document
    again. Serve publishes the route again for each such change.
  - `Renders::settle` records the verdict in a blocking render job. The HTTP
    handler sends the completion notice only after it gets the result of
    that job, at `generated_routes.rs:60` and `:88`. It prints a failure
    after that, at line 102.
  - A client disconnect cancels the handler. `clients.rs:74` keeps the
    default `half_close(false)` of hyper, so an end of input in the middle of
    a request closes the connection. `work_delivery.rs:58-60` then drops the
    wait for a worker. The forwarder of `mokly connect` also closes its Serve
    connection when the host cancels, at
    `crates/mokly-cli/src/connect/forward.rs:67-69`.
- **Problem:** A client can disconnect while a hosted document or element
  map render runs after the background pass ended. The job still records the
  verdict, but Serve drops the handler before it sends the notice. So the
  current catalogue keeps the earlier published usage of the view. The same
  gap drops a recovery from `unavailable` to `ready`.
  - The dropped handler also does not print the failure at
    `generated_routes.rs:102`. The build state still lists the recorded
    failure. So the build state shows an error that Serve never printed. This
    breaks `docs/protocol/mokly-serve-build-state.md:131`, which says that
    each diagnostic is one error that Serve prints. It happens in every
    output mode.
- **Screenshot:** None, because the review read the race at the code and
  ran no browser. On screen, the Usage tab of a component still lists the
  refused view under Used by after the disconnected request ends with a
  refusal.
- **Impact if no action:** The build state reports the failed view while the
  published details still link to it as a consumer. This lasts until
  another request renders that view. An unchanged rebuild then reuses the
  stale `ready` usage, so the build state drops the failure too.
- **Root question:** Which owner publishes each usage change that
  `Renders::settle` records, so that no cancellation between the record and
  the notice can lose it?
- **Options:**
  - **A.** Send the completion notice from the blocking job on each of the
    two hosted routes. This puts the same rule in two places. Effort: Small.
  - **B.** Use one worker helper for hosted document and element map renders.
    It sends the notice before it returns the response data. Every route
    that renders a current document must then use it. Effort: Medium.
  - **C.** Give admitted renders to an application task that owns the
    publication and sends the response through a channel. This adds request
    and shutdown coordination. Effort: Medium.
  - **D.** The writer of the record sends the notice.
    - When `Renders::settle` writes probe usage, it records the route in its
      generation and wakes the completion queue.
    - The queue task publishes each recorded route that the current
      publication already marks as complete. So the first renders of the
      background pass stay in its one batch.
    - Use the queue task, not the idle loop of the usage pass, because that
      loop waits behind the Changes run at
      `crates/mokly-server/src/background.rs:72-84`.
    - Keep the two handler calls for the first render of a request.
    - Print the failure of a disconnected request where the notice is sent,
      so that each recorded failure is also printed.
    - Cost: a second notice path, and a wake-up from the backend to the queue
      that follows the current generation. `Renders` holds only the host
      flag and the failure text today. So the wake-up handle must reach each
      `GraphDocuments` from the place that builds the queue, through
      `application.rs` and `serve_state.rs`. The main changes are in
      `backend_render.rs`, `backend.rs`, and `application_evidence.rs`. The
      `Work` trait and its mocks do not change.
    - Effort: Medium.
  - **E.** Separate the request work from the handler. In
    `generated_routes.rs`, run the work call and `publisher.completed` in
    one spawned task, and wait for its result. Cost: a request that the
    client cancels keeps its wait for a worker and its foreground priority.
    Fast navigation then renders views that no client reads, and the
    background pass waits. This applies to every document and element map
    request, also without a host origin. Effort: Small.
- **Left out:**
  - A reconciliation when a reader asks for the build state. It leaves stale
    details for clients that read the catalogue directly.
  - A drop guard in the handler that sends the notice. The job can end after
    the guard runs, so the queue can read the record before the refusal.
  - `half_close(true)` in `clients.rs`. E is better on every point. E
    touches only two routes, needs no transport setting, and keeps the close
    detection of the other routes.
  - A periodic check of every record. D is better on every point: no delay
    and no timer.
  - Publication inside the blocking job. It would hold a worker and its
    response while `completed_many` waits for the build lock, which the
    Changes projection also takes, at
    `crates/mokly-server/src/shared_publication.rs:30`.
- **Wider fix:** D. The only writer of the record sees every change, so every
  render path reaches the publication: the two routes of today and any later
  route. B must know which routes render current documents.
- **Previous examples:** Serve already lets blocking reference probes keep
  ownership of their work after their caller cancels, at
  `crates/mokly-server/background.md:114-116`.
- **Related:**
  - `plans/follow-ups/rebuild-restores-refused-usage.md`: the same class and
    the same code. Rebuild reuse reads only published usage, so after a lost
    refusal an unchanged rebuild reuses the stale `ready` usage. Option D
    there shares the render record across a rebuild. Both fixes change
    `CompletionQueue::completed`, so the change that lands second keeps both
    rules. Neither fix replaces the other.
  - `plans/follow-ups/usage-keeps-the-first-render.md`: the same cause. Its
    option A lets every render change usage, also without a host origin. So
    D here must not add a host-origin condition of its own.
  - `plans/follow-ups/hosted-document-checks-probe-twice.md`: the same code.
    It changes how `Renders::settle` and `document_file` share one probe
    check. The change that lands second keeps the notice.
  - `plans/follow-ups/same-route-waits-hold-workers.md`: the same record. It
    says that `Renders::settle` is the only writer under the gate of the
    route. D adds the notice in that writer and keeps that rule.
  - `plans/follow-ups/probe-recovery-publishes-incomplete-comparison.md`:
    the same publication path. A recovery that D publishes goes through
    `update_workspaces`, which that item changes. Neither item waits for the
    other.
  - `plans/follow-ups/server-readme-passes-300-lines.md`: the same file. The
    server README restates the publication of a probe verdict at
    `crates/mokly-server/README.md:167-169`. Write the mechanics of the fix
    as doc comments, or that README passes 300 lines again.
  - `plans/follow-ups/refusal-reporter-test-skips-rich-stderr.md`: a weak
    link. The failure that a disconnected request does not print here never
    reaches the reporter that that test covers.
- **Recommendation:** D. The writer of the record sends the notice, so no
  cancellation can separate them. Keep a test of a request that disconnects
  after admission: release its render, check that Serve publishes
  `unavailable` and prints the error, then check that an unchanged rebuild
  leaves the view pending.
- **Action:** fix after merge, apply D, because this review ran after the
  second fix round and the finding is not critical.
