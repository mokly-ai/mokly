# Running builds use scopes of closed references

- **Severity:** Medium. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 2 of the remote render cache,
  finding 103.
- **Location:**
  - `docs/protocol/cloud/render-cache-storage.md`, section "Bound And
    Retention", the sentence "No build reads the scope of a closed
    reference".
  - `docs/protocol/cloud/render-cache.md`, sections "Authorization" and
    "Scopes".
  - `plans/remote-render-cache.md`: user decision 3 B of 2026-12-02, the
    sentence "No build reads a closed reference's scope." in the design calls
    of 2026-12-02 on the receiver details, under "Stage 2: Mokly Cloud as a
    receiver", and the planned collector test of Milestone 6.
  - `docs/protocol/cloud/cloud-builds.md:55-57` and
    `docs/protocol/cloud/cloud-build-lifecycle.md`, the builds that run after
    a pull request closes.
- **Reason:** Option D adds a rule for late writes at the receiver, and no
  requirement or recorded user decision covers it.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Reference:** a branch or a pull request. A reference ends when its
    branch is deleted or its pull request closes or merges.
  - **Scope:** the part of the cache of a project that one reference writes.
  - **Build grant:** the bearer credential that Mokly Cloud gives one cloud
    build attempt.
  - **Lease:** the record with a time limit that marks a worker as the owner
    of a running build attempt.
  - **Daily run:** the daily maintenance command of the API. It deletes the
    packs that are 14 days old and the scopes of ended references.
- **Background:**
  - User decision 3 B of 2026-12-02: each pack goes 14 days after its write,
    used or not. Least-recently-used eviction keeps each project within a
    bound of 20 GB, which the decision states. That is 20,000,000,000 bytes,
    in the decimal unit, not 20 GiB. A branch or pull request scope goes when
    the branch is deleted or the pull request closes. The last sentence comes
    from option A, and options A, B, and E of that decision all held it.
  - The storage page applies it to build scopes and CI scopes, in projects
    with a repository link. The daily run deletes those scopes. The page
    says: "No build reads the scope of a closed reference, so its deletion can
    wait for that run."
  - The plan of stage 2, `plans/remote-render-cache.md`, holds a copy of the
    claim in its design calls on the receiver details: "No build reads a
    closed reference's scope." The stage 2 pull request deletes that plan.
  - The cache stores documents in packs. A pack is one stored object of at
    most 16 MiB that holds many cache entries. Each pack URL in a lookup
    answer carries a read capability: an expiring token that lets the bearer
    read only the granted entries of that pack.
  - A closed or merged pull request gets no new build. A build that is queued
    or running when it closes keeps running and can publish
    (`docs/protocol/cloud/cloud-builds.md:55-57`).
  - A build grant authorizes the cache while it is unexpired and its build
    runs on the attempt of the grant with a live lease. The scope table still
    gives that attempt the pull request scope.
  - A build that is queued at the closure starts later with a new grant. An
    infrastructure retry starts a new attempt with a new grant too
    (`docs/protocol/cloud/cloud-build-lifecycle.md`).
  - A project-token request can name a closed pull request, such as a CI job
    that runs at the merge. A branch deletion schedules no build, so it ends
    no build.
  - The shared CI scope and the scopes of a project without a repository link
    get no branch or pull request events. They go only by age and by the
    bound.
  - Since commit `a9d4a58b2` of 2026-12-02, a 404 answer to the fetch of an
    answered pack is a miss for the keys of its ranges. The exchange stays
    on.
  - The open exchange has no way to refuse a write without a fault. A refusal
    prints the upload warning, and a silent discard wastes the upload.
  - Milestone 6 of the plan builds the Mokly Cloud receiver, and its tasks
    are open. It plans one collector test: deleted packs lose their objects
    after the grace, and publication blobs under `sha256/` stay.
- **Problem:** The storage page says that no build reads the scope of a closed
  reference. Its own grant and scope rules let running builds, queued builds,
  retries, and CI jobs read and write that scope after the reference ends. A
  write after the daily run can make the scope again.
- **Impact if no action:** The collector and its tests can follow a guarantee
  that the receiver does not give. Entries that arrive after the daily run
  stay until the next run, or until they expire.
- **Root question:** How does the data of an ended branch or pull request leave
  the cache while builds and CI jobs of that reference can still run?
- **Options:**
  - **A.** Exclude the scope of a closed reference from reads and writes when
    the API sees the closure. Running builds read the default-branch documents
    and render the rest. Cost: a reference check in each cache route and in
    the check of the pack read capability. A refused write prints the upload
    warning in each build that outlives its pull request. Effort: Medium.
  - **B.** Keep the scope for the build attempts that run at the closure, and
    collect it after the last one ends. It must wait for each queued or
    running build of the reference, retries included. It cannot cover CI
    jobs, because the receiver keeps no record of them. Effort: Medium.
  - **C.** Give each open period of a reference its own scope identity, and
    retire that identity at the closure. An old attempt then cannot write into
    the scope of a pull request that opened again. It must know the open
    period of each reference. Effort: Large.
  - **D.** Keep the daily run as the only rule for ended references. Remove the
    claim that no build reads such a scope from the section "Bound And
    Retention" of the storage page. While the plan exists, remove its copy of
    the claim too. State these rules:
    - Builds and CI jobs that continue keep their scopes until the next daily
      run.
    - Each daily run deletes the scopes of each reference that has ended at
      that time.
    - A later write into such a scope goes at the next run.
    - Add a test of that case beside the planned collector test of the
      receiver.
    - Cost: a build that runs across the daily run loses its scope, which
      gives only misses under the 404 rule. Late entries stay at most one more
      day.
    - Effort: Small.
  - **E.** Drop the deletion of scopes at branch and pull request events. The
    scopes of ended references then go by the 14-day age and the bound, as
    the shared CI scope and the scopes of unlinked projects already do. Cost:
    the data of an ended reference stays up to 14 days, inside the stated
    maximum. It changes the text of decision 3 B. Gain: the collector reads no
    reference state, and a pull request that opens again keeps its reuse.
    Effort: Small.
- **Left out:**
  - Cancelling the running builds at the closure, because it breaks the rule
    that they keep running and can publish.
  - No cache endpoint for an attempt of an ended reference, because A is
    better on every point. A keeps the reads of the default scope, and this
    approach still needs A, B, or D for running attempts and CI jobs.
  - Deleting the scope rows at the closure event, because A is better on
    every point. The objects still wait for the 24-hour grace and the bucket
    versions, so no data goes sooner, and a quick reopen loses the data.
- **Wider fix:** D. It needs no rule that knows which work outlives a
  reference, so it holds for retries, queued starts, CI jobs, and new kinds of
  writers. E also prevents the class, but it changes the text of decision
  3 B.
- **Previous examples:** Publication blob collection meets late writers too.
  A delayed abandoned writer can make an object again after the collector
  deleted it. An orphan sweep then deletes each object older than 24 hours
  that no database row matches. A new incarnation in each object key keeps a
  delayed delete from removing new bytes (`docs/protocol/cloud/retention.md`,
  "Reference Accounting").
- **Related:**
  - `plans/follow-ups/render-cache-answered-pack-window.md`: the same cause.
    Under A, C, and D here, a build can fetch a pack whose scope went after
    its lookup. Under the option C of that item, the closure stops lookups at
    once and keeps the answered packs readable for 300 seconds.
  - `plans/follow-ups/render-cache-entry-encryption.md`: the same pack read
    route. Under A here, the check of the read capability must also refuse a
    scope whose reference has ended.
  - `plans/follow-ups/render-cache-default-branch-writes.md`: the same scope
    rules. Under its option D, ordinary tokens write only pull request
    scopes, so the answer here sets their whole life.
  - `plans/follow-ups/cloud-build-check-waits-for-cache-upload.md`: the same
    rule of the build grant, which **Background** copies. Its option C lets a
    grant authorize the cache of a `published` build while its lease is live,
    so a build could then write its scope after its state is `published`.
- **Recommendation:** D. It corrects the false claim with no new mechanism,
  and it treats cloud builds, CI jobs, and deleted branches the same way.
- **Action:** ask the user, because D adds a rule for late writes at the
  receiver, and no requirement or recorded user decision covers it.
