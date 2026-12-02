# Cache waits can prevent cloud publication

- **Severity:** High. **Effort:** Large. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 2 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 2 of the remote render cache,
  finding 200.
- **Location:**
  - `docs/protocol/mokly-render-cache-exchange.md`, sections "Lookup",
    "Fetch", and "Limits".
  - `docs/protocol/cloud/cloud-build-runner.md`, section "Steps", where the
    publish step gets `MOKLY_CACHE_ENDPOINT`, and section "Budgets", the
    absolute attempt deadline.
  - `docs/protocol/cloud/cloud-build-lifecycle.md`, section "Claims, Leases
    And Retries": the thirty minutes of each attempt and their decision.
  - `docs/architecture/cloud-data-flows.md`, section "Publishing", step 2.
  - `crates/mkc-build-sandbox/src/process.rs`, `ProcessExecutor::run`, which
    gives each process the time that is left before the attempt deadline.
  - `crates/mkc-build-sandbox/src/command.rs`, `Command::environment`, which
    gives the publish step no deadline.
- **Reason:** Option C changes the requirement that the CLI fetches the
  documents of a side before it renders that side, and the fallback D changes
  the read limits of the open exchange. No recorded user decision covers
  either change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Build attempt:** one run of checkout, install, and publish in a Mokly
    Cloud sandbox.
  - **Render cache exchange:** the open protocol in which `mokly publish`
    looks up, fetches, and uploads rendered documents at a receiver, under
    `docs/protocol/mokly-render-cache-exchange.md`. Mokly Cloud is one
    receiver.
  - **Side:** the head or the base of a `publish` with Changes. Each side has
    one lookup.
  - **Lookup:** the request that lists the store keys of one side. The
    receiver answers with the keys that it holds, grouped by pack.
  - **Fetch:** the reads of the byte ranges of a lookup answer into the local
    render store.
- **Background:**
  - Each cloud build attempt has one absolute deadline, thirty minutes after
    it starts. The user chose thirty minutes on 2026-11-28 and rejected sixty
    minutes. A main-branch build of a large catalogue took eight to eleven
    minutes on the candidate build templates. One pull request build of it
    took fifty-six minutes locally on four vCPU.
  - `ProcessExecutor::run` gives each process the time that is left as its
    deadline. The publish step has no idle budget, so its idle timeout equals
    that deadline.
  - The cloud build runner page gives every publish step
    `MOKLY_CACHE_ENDPOINT`, under the user decision of 2026-12-01 that cloud
    builds read and write the cache. Its status line says that the publish
    step does not get the variable yet. A cloud project has no setting that
    turns the cache off.
  - The exchange page says that the lookup of a side comes after the graph
    preparation of that side knows its store keys, and before the first
    render of that side. The CLI fetches the documents of the answer into the
    local render store before that first render.
  - Each request times out after 120 seconds. The lookup and the fetch of one
    side stop after 300 seconds in total, retries included. At that limit, a
    fetch fault turns the exchange off. The page rejected limits for each
    request alone, because a receiver that never answers could then hold the
    renders of a side for about ten minutes for each request.
  - These waits come from the open exchange that every host runs, CI uploads
    included. The cloud is the worst case, because a cloud user cannot turn
    the cache off.
  - `Finalizer::finish` in `crates/mkc-publications/src/build_worker/finalize.rs`
    settles a build whose publication committed as `published`, also after a
    timeout. That protects the cache upload after the Complete answer, but
    not the waits before the renders.
  - The read capability of each Mokly Cloud pack URL expires no earlier than
    300 seconds after its lookup answer, the limit of one side
    (`docs/protocol/cloud/render-cache.md`, "Routes").
  - On 2026-12-02 a cold head pass of the catalogue `Firna-AI/conductive` at
    `9c2f1198a`, `mokly build --no-changes --debug-timings`, wrote 6,535
    documents, 433,495,095 bytes, into the render store, as
    `plans/follow-ups/render-cache-downloads-cost-egress.md` records. Its
    writer dropped 349 more. At about 66,300 bytes for each document, one
    whole side of 6,884 views holds about 456 MB.
  - All options share these assumptions:
    - Every cloud publish step gets the cache endpoint.
    - A read that does not finish leaves its views to render in the same
      command (exchange page, "Faults And Output").
    - The lookup of a side starts only after its graph preparation, so no
      option saves time before the lookup.
    - The cache upload after the Complete answer needs no limit tied to the
      deadline, because a committed publication wins over a later timeout.
      This holds for the publication, but not for the build check, which
      `plans/follow-ups/cloud-build-check-waits-for-cache-upload.md` covers.
  - Nothing of the exchange is built yet. While `plans/remote-render-cache.md`
    exists, its Milestone 5 builds the exchange in `mokly publish`, and its
    Milestone 8 gives it to cloud builds. That plan lets no work that this
    answer changes start before the answer.
- **Problem:** The lookup and the fetches of each side can wait up to 300
  seconds before that side renders, and they use the same absolute deadline as
  the publication. A build that ends in 28 minutes without the cache can time
  out before it publishes after a 3-minute cache delay. This breaks the
  planned rule that a cache fault leaves the publication unaffected.
- **Impact if no action:** A slow or stalled receiver can stop a catalogue from
  publishing within a budget that the build meets without the cache. A cloud
  user cannot turn the cache off to avoid it.
- **Root question:** How can a slow or stalled cache receiver avoid making
  `mokly publish` miss a time limit that the same publish meets without the
  cache?
- **Options:** The letters A to C are those of finding 200. Its check added D.
  - **A.** Give the cache reads of a cloud build a shorter budget, and skip
    them near the deadline. The runner gives the CLI no deadline today, so A
    needs a new open input on the exchange page, such as a deadline variable.
    Cost: it caps the extra wait, but a build with little margin still waits.
    Effort: Medium.
  - **B.** Give the cache work its own allowance in the runner, and keep the
    full thirty minutes for the publication. Cost: it changes the sandbox
    deadline and the life of the build credential, and it reopens the user's
    choice of thirty minutes of 2026-11-28, which rejected sixty minutes.
    Effort: Large.
  - **C.** Fetch in the background, and use the entries that arrive before
    their views must render. Start the other renders on schedule. C has these
    parts:
    - Take the lookup off the render path too, because a lookup that never
      answers can otherwise hold a side for 300 seconds.
    - Render first the views that the lookup does not have.
    - Keep the background reads inside the 300 seconds of a side, so that the
      read capability and the window of option C of
      `plans/follow-ups/render-cache-answered-pack-window.md` stay valid.
    - A background fetch adds held entries while the renders read the store,
      so C needs a lease table that runs no file call under its lock. Review
      round 2 of 2026-12-02 made that change in `RenderLeases` of
      `crates/mokly-compare/src/render_leases.rs`. Check it before C starts.
    - The exchange tests of `mokly publish` then need a fixed order, such as
      a receiver stand-in that holds the lookup while the first render starts.
      Otherwise a test that asserts zero renders can flake.
    - Cost: it changes the rule of the exchange page that the CLI fetches the
      documents of a side before the first render of that side, and it can
      give fewer cache hits. Effort: Large.
  - **D.** One lower read limit of the open exchange for every host: one
    limit for all the lookups and fetches of the command, such as 60 seconds,
    in place of 300 seconds for each side. A side that reaches the limit keeps
    the documents that it stored, and renders the rest. Cost:
    - An extra wait up to the new limit stays.
    - Reaching the limit is still a fetch fault, so the exchange turns off
      and the upload does not run. On a slow link, a large first fetch stops
      sooner: one side of conductive, about 456 MB, needs about 7.6 MB/s to
      arrive in 60 seconds.
    - The 300-second read capability and the answered-pack window stay
      valid.
    - Effort: Small.
- **Left out:**
  - A retry after a timeout within the same deadline, because no time is left
    for the retry.
  - The current waits, because the failure case stays.
  - A new attempt without the cache after a timeout, because the first
    attempt still times out.
  - A project setting that turns the cache reads off, because it helps only
    after a failure.
  - A separate runner step that fetches before `mokly publish`, because it
    repeats the graph preparation of both sides, and B gives the allowance
    without that cost.
  - A limit that stops a slow fetch from an estimate of the render time,
    because C is better on every point and needs no estimate.
  - A rule at the receiver alone, because a receiver cannot limit a network
    stall or a slow transfer.
- **Wider fix:** C. It removes the cache network waits from the publication
  path at every receiver, when it also takes the lookup off the render path.
- **Previous examples:** Commit `2b6c0933b` (#616, 2026-11-29) gave each build
  attempt its absolute thirty minutes. `Finalizer::finish` already keeps a
  publication that committed before a timeout.
- **Related:**
  - `plans/follow-ups/render-cache-answered-pack-window.md`: the same
    300-second limit. Its option C serves each answered pack for 300 seconds,
    because every fetch comes within 300 seconds of its lookup. C here must
    keep its background reads inside that limit, and D keeps it valid.
  - `plans/follow-ups/cloud-build-check-waits-for-cache-upload.md`: the same
    planned exchange in cloud builds. It covers the cache upload after the
    Complete answer, which this item leaves out.
  - `plans/follow-ups/render-store-preparation-before-render.md`: options that
    conflict. Its option B must name only the preparation of the store itself,
    because C here fetches documents while the renders run.
  - `plans/follow-ups/render-cache-entry-encryption.md`: the read capability
    that options C and D here rely on. Its option B replaces the signed
    capability with grants on the server, which must keep the lifetime of
    300 seconds after the lookup answer.
  - `plans/follow-ups/render-lease-stripes-hold-neighbours.md`: option C
    here needs a lease table that runs no file call under its lock. The
    options of that item that replace the lease design must keep that
    property.
  - `plans/follow-ups/render-cache-downloads-cost-egress.md`: the source of
    the size of one side in **Background**. Its options B and C serve packs
    from signed URLs in place of the read capability of "Routes", which
    options C and D here keep.
  - `plans/follow-ups/conductive-cloud-build-time-check.md`: the same
    catalogue. It measures the cloud build of conductive, and that time sets
    the margin before the 30-minute deadline.
  - `plans/follow-ups/render-store-key-checkout-paths.md`: the same section.
    It changes "Lookup", which option C takes off the render path.
  - `plans/follow-ups/process-driver-owns-attempt-ending-outcomes.md`: the
    same code. It changes `ProcessExecutor::run`, which gives each process
    the time that is left of the deadline.
- **Recommendation:** C, with its parts. It best protects the publication
  within the existing cloud budget, at every receiver. D is the fallback when
  the user keeps the rule that a side fetches before it renders.
- **Action:** ask the user, because C changes the requirement of the exchange
  page that a side fetches its documents before it renders, D changes the read
  limits of the open exchange, and no recorded user decision covers either.
