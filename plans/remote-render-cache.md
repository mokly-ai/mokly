# Remote render cache

Status: Active. On branch `calummoore/remote-cache-feature-jkjb`, no pull request yet. The work spans two pull requests, one for each stage. The stage 1 pull request keeps this plan, and the stage 2 pull request deletes it, as the `plans` skill says. Cal answered decisions 1, 2, 3, and 5 on 2026-12-02, and approved the implementation on the same day. Decisions 4, 6, and 7 wait for Cal. Milestones 4.1 and 4.2 hold their work, so stage 1 does not wait for them. Review rounds 1 and 2 of stage 1 ran on 2026-12-02, and Milestone 4 records them and their fix rounds. Review findings 52, 102, 103, and 200 wait for Cal in their follow-up items. So do option D of finding 101, option C of finding 104, option B of finding 155, and the new problem of finding 200 that its check found. No work that a decision or a review item affects starts before its answer. Finding 102 and option C of finding 104 gate the exchange fixture and Milestones 5 and 6. Finding 52 and option D of finding 101 gate Milestone 5. Finding 103 gates Milestone 6. Finding 200 gates Milestones 5 and 8, and its new problem gates Milestone 8. Option B of finding 155 changes a stage 1 requirement and gates no milestone. Whether the stage 1 pull request may open while these decisions and findings stay open also waits for Cal.

Mokly renders each view of a catalogue to an HTML document. A cloud build runs
the repository's own `mokly publish` in a fresh, one-shot sandbox. A pull
request build renders the head and the base there, then compares them. Nothing
carries over from one cloud build to the next, and `build` and `publish` never
use the render store. So each pull request build renders up to every view
twice, also when the main build already rendered the same documents. For
conductive at `3371d05f2`, a head-only `mokly build --no-changes` took 480.8 s
on the cloud template before #639. On a 4-vCPU computer, #639 cut it from 330
to 349 s down to 255 to 272 s, and renders still take most of that time.

The change builds a remote render cache in two stages. Stage 1 lets `build`
and `publish` read and write the render store on disk. A view that a capture
drops is then read back from the store when the store holds it, and a later
command reuses the stored documents. Each view renders at most once per
command only when every offer reaches the store. The writer still drops some
offers, so some views still render twice in one command.
`plans/follow-ups/head-capture-overflow-renders-twice.md` keeps those cases.
Stage 2 adds an open render cache exchange to `mokly publish`, and Mokly Cloud
implements it for each project. A cloud build or a CI upload then fetches the
documents that the cache holds before it renders, and it uploads the
documents that the cache lacks.

The change does not cover these things:

- Reads on a developer machine. Cal deferred them on 2026-12-01.
- The base preparation: source extraction, a base install, and the base
  JavaScript bundle. Mokly needs them to compute the document keys, so they
  stay in every build.
- A server-side comparison, or a stored base snapshot.
- The write rules of Serve. Serve keeps them.
- Remote reads in `mokly build`, because `build` is local-only.

Contract owners:

- [Render store](../docs/protocol/mokly-render-store.md), its
  [cache rules](../docs/protocol/mokly-base-cache.md), the
  [timings and budgets](../docs/protocol/mokly-timings.md), and the
  [cache output](../docs/protocol/mokly-terminal-cache.md).
- [Comparison serving](../docs/protocol/mokly-comparison-serving.md) and the
  [static build](../docs/protocol/mokly-export.md), for the reads of the head
  capture and of assembly.
- A new open protocol page, `docs/protocol/mokly-render-cache-exchange.md`,
  the [upload CLI](../docs/protocol/mokly-upload.md), and the
  [format inventory](../docs/protocol/mokly-format-versions.md).
- A new cloud page, `docs/protocol/cloud/render-cache.md`, with its storage
  page `docs/protocol/cloud/render-cache-storage.md`, the
  [cloud build runner](../docs/protocol/cloud/cloud-build-runner.md), the
  [REST API](../docs/protocol/cloud/rest-api.md),
  [retention](../docs/protocol/cloud/retention.md), and the
  [persistence boundaries](../docs/protocol/cloud/persistence-boundaries.md).
- The [Rust core architecture](../docs/architecture/rust-core.md) and the
  [cloud architecture](../docs/architecture/cloud.md).
- The user guides under `docs/guides`, when the released CLI changes.
- The READMEs of `mokly-compare`, `mokly-graph`, `mokly-cli`,
  `mokly-publish`, `mkc-api`, `mkc-store-pg`, and `mkc-build-sandbox`.

## User Decisions

- 2026-12-01, Cal, item 1 of the brainstorm in this workspace: option D, a
  remote render cache in Mokly Cloud, built in stages. Stage 1: `build` and
  `publish` keep rendered documents in the render store on disk. Stage 2:
  Mokly defines an open cache exchange, like the upload exchange, and Mokly
  Cloud stores documents per project and scope. Cloud builds and CI uploads
  with a project token read and write it. A pull request build reads the
  default branch's scope and writes only its own. The other options were:
  - A. Change nothing beyond the parallel renders of #639.
  - B. Keep each project's Mokly cache folder between its cloud builds. It
    needs no open protocol, but CI uploads and developer machines get
    nothing, and D would probably replace it.
  - C. Main builds store a base snapshot for pull requests. It also skips the
    base preparation, but it saves nothing on the head, and a snapshot key
    that misses one base input gives wrong Changes.
  - Left out: a server-side comparison, the published catalogue as the base,
    a kept sandbox per project, a larger sandbox, a dependency install cache,
    and pull request writes to the default branch's scope.
  - Reason: D removes repeated renders on both sides for every branch, and
    local use can build on it later.
- 2026-12-01, Cal, item 2: option A, no local use in the first version.
  Option B, local reads after `mokly login` with a store key that two
  machines can match, waits. Reason: local runs already reuse their own
  store, and that key is a large change with real risk.
- 2026-12-02, Cal, decision 1 of this plan: option E. Project-token
  uploads get CI scopes of their own, which cloud builds never read. Only a
  project token with a new writer right writes the CI scope of the default
  branch, and an admin gives that token only to default-branch jobs. The
  other options were A, trust the declared branch; B, CI scopes that any
  token writes; C, CI reads only; D, a GitHub Actions OIDC proof; and F, pull
  requests only, which was recommended. Reason, as the option states: CI
  gets full reuse on any CI provider that can limit a secret to a branch.
- 2026-12-02, Cal, decision 5 of this plan: option E. The API stores and
  serves cached documents from Google Cloud Storage for now, in a delivery
  form that any store can serve: packs of entries, fetch URLs with byte
  ranges, and an upload that ends with a commit request. The other options
  were A, one object for each document through the API; B, signed Cloud
  Storage URLs; C, signed R2 URLs; D, R2 behind a Cloudflare Worker; F, a
  Standard Tier host; G, a cost gate for each entry; and H, Cloud CDN.
  Reason, as the option states: a later move to B or C changes only the
  receiver, and packs cut the write fee in every store.
- 2026-12-02, Cal, decision 2 of this plan: option E. The render store keeps
  2 GiB, and `build` and `publish` hold each entry that they write or fetch
  until they end, above the bound when needed. Eviction then brings the
  store back to 2 GiB. The other options were A, keep 128 MiB; B, 2 GiB for
  every command; C, a separate 2 GiB namespace for builds; D, a bound that
  follows the command; and G, 2 GiB with an environment setting. Reason, as
  the option states: each view renders once at every catalogue size. Review
  finding 107 found on 2026-12-02 that this holds only when every offer
  reaches the store. The writer still drops some offers, as
  `plans/follow-ups/head-capture-overflow-renders-twice.md` records.
- 2026-12-02, Cal, decision 3 of this plan: option B, with a bound of 20 GB
  for each project in place of the 8 GiB of the option, "its cheap". Each
  pack goes 14 days after it was written, used or not. Least-recently-used
  eviction keeps each project within its bound. A branch or pull request
  scope goes when the branch is deleted or the pull request closes. The
  packs stay in the publication bucket, so its versioning and soft delete
  apply. The other options were A, 30 days after the last use; C, time only;
  D, as long as the publication; and E, B in a bucket of its own. Reason, as
  the option states: a wrong entry lives at most 14 days.
- 2026-12-02, Cal approved the implementation of this plan, "then impl the
  plan".
- These choices replace the rule and the decision that kept `build` and
  `publish` off the store at the base of this branch: the
  [rule](https://github.com/mokly-ai/mokly/blob/3205652bf6f2c3fdebde808f7934980bd8b1bed8/docs/protocol/mokly-render-store.md?plain=1#L15-L17)
  and the
  [decision](https://github.com/mokly-ai/mokly/blob/3205652bf6f2c3fdebde808f7934980bd8b1bed8/docs/protocol/mokly-render-store.md?plain=1#L28-L30).
  A render with unsupported inputs, such as the clock or environment
  variables, can then reuse an earlier result in a publication. Serve already
  accepts this.

## Terms

- **Store key:** the key of one stored document: its document key and the
  build identity of the Mokly build that rendered it. Two commands share a
  document only when the store keys are equal.
- **Build identity:** the platform, the native core build, and for a sidecar
  render the toolchain and compilation identity. It holds absolute paths.
- **Scope:** the part of a project's cache that one reference writes. The
  default scope belongs to the default branch.
- **Cache exchange:** the open HTTP protocol between `mokly publish` and a
  cache receiver. Mokly Cloud is one receiver.
- **Head capture:** the bounded in-memory store of the head views that
  `build` and `publish` fill once. Views that do not fit its 256 MiB bound
  are read back from the render store when assembly or the comparison reads
  them, and they render again when the store does not hold them.

## Plan-Wide Assumptions

Every decision shares these assumptions. Each one is a contract in force or a
user decision.

1. Both sides render with the current Mokly version. A stored document counts
   only for an equal store key. Source: the comparison
   [sides](../docs/protocol/mokly-comparison.md#sides) and the render store
   [identity](../docs/protocol/mokly-render-store.md#identity).
2. A stored document equals a fresh render for supported inputs, so a cache
   changes time only. Source: the render store
   [restarts and deletion](../docs/protocol/mokly-render-store.md#restarts-and-deletion).
3. No cache fault fails a command. Source: the render store
   [faults](../docs/protocol/mokly-render-store-entries.md#faults) and the
   [cache warnings](../docs/protocol/mokly-terminal-cache.md#cache-warnings).
4. Mokly never depends on the cloud. A receiver needs only the published
   package and its protocol pages. Source: the upload
   [boundary](../docs/protocol/mokly-upload.md#boundary) and the repository
   rules in `AGENTS.md`.
5. `mokly build` is local-only. Source: the upload
   [boundary](../docs/protocol/mokly-upload.md#boundary).
6. A cloud build runs the repository's own CLI, and the runner imports
   nothing from Mokly. Source: the introduction of the
   [cloud build runner](../docs/protocol/cloud/cloud-build-runner.md) and its
   [steps](../docs/protocol/cloud/cloud-build-runner.md#steps).
7. Pull request builds never write what default-branch builds read. Source:
   the user decision of 2026-12-01.
8. The store adds no document memory outside the render cache bound. Source:
   the render store [writes](../docs/protocol/mokly-render-store.md#writes).

## Design

### Stage 1: the render store in `build` and `publish`

- My call, 2026-12-01: `build`, `publish`, and Serve share the one render
  kind of the repository's cache. A `build` warms a later Serve, and the
  reverse. A second namespace was not chosen, because the store key already
  separates builds, so it would only lose reuse.
- My call, 2026-12-01: `build` and `publish` read the store after a render
  cache miss, on both sides, as Serve does. So a view that the head capture
  or the base capture drops is read back from the store when the store holds
  it, and it does not render again. This removes the second renders of
  `plans/follow-ups/head-capture-overflow-renders-twice.md` for each view
  whose first render reached the store. Corrected on 2026-12-02 by review
  finding 107: the item stays open for the views whose offer does not reach
  the store, such as an offer that the writer drops. The user
  decision of 2026-12-01 removed the reason to rule out the render store.
  The head capture keeps a view when it fits at its turn in route order
  (`crates/mokly-compare/src/capture_collection.rs:78-82`). The decision to
  keep output writes after the build check is in the
  [capture contract](../docs/protocol/mokly-comparison-capture.md).
- My call, 2026-12-01: in `build` and `publish`, the writer starts each
  write at once. It does not wait for Changes or for idle work, as Serve's
  writer does, because the render cache drops most documents of a large build
  before the build ends, and a write needs its document in the render cache.
  A render still never waits for a write, and the pending set keeps its fixed
  bounds.
- My call, 2026-12-01: before a successful `build` or `publish` ends, the
  writer finishes the writes that it holds. A failed or cancelled command
  drops them, as Serve's shutdown does. A command that drops them would lose
  the documents of its last views, and stage 2 uploads from the store.
- My call, 2026-12-01: the store keeps no setting. Deleting the cache
  directory still turns every read into a miss.
- My call, 2026-12-01: `build` and `publish` write the `render.store` state
  records of `--debug-timings`, as Serve does, so that a run reports its hits,
  misses, writes, and drops.
- My call, 2026-12-02, from review finding 3: the render store moves into a
  versioned directory inside the render kind, and the first open removes the
  entries of the older layout under their old locks. An older Mokly in the
  same checkout takes only the entry and state locks, never the lease locks,
  so in the shared directory it could remove a segment that a running `build`
  holds. A new segment format alone was rejected, because the older release
  removes an entry that it cannot read. Each release that ships the leases in
  the shared directory would make a later move harder.
- My call, 2026-12-02, from review finding 1: a command keeps one lease
  handle for each stripe, shared by its reads and its writes, and a store
  that turns off releases the leases of the command. A handle for each held
  segment could reach the open-file limit of the process in a large build. A
  store that is off reads nothing again, so its leases protect nothing. The
  wider lease design waits for Cal in
  `plans/follow-ups/render-lease-stripes-hold-neighbours.md`.
- My call, 2026-12-02, from review finding 2: a composition that renders
  again outside a capture is walked before it enters the render cache. It
  enters the render cache and goes to the store only when the walk and the
  link checks of its side pass. Before, a route that passed its checks once
  let new bytes of that route reach the store without a resource check. A
  check bound to the bytes of every offer is in
  `plans/follow-ups/render-store-offers-unchecked-compositions.md`.
- My call, 2026-12-02, from review finding 7: the one-shot writer starts
  before the command can offer. Its constructor returns after the writer
  first waits for work. Before, an offer that met the writer's first check of
  its queue was dropped, so a test of the first write depended on thread
  timing.
- My call, 2026-12-02, from review finding 106, changed in fix round 2 by
  review finding 118: one completion owner for `build` and `publish`,
  `CommandDocuments`, drains before it releases. Its drain step finishes the
  held writes of a successful command, in `publish` after the Complete
  answer. Its later release step ends the hold of the command on its
  entries. Stage 2 uploads between the two steps, so the upload reads
  entries that the command still holds. A publish test calls the real
  publication adapter with that owner, and it keeps a second write queued
  until completion starts. The build fixture runs the production build path.
  The test of a cancelled command exercises the writer only. A completion
  step in the publish flow alone was rejected, because the build test then
  called the finish helper itself, and no command-level test checked the
  drain.
- My call, 2026-12-02, from the gate failures of 2026-12-02: the tests and
  the mockup determinism guard give each build that must render its own Mokly
  cache. A second build in the same path now reuses the stored documents, so
  a check that compares two renders, or that needs a render to change an
  input, would compare a render with a stored copy.
- My call, 2026-12-02, from review finding 112 of round 2: a `Session` read
  returns its composition only through the owner of its final link checks.
  That owner returns a checked value. In the fallback read, the closure walk,
  the render cache insert, the closure record, and the offer take that value.
  So no early exit of the optional cache work can skip a link check again, as
  the fix of finding 2 did. A link check before the cache work with no checked
  type was rejected, because it depends on where each early return sits. A
  checked value in the offers of the render store waits in
  `plans/follow-ups/render-store-offers-unchecked-compositions.md`.
- My call, 2026-12-02, from review finding 113 of round 2: the lease table
  runs no file call under its lock. A first lease of a stripe opens and locks
  its lease file outside the lock, then records the handle under it. The
  handle of a lost race or of an emptied stripe closes after the lock is
  released. The table lives in a type that cannot reach the lock files. So a
  store read never waits for the file work of another operation. Two
  operations that race on one new stripe can hold one extra handle for a
  moment. A lease slot for each stripe was rejected, because it still runs
  file work under each slot and turns contention on one stripe into a miss.
- My call, 2026-12-02, from review finding 114 of round 2, changed in fix
  round 2 by the code fix of that finding: a store fault stops the pending
  work of the writer at once. One stop on the shared state of the writer
  drops the queued writes, counts them as drops, and closes admission. A
  fault of a read, a save, the initialization, the thread start, or the
  release after the join takes this stop. The writer also checks the off
  state before each batch, encode, and save, because that state starts
  before the stop closes admission. So a successful command spends no work
  on writes that the store can no longer save. This call first rejected these
  checks in place of the stop. They change the shared Serve loop as much as
  the stop, and each fault site would still need its own step.
- My call, 2026-12-02, from review finding 115 of round 2: the benchmark owns
  one cache home for each generated fixture, next to the fixture and outside
  its repository. Every child of a benchmark call on that fixture uses it.
  Each cold run empties its render kind, and the home goes with the fixture.
  So a cold reset never deletes entries or lock files that another command
  holds in the user's cache home. A private home for the build pair alone was
  rejected, because one call would then use two homes that the cache
  announcements do not tell apart. One scheduler of the cache states of every
  scenario waits in `plans/follow-ups/benchmark-cache-state-owner.md`.

### Stage 2: the render cache exchange

- My call, 2026-12-01: only `publish` uses the exchange, and only when
  `--cache-endpoint` or `MOKLY_CACHE_ENDPOINT` names a receiver. The bearer
  token is the token of the upload exchange, with its grammar and redaction.
  A cache URL that the publication receiver advertises was not chosen,
  because the Plan request comes after the build, and receiver paths stay
  opaque to the CLI.
- My call, 2026-12-01, changed on 2026-12-02 by decision 5 E: the exchange
  moves documents in batches. One lookup request lists the store keys of a
  side. The receiver answers with the keys that the caller's read scopes
  hold, grouped by pack, with a fetch URL for each pack and a byte range for
  each key. The CLI merges the ranges of one pack into as few requests as it
  can. One request for each document was not chosen, because conductive
  has 6,884 views on each side.
- My call, 2026-12-01: after the graph preparation of a side knows its store
  keys, and before the first render of that side, the CLI fetches the held
  documents into the local store, and holds them until the command ends, as
  decision 2 E says. The base side fetches
  only the keys that the head fetch did not bring. Renders then read them as
  local hits, so the graph needs no remote reads. The fetch writes entries to
  disk in batches with a fixed buffer, so it adds no document memory.
- My call, 2026-12-01, changed on 2026-12-02 by decision 5 E: after the
  publication's Complete answer, the CLI uploads the documents that this
  command rendered and that the lookup did not find, from the local store,
  in packs. An upload request names the size and the SHA-256 of each pack,
  and its answer gives a URL and headers for each pack. The CLI writes each
  pack, then sends one commit request with the byte range of each key in
  each pack. Each request has the 120-second limit of the upload exchange,
  and the whole upload stops after 300 seconds. A cache upload never delays
  or changes the publication result.
- My call, 2026-12-02, under decision 5 E: a pack is a sequence of complete
  remote entries, at most 16 MiB in total. Each entry keeps its own header,
  so a byte range of whole entries checks itself, and a pack has no header of
  its own. 16 MiB keeps a pack far below the 64 MiB object cap of the file
  store and the memory that the API gives one upload, and a conductive side
  needs tens of packs, not thousands of objects.
- My call, 2026-12-01: the CLI checks the format version, the Mokly version,
  the digest, and the store key of each fetched document before it stores it.
  It trusts the receiver for the content under a key, because a key names the
  inputs, not the output. The scope rules protect that content.
- My call, 2026-12-01: a fault of the exchange turns it off for the rest of
  the command, with one warning line for each fault class. The command then
  renders as it would without the remote cache. A rejected document renders
  locally and adds the entry warning once. Review finding 104 added on
  2026-12-02 that a fetch that answers 404 is a miss for the keys of its
  range, not a fault, because a receiver can remove a pack after its lookup
  answer. The exchange stays on for the other packs, the other side, and the
  upload, and the upload treats those keys as not found.
- My call, 2026-12-01: a remote entry holds one document with the lossless
  content of a render store document. Its header names the entry format
  version 1, the Mokly version, the store key, and the SHA-256 of the
  payload. The format inventory lists it. Under decision 5 E, packs group
  entries for storage and transfer.
- My call, 2026-12-01: `--debug-timings` adds `cache.lookup`,
  `cache.fetch`, and `cache.upload` spans with their key, document, and byte
  counts. The command adds no ordinary output line, apart from the warnings.
- My call, 2026-12-02: a lookup answer can give fetch and upload URLs on
  another origin, such as signed storage URLs. The CLI sends the bearer
  token only to the origin of the cache endpoint, and no credential to any
  other origin. So a receiver can later serve its packs from signed storage
  URLs, as options B and C of decision 5 do, without a new CLI release. The upload exchange keeps its rule that every
  URL shares the origin of its endpoint.
- My calls, 2026-12-02, on the exchange details that the Mokly docs left
  open:
  - The exchange page gives the wire form of each request and answer now,
    modelled on the upload exchange: JSON bodies with `schemaVersion: 1`,
    store keys as lowercase hexadecimal strings, fetches with the HTTP
    `Range` header, the commit URL in the answer to the upload request, and
    a commit that a repeat accepts with the same answer. One protocol
    fixture, `docs/protocol/fixtures/render-cache-exchange-v1.json`, holds
    an example of each message, and both the CLI and Mokly Cloud test
    against it, as they do with `upload-plan-v1.json`. So Milestones 5 and 6
    can run in parallel without drift. Changed on 2026-12-02 by review
    findings 151, 202, and 203: Mokly Cloud keeps its own exchange types, as
    it does for the upload exchange, so the pages and the fixture are the
    only shared contract. The fixture holds short opaque pack bytes and the
    answers of Mokly Cloud. Milestone 4.2 copies it to the cloud contract
    fixtures before Milestones 5 and 6 start.
  - Each entry header also names its payload length, and the lookup answer
    gives a byte range for each key. So a damaged entry never spreads past
    its own range.
  - The lookup answer and the upload request name the pack format version.
    A reader rejects another version before it reads a range, so the pack
    keeps the rule that every exchanged format carries a version number.
  - An empty `MOKLY_CACHE_ENDPOINT` counts as not set. Another invalid
    endpoint gives the fetch warning, and `publish` continues without the
    exchange, because no cache fault fails a command. An empty assigned
    `--cache-endpoint=` still fails as `cli-invalid`, as every empty
    assigned value does.
  - `publish` prints its result line at the Complete answer. A cancellation
    during the cache upload stops it with the upload warning, and the exit
    status stays 0, because the cache upload never changes the exit status.
  - The lookup and the fetch of one side stop after 300 seconds in total,
    retries included. At that limit, a fetch fault turns the exchange off.
  - At most 8 fetch or pack write requests run at once. That is a fixed
    bound of the exchange. `--upload-concurrency` keeps its meaning.
  - When the local store is off, `publish` sends no cache request and gives
    no second warning. A fetched entry that the store drops is a normal
    event, and its view renders.
  - A user of the public GitHub Action sets `MOKLY_CACHE_ENDPOINT` in the job
    environment, and the CI guide says so. The action gains no input.
  - The `build` scenario of the scale fixture records a cold run with an
    empty store and a warm run.
  - A remote entry that the CLI rejects stays until the receiver expires it,
    because the commit keeps the first write. Each build renders its view
    meanwhile.
  - The exchange has three warning classes, entry, fetch, and upload, each
    at most once for each command. A remote entry fault has its own text, so
    a user can tell it from a local store fault.
- My calls, 2026-12-02, from the second pass of the exchange pages:
  - The upload request also carries at most 16 MiB of JSON, beside the
    lookup and the commit, because a large first upload lists hundreds of
    packs. Its 16 KiB limit was rejected for that reason.
  - The CLI uses the `uploadUrl` of the first lookup answer, because one
    upload needs one URL.
  - A side with more than 100,000 keys looks up the first 100,000 in
    ascending order, and an upload of more than 100,000 documents takes the
    first 100,000 in the same order. A side without a key sends no lookup.
  - A byte range is an `offset` and a `length`. Ranges that touch join into
    one `Range` fetch, and the CLI requests no other byte.
  - A fetch succeeds only with status 206 and a matching `Content-Range`.
    A 200 answer is a fault, so the CLI never reads a whole pack for a small
    range. Mokly Cloud answers a pack read with 206, a pack write with 201,
    or 200 for a repeat, and a commit with 200.
  - The headers in the upload answer may not name `Authorization`,
    `Content-Length`, `Host`, or `Transfer-Encoding`.
  - A pack write or a commit succeeds on any 2xx, and the CLI reads no
    commit body.
  - Review findings 55 and 57, 2026-12-02: the messages page names the JSON
    requests, the lookup, the upload request, and the commit, and the JSON
    answers, those of the lookup and the upload request, once. Each shared
    rule names its set: a JSON request body holds at most 16 MiB, and a JSON
    answer needs status 200 and JSON. So the commit keeps its own rule, and
    no step drops out of a shared bound.
  - The commit groups its entries by pack digest, in the order of the upload
    request, and the entries cover each pack with no gap.
  - A receiver keeps an upload open for at least the 300 seconds that the
    CLI allows.
  - A document whose entry does not fit in one pack is not uploaded.
  - The status table maps 400, 401, 403, 404, 410, and 413 to the cloud
    error reasons. The CLI retries 408, 429, 500, 502, 503, and 504.
  - The lookup answer gives the pack version of each pack, and Mokly Cloud
    stores the version that the upload request names.
- My call, 2026-12-02: the public GitHub Action at `.github/actions/publish`
  installs the CLI at a fixed path under `$RUNNER_TEMP`, named by its version,
  instead of a new random directory. The toolchain identity holds the real
  path of the Mokly package, so a random path gives each run its own keys,
  and no run reuses a React document. The protocol requires only runner
  temporary storage, as its
  [GitHub Action](../docs/protocol/mokly-upload.md#github-action) section
  says, so the requirement stays.

### Stage 2: Mokly Cloud as a receiver

- My call, 2026-12-01: the receiver routes live under
  `/v1/projects/{projectId}/render-cache`. The lookup answer gives the fetch
  and upload URLs, as the Plan answer gives the Blob URLs. Under decision 5
  E, the routes are the lookup, the upload request, the pack write, the pack
  read with a byte range, and the commit.
- My call, 2026-12-02: the receiver has no route that lists keys or entries.
  A lookup names its keys, and only someone with the sources and the same
  Mokly build can compute them. So a cache read reveals nothing that the
  sources do not give.
- My call, 2026-12-02, from review finding 101, option A: the URL of each
  pack in a lookup answer carries an expiring read capability. The API signs
  and checks it as the catalogue capability of private access
  (`docs/protocol/cloud/catalogue-hosting.md`), with HMAC-SHA-256 and an
  audience of its own. It binds the bearer identity, the project, the scope
  that the lookup resolved, the pack, and the granted entries as a set over
  the entries of the pack. It lives at least the 300 seconds of the lookup
  and the fetches of one side, retries included. A pack read that fails it
  answers 403 `upload-forbidden`, which the CLI treats as a fault, never 404,
  because a 404 is a miss. A list of byte ranges was rejected, because a
  16 MiB pack can hold about a thousand entries. A check of the pack's scope
  alone was rejected, because a pack read names no branch or pull request,
  and every entry of a readable pack would be open to the caller. Entry
  encryption, option D, waits for Cal in
  `plans/follow-ups/render-cache-entry-encryption.md`. Changed on 2026-12-02
  by review finding 201: a pack read checks the signature, the expiry, and
  the bearer first. When they pass, a removed pack answers 404 for any range,
  so no range data outlives the pack. A range outside the granted entries of
  a stored pack answers 403. A 403 for an ungranted range of a removed pack
  was rejected, because the receiver would then keep the ranges of each
  removed pack, and a removed pack serves no byte.
- My call, 2026-12-01: a build grant authorizes the cache of its project
  while its build attempt runs with a live lease. That holds also after the
  publication's ready commit consumed the grant for uploads
  (`crates/mkc-publications/src/upload_authorization.rs:154-170`), because
  the CLI uploads cache entries after its Complete answer. The server derives
  the scopes from the build record: the default branch, a branch, or a pull
  request (`crates/mkc-store-interface/src/build.rs:24-32`). A project token
  follows decision 1.
- My call, 2026-12-01: a default-branch build reads and writes the default
  scope. A pull request or branch build reads its own scope first, then the
  default scope, and writes only its own scope. A `rerun` build uses the
  scopes of the build that it repeats.
- My call, 2026-12-02, under decision 1 E: project-token uploads use CI
  scopes, which cloud builds never read. A writer-token upload that declares
  the branch of its right reads the shared CI scope and the default scope,
  and writes the shared CI scope. Every other
  project-token upload reads the shared CI scope, the default scope, and the
  CI scope of its declared branch or pull request, and it writes only that
  last scope.
- My call, 2026-12-02: the writer right names one branch. An admin sets it
  when the token is created and cannot change it later, and a new token
  replaces a wrong one. A project with a repository link fills in its
  default branch. A fixed right needs no edit flow, and the branch keeps the
  honest runs of other branches out of the shared CI scope when an admin
  gives one writer token to every job.
- My call, 2026-12-01, changed on 2026-12-02 by decision 5 E: packs live in
  the file store apart from the `sha256/` publication blobs, with their own
  tables and their own collector. The `blobs` table counts references only
  through publication files
  (the trigger function `publication_file_reference` at
  `crates/mkc-db/migrations/202609271200_project_owned_blobs/up.sql:48`),
  so a separate store keeps publication blob collection unchanged. Under
  decision 3 B, packs live under their own prefix in the publication bucket. One table records each pack with
  its project, scope, size, digest, and written and used times. Another
  records each key with its pack and byte range. The bound and the retention
  of decision 3 act on whole packs, and a read of any range of a pack updates
  its used time. The migration has a `down.sql` that reverses it. Project and
  workspace deletion remove the rows at once, and the objects after the
  collector's grace and the version rules of their bucket.
- My call, 2026-12-01, kept by decision 5 E: the API serves pack ranges
  only to bearer requests,
  as `application/octet-stream` with `X-Content-Type-Options: nosniff`, and
  never to a cookie session. A cache entry is a compressed record for the
  CLI, not a publication file, so the rule that the app and the API never
  serve publication files, in the cloud
  [boundaries](../docs/architecture/cloud.md#boundaries), still holds.
  A cache route on the catalogue server was not chosen, because that server
  serves only ready publications on their own hosts.
- My call, 2026-12-01, changed on 2026-12-02 by decision 5 E: the receiver
  checks the size and the SHA-256 of each pack when it is written. At the
  commit, it checks that each byte range lies inside its pack and that no two
  ranges overlap. It parses no entry, so a new Mokly entry format needs no
  cloud change. Entries of an earlier Mokly build never match a new key, and
  they age out. Cache requests share the upload memory budget of the API
  process, and the lookup, upload request, and commit bodies have their own
  bounds above the 16 KiB JSON limit.
- My call, 2026-12-01: no billing plan limits the cache, because billing
  defines no usage limit, as for builds. No route adds a rate limit for each
  project, as the upload routes have none.
- My call, 2026-12-01: the daily maintenance command of the API collects the
  expired and evicted packs, beside publication retention.
- My call, 2026-12-02, under decision 3 B, changed in fix round 2 by review
  finding 206: the bound is 20 GB, 20,000,000,000 bytes, for each project, as
  Cal asked. Sizes are decimal: 1 GB is 10^9 bytes. This call first chose
  20 GiB, because the other cache bounds use the binary unit. That choice was
  rejected, because it raised the bound of the user decision by about 7.4
  percent.
- My call, 2026-12-02, under decision 3 B: the publication bucket keeps
  versions, a 7-day soft delete, and a 30-day rule for old versions
  (`infra/terraform/modules/storage/main.tf:22-52`). So a deleted pack stays
  stored about 37 more days, and the Privacy Policy says so. At the bound,
  with every pack replaced each 14 days, a project costs up to about $1.46
  each month in storage.
- My call, 2026-12-02, under decision 3 B: a scope of a project without a
  repository link, and the shared CI scope, get no branch or pull request
  events. They go only by age and by the bound.
- My call, 2026-12-02, from the docs check of stage 1: when the final trim of
  a command meets a lock that another process holds, the command skips the
  trim, and the next open or write trims the store, because no cache
  operation waits for a lock. Waiting at exit was rejected for that reason.
- My call, 2026-12-02, under decision 2 E: a command holds its entries as
  the common cache rules hold a lease. A crash leaves the store above its
  bound until the next cache open evicts.
- My calls, 2026-12-02, on the receiver details that the cloud docs left
  open. Each one follows an existing upload rule unless it says otherwise:
  - Cache requests record no build upload outcome, because a cache fault
    never changes the publication result.
  - Cache routes apply the `publishingAllowed` gate of the upload routes.
  - A build-grant request that names another branch or pull request than its
    build record is refused with `upload-forbidden`, as the upload envelope
    check refuses it.
  - A pack read checks the read capability of its URL. Pack ids are UUID
    v7, as every entity id. Changed on 2026-12-02 by review finding 101: a
    check of the pack's scope alone guarded each read before.
  - A pack read that answers `not-found`, because eviction or the age limit
    removed the pack after the lookup, is a normal miss for its keys. Their
    views render, with no warning, and the exchange stays on. Review finding
    104 added on 2026-12-02 that the upload treats their keys as keys that
    the lookup did not find, and that the exchange pages state the miss.
  - A lookup and a commit each carry at most 100,000 keys and 16 MiB of
    JSON, which holds the largest catalogue that the upload limits allow.
    `docs/protocol/cloud/rest-transport.md` lists them beside the other
    exceptions to the 16 KiB JSON limit.
  - The API receives a pack body within 120 seconds, as it receives a blob.
  - An upload that is not committed 60 minutes after its upload request
    expires, as a publication attempt does. The collector deletes the
    objects of expired, evicted, and deleted packs after a 24-hour grace, the
    grace of publication blobs.
  - The 20 GB bound counts committed packs and the declared sizes of open
    uploads. An upload request first evicts least-recently-used packs. When
    it still cannot fit, it is refused with `upload-unavailable`, and the
    CLI treats that as a cache fault. The daily maintenance also evicts.
  - A lookup never answers a pack that is 14 days old or older. The daily
    maintenance deletes those packs, and the scopes of deleted branches and
    closed pull requests. No build reads a closed reference's scope.
  - A commit that names a key that its scope already holds keeps the stored
    entry, so the first write wins. Review finding 201 added on 2026-12-02
    that a key of an evicted or expired pack no longer counts as held.
  - A commit that names a pack that was not written in full, or a pack of
    another upload, is refused with `validation-failed`.
  - Read order: the caller's write scope first, then the shared CI scope,
    then the default scope. This corrects the call above: a writer-token
    upload also reads the default scope, as option B, which E extends, says.
  - Pack reads stream from storage and charge no upload memory. Each JSON
    request, the lookup, the upload request, and the commit, charges its body
    size, and pack writes charge their pack size. Review finding 57 added the
    upload request on 2026-12-02.
  - The maintenance command reports the counts of deleted packs, as it
    reports its other counts.
  - A request's reference is its pull request when it names one, otherwise
    its branch. So a writer token never writes the shared CI scope from a
    pull request.
  - A build grant must also be unexpired, as for uploads.
  - The API takes the writer branch as sent. The create screen starts the
    field with the repository's default branch.
  - Names: the routes `lookupRenderCache`, `requestRenderCacheUpload`,
    `writeRenderCachePack`, `readRenderCachePack`, and
    `commitRenderCacheUpload`; the tables `render_cache_packs` and
    `render_cache_entries`; the storage prefix `render-cache/`; the owner
    crate `mkc-publications`. They reuse the existing reasons and add none:
    `upload-plan-required` for the plan gate, `upload-forbidden` for a
    branch mismatch and for a pack read that fails its read capability,
    `upload-unauthorized` for a bad bearer,
    `upload-unavailable` for a full bound or memory budget,
    `upload-timeout` for a slow pack body, `upload-expired` after the upload
    expiry, `upload-blob-mismatch` for a pack of the wrong size or digest,
    `validation-failed` for a bad commit or pack size, `payload-too-large`
    above the body bounds, and `not-found` for a pack that the receiver
    removed after the lookup. Changed on 2026-12-02 by review finding 101:
    `not-found` answered a pack outside the read scopes before.
  - The token field is `sharedCacheBranch`, the name that the mockups use.
- My calls, 2026-12-02, from the mockups of Milestone 1:
  - The Branch field uses the branch grammar of the upload envelope: not
    empty, at most 255 UTF-8 bytes, and no control characters. Create waits
    for text in the field, as it waits for the name, and the API answers a
    bad value with `validation-failed` on that field. A check that the branch
    exists on GitHub was not chosen, because token creation would then
    depend on GitHub, and the field starts with the default branch.
  - The Branch field shows only while the shared cache switch is on, and it
    starts with the repository's default branch.
  - A writer token's row shows its branch between the prefix and the dates.
    Ordinary rows show no branch line.
  - No copy says that the branch cannot change, because the row has no edit
    action, and a new token replaces a wrong one.
  - The mockups draw a writer token and an ordinary token in the list. They
    do not draw a project without a repository link, a revoked writer row,
    or a member's read-only view, because no requirement asks for them.
- My call, 2026-12-01: the Privacy Policy gains the cache as a stored data
  kind with the retention of decision 3, in the same change, as
  `docs/protocol/cloud/site-legal.md:101-102` requires.
- My call, 2026-12-01: the runner passes `MOKLY_CACHE_ENDPOINT` to every
  publish step, beside `MOKLY_ENDPOINT` and `MOKLY_TOKEN`
  (`crates/mkc-build-sandbox/src/command.rs:47-53`). An older CLI ignores the
  variable, so the runner needs no version check.

## Decisions

Each decision waits for Cal. Its recommendation is a proposal of 2026-12-01,
not a choice. The options check of 2026-12-01 added options to each decision
and changed each recommendation. Its report is
`.context/remote-render-cache/options-check-2026-12-01.md`.

### 1. Which uploads may write documents that builds reuse

Answered on 2026-12-02: Cal chose E.

- **Severity:** High. **Effort:** Small.
- **Source:** Design.
- **Category:** Security.
- **Location:** `docs/protocol/cloud/publication-upload.md:22-52` and
  `crates/mkc-store-interface/src/token.rs:9-27`.
- **Terms:**
  - **Project token:** a token that a project admin creates. CI passes it to
    `mokly publish`. It names one project and no branch.
  - **Build token:** the token that Mokly Cloud gives one cloud build attempt.
    The server knows the branch or the pull request of that build.
  - **Planted document:** a cached document whose content differs from an
    honest render of its store key.
- **Background:**
  - Each cached document has a store key and a scope. A lookup searches only
    the scopes that the caller may read.
  - A cloud build uploads with a build token. The server takes the branch or
    the pull request from the build record, and it refuses an upload whose
    envelope differs from that record
    (`crates/mkc-publications/src/envelope.rs:44-61`). So only default-branch
    cloud builds write the default scope, and they run the code of the default
    branch.
  - A CI upload uses a project token. The token works until an admin revokes
    it.
  - The CLI takes the branch and the pull request from the GitHub Actions
    variables or from Git, under the upload
    [repository and revision identity](../docs/protocol/mokly-upload.md#repository-and-revision-identity).
    The server stores them as sent and checks neither
    (`crates/mkc-publications/src/envelope.rs:29-41`).
  - In GitHub Actions, a workflow run on any branch of the repository can read
    a repository secret. So anyone who can push a branch can use the token.
    Fork pull requests get no secrets. An environment secret can be limited to
    protected branches.
  - Honest uploads write only the scope of their own branch under every
    option. The scopes matter when a token holder declares a false branch.
  - The server cannot detect a planted document. A store key names the inputs
    of a render, not its output. Only a new render can check the output, and
    that removes the gain.
  - Reads reveal nothing new. The receiver has no route that lists keys. A
    lookup must name each key, and only someone with the sources can compute
    it.
  - A token holder can already publish a false catalogue for any branch. It
    lasts until the next real publication of that branch.
  - A planted document lasts longer. Each later upload that reads its scope
    publishes it again, until an input of its view changes, its entry
    expires, or a Mokly release changes every key. It can also hide a real
    change from the Changes of later pull requests, or show a false one.
  - A project without a repository link has no cloud builds, and the server
    does not know its default branch
    (`docs/protocol/cloud/viewer-read-model.md:56-57`).
  - A document that a sidecar renders matches only at the same absolute path
    of the Mokly package and the same Node version
    (`packages/mokly/src/sidecar/toolchain.ts:39-51`). Cloud builds run at
    `/workspace/repo`, and CI runners use other paths. So CI uploads and cloud
    builds seldom share a React document, under every option.
  - The public GitHub Action installs Mokly in a new random directory on each
    run (`.github/actions/publish/action.yml:46`). So today, two of its runs
    never share a React document. The design call of 2026-12-02 fixes the path
    for every option.
  - Conductive publishes through cloud builds, so this decision does not
    change its gain. Nobody knows how many projects publish from CI.
- **Problem:** The server cannot check the branch of a CI upload. Under a rule
  that trusts the declared branch, a token holder can write documents that
  later default-branch uploads publish. The plant then outlasts real
  publications and goes around the review of the default branch.
- **Impact if no action:** The cache rules cannot say what a CI upload may
  write, so stage 2 cannot serve CI.
- **Root question:** Which uploads may write documents that later uploads of
  the default branch reuse, when a project token proves only its project?
- **Options:**
  - **A.** Trust the declared branch and pull request, as publications do.
    CI uploads and cloud builds share the scopes. CI reuse is full. Any token
    holder can plant into the default scope, and later cloud builds and CI
    uploads of the default branch publish the plant. Effort: Small.
  - **B.** CI uploads get CI scopes of their own, by their declared branch. A
    CI upload reads the default scope of the cloud builds and its own CI
    scopes, and it writes only CI scopes. Cloud builds never read CI scopes.
    CI reuse is full. Any token holder can plant into the CI scope of the
    default branch, which later CI uploads of that branch publish. On a
    project without a repository link, B protects no better than A. Effort:
    Medium.
  - **C.** CI uploads only read the scopes of the cloud builds, and they write
    nothing. Nobody can plant. CI gains almost nothing, because CI and cloud
    builds seldom share a React document. Effort: Small.
  - **D.** A CI upload proves its branch with a GitHub Actions OIDC token
    before it writes the CI scope of the default branch. GitHub signs that
    token, and it names the repository and the branch of the job. Only jobs
    on the default branch write that scope. The workflow needs the
    `id-token: write` permission. A project without a repository link needs a
    new setting that names its repository. Other CI providers cannot write
    that scope. Effort: Large.
  - **E.** As B, but only a project token with a new writer right writes the
    CI scope of the default branch. An admin gives that token only to
    default-branch jobs, such as through a GitHub environment secret. It works
    on any CI that can limit a secret to a branch. A wrong setup gives back
    the risk of B. It needs a migration, a change to the token dialog with a
    mockup, and a guide. Effort: Large.
  - **F.** Pull requests only. A project-token upload reads and writes only
    the CI scope of its declared pull request. A branch upload does not use
    the cache. Cloud builds never read a CI scope. The second and later runs
    of each pull request reuse its earlier runs. Runs on the default branch
    and first runs render everything. A token holder can plant only into the
    CI scope of one pull request, whose publication it can already forge.
    Effort: Small.
- **Left out:**
  - A scope for each token, because it is E when the default branch has its
    own token, and B when one token serves all branches.
  - A check of the content, because only a new render can check an output,
    and that removes the gain.
  - A check that the declared commit is on the default branch, because it
    proves the commit, not that the uploader rendered it.
- **Wider fix:** E. It controls who writes a shared scope on every CI
  provider. D does the same for GitHub Actions only, at the same effort.
- **Previous examples:**
  - The upload envelope treats repository identity as an assertion
    (`docs/protocol/cloud/publication-upload.md:51-52`).
  - The server refuses a build upload whose envelope differs from its build
    record (`crates/mkc-publications/src/envelope.rs:44-61`). The cloud build
    scopes use the same server-side facts.
- **Related:**
  - Decision 4. A and B leave a way to plant into the default branch, so a
    recovery matters more under them.
  - Decision 3. Under its options A, B, and E, a pull request scope goes when
    the pull request closes. That also ends a plant under F.
- **Recommendation:** F. It removes every path from a project token to the
  documents of the default branch and of cloud builds, at a Small cost, and
  CI still gains on repeat runs. E best protects full CI reuse on every
  provider, at a Large cost. The first recommendation was B. The options
  check changed it, because B protects no better than A on a project without
  a repository link. On 2026-12-02, F gained the rule that cloud builds never
  read a CI scope.
- **Action:** ask the user, because the options trade CI reuse against a
  plant path, and no option is clearly best.

### 2. How large the local render store may grow

Answered on 2026-12-02: Cal chose E.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** the render store row of the
  [budgets at the base of this branch](https://github.com/mokly-ai/mokly/blob/3205652bf6f2c3fdebde808f7934980bd8b1bed8/docs/protocol/mokly-timings.md?plain=1#L222),
  and the `CAPACITY` constant of `crates/mokly-compare/src/render_store.rs`.
- **Background:**
  - The render store keeps at most 128 MiB per repository. Eviction removes
    whole entries, least recently used first.
  - The other cache kinds keep 2 GiB for sources, 2 GiB for dependencies,
    and 512 MiB for bundles, per repository. Eviction never removes a leased
    entry, under the cache
    [location and ownership](../docs/protocol/mokly-base-cache.md#cache-location-and-ownership).
  - The 128 MiB bound came from Serve: a cold pass of a 1,508-view catalogue
    stored 1,494 documents in about 21 MiB, as the
    [bound decision at the base of this branch](https://github.com/mokly-ai/mokly/blob/3205652bf6f2c3fdebde808f7934980bd8b1bed8/docs/protocol/mokly-render-store.md?plain=1#L207-L212)
    says.
  - In stage 1 the store keeps the views that the captures drop, and
    assembly reads them back in route order. In stage 2 the CLI fetches
    remote documents into it.
  - The cloud build template sets no disk size
    (`infra/e2b/build/e2b.toml:1-4`).
- **Problem:** A build that writes more than the bound evicts each entry
  before it reads it again, because it reads in route order. So it gets almost
  no reuse, and a fetch above the bound fails in the same way. The head
  capture keeps 986 of 6,884 conductive views in 256 MiB, which puts one
  conductive side near 1.7 GiB. That is an estimate until Milestone 3
  measures it.
- **Impact if no action:** Large catalogues keep their second renders, and the
  remote cache cannot fetch a side for them.
- **Root question:** How does one `build` or `publish` keep each document
  that it renders or fetches until it reads it again, and how much stays for
  later commands?
- **Options:**
  - **A.** Keep 128 MiB for every command. No requirement changes, and large
    builds keep their second renders. Effort: Small.
  - **B.** Raise the bound to 2 GiB for every command, like the source and
    dependency kinds. A catalogue whose working set passes 2 GiB still gets
    almost no reuse. Effort: Small.
  - **C.** Give `build` and `publish` their own namespace of 2 GiB, and keep
    128 MiB for Serve. Serve and the builds then share no documents, and the
    limit of B stays. Effort: Medium.
  - **D.** A bound that follows the command: each command may keep all of
    its own documents plus a fixed margin. Disk use then grows with the
    catalogue, unlike every other cache kind. Effort: Medium.
  - **E.** B's 2 GiB, and `build` and `publish` hold each entry that they
    write or fetch until they end, above the bound when needed, as leases do.
    When the command ends, or at the next cache open after a crash, eviction
    brings the store back to 2 GiB. Each view then renders once for every
    catalogue size. During the command, disk use grows with the catalogue,
    usually below the size of the command's own output. It changes the bound
    rule. Effort: Medium.
  - **G.** B's 2 GiB as a default, plus one environment setting that raises
    the bound, which the cloud runner sets in its sandbox. It reverses the
    decision that the store has no setting, and CI users must find the
    setting. Effort: Small.
- **Left out:** Eviction that protects the command's own entries and drops
  its later writes, because the views past the bound still render twice. The
  letter F is not used, because the options check named its new options E and
  G.
- **Wider fix:** E. The class is a working set above a fixed bound that
  evicts what it reads next, and E removes it for every catalogue size.
- **Previous examples:** The 2 GiB bounds of the source and dependency kinds
  in the [budgets](../docs/protocol/mokly-timings.md#budgets), and the leases
  that eviction never removes, under the cache
  [location and ownership](../docs/protocol/mokly-base-cache.md#cache-location-and-ownership).
- **Related:** Decision 3 sizes the cloud copy of the same documents. D, E,
  and G let disk use pass 2 GiB during a command, so Milestone 3 records the
  free disk of the cloud sandbox.
- **Recommendation:** E. It meets the stage 1 goal at every catalogue size,
  and the store returns to its bound after each command. The first
  recommendation was B. The options check changed it, because B gives almost
  no reuse to a catalogue above 2 GiB.
- **Action:** ask the user, because E changes the bound rule of the render
  store and a budget in `docs/protocol/mokly-timings.md`, and no recorded
  decision covers that change.

### 3. How long Mokly Cloud keeps cached documents

Answered on 2026-12-02: Cal chose B, with a bound of 20 GB for each project.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** the
  [publication policy](../docs/protocol/cloud/retention.md#publication-policy)
  and `infra/terraform/modules/storage/main.tf:29-44`.
- **Background:**
  - Mokly Cloud keeps every ready publication until its project or workspace
    is deleted.
  - The render cache keeps a second copy of rendered documents, with the
    private render records that a publication does not hold.
  - An entry goes stale when the Mokly build or its sources change. A new
    key then replaces it, and the old entry is never read again.
  - Under decision 5 E, the receiver keeps entries in packs of up to 16 MiB.
    So the bound and the retention act on whole packs, and the entries of a
    pack share its written and used times.
  - The publication bucket keeps object versions and a 7-day soft delete. It
    deletes an old version 30 days after it stops being current. So a deleted
    object stays stored about 37 more days.
  - The Privacy Policy lists each kind of stored data with its exact
    retention (`apps/site/src/content/legal/privacy.md:26-51` and
    `:155-189`). A retention change must update it in the same change
    (`docs/protocol/cloud/site-legal.md:101-102`).
  - No billing plan limits storage, under the
    [plan-gated writes](../docs/protocol/cloud/billing-plan-gates.md#plan-gated-writes).
- **Problem:** No rule says how much a project may store, or when an entry
  goes. Without a rule, storage grows with each Mokly release and each pull
  request. In the publication bucket, each deleted entry also stays stored
  about 37 more days.
- **Impact if no action:** Storage cost has no ceiling, and the Privacy
  Policy cannot say how long the cloud keeps these documents.
- **Root question:** How long does Mokly Cloud keep a cached document, and
  how much may one project keep?
- **Options:**
  - **A.** A byte bound of 8 GiB for each project, with least-recently-used
    eviction. An entry also goes 30 days after its last use. A branch or pull
    request scope goes when the branch is deleted or the pull request closes.
    Effort: Medium.
  - **B.** As A, but each entry goes 14 days after it was written, used or
    not. A wrong entry then lives at most 14 days. Each view then renders once
    more in some build every 14 days. Effort: Medium.
  - **C.** Time only: an entry goes 30 days after its last use, with no byte
    bound. A large project then has no storage ceiling. Effort: Medium.
  - **D.** Keep each entry as long as the publication of the build that wrote
    it. Storage then grows with the publication history, which has no expiry.
    Effort: Large.
  - **E.** B's limits, with the entries in their own bucket without versions
    or soft delete. A cheaper form keeps the shared bucket, with a rule for
    the cache prefix that deletes old versions after one day, and keeps the
    7-day soft delete. Either way, the bound and the days hold for the stored
    bytes and for the Privacy Policy. It needs a Terraform change and a file
    store binding. Effort: Medium.
- **Left out:** No retention at all, because storage would then grow without
  end. A bound for each workspace, because project counts are unlimited, and
  publications have no ceiling either. Eviction by Mokly version, because the
  byte bound already removes unused versions first.
- **Wider fix:** B. Its maximum age bounds how long any wrong entry can live,
  whatever made it wrong. E keeps that age.
- **Previous examples:** The decision of the
  [publication policy](../docs/protocol/cloud/retention.md#publication-policy)
  keeps ready publications without expiry. The Privacy Policy states the wait
  before publication files are deleted
  (`apps/site/src/content/legal/privacy.md:186-189`).
- **Related:** Decision 4. B and E also bound how long a wrong document
  lives.
- **Recommendation:** E. It bounds the cost and the life of a wrong entry,
  and its numbers hold for the stored bytes. The first recommendation was B.
  The options check changed it, because in the shared bucket B bounds only
  the live entries.
- **Action:** ask the user, because it adds a retention rule for a new kind
  of stored customer data, and E also changes the storage infrastructure.

### 4. How a project replaces a wrong cached document

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/guides/authoring/screens.md:141-144`.
- **Background:**
  - A cached document can be wrong in two ways. A render can read files,
    environment variables, or the clock, which Mokly does not support. Or a
    Mokly defect can leave an input out of the key.
  - Locally, deleting the Mokly cache refreshes every document, as the
    authoring guide says.
  - Nobody can delete the remote cache. Each cloud build would fetch the same
    wrong document again.
  - The cloud refuses a requested build of a head that already has a ready
    publication (`docs/protocol/cloud/cloud-builds.md:80-84`).
- **Problem:** A project has no way to force fresh renders in its cloud
  builds or its CI uploads.
- **Impact if no action:** A wrong document stays in each new publication
  until its key moves, its entry expires under decision 3, or a Mokly release
  changes the build identity.
- **Root question:** How does a project replace a wrong cached document?
- **Options:**
  - **A.** No control. Decision 3 and new Mokly releases clear old entries.
    Effort: Small.
  - **B.** An API route that deletes all cached documents of the project.
    Its project token and its project admins can call it. The CI guide gives
    the command. No screen changes. Effort: Medium.
  - **C.** B, plus a "Clear build cache" action in the project's settings
    dialog, with a mockup and a confirmation. Effort: Large.
  - **D.** A build option that reads nothing from the cache and overwrites
    the entries of its own scope. It needs a control on each build request,
    with a mockup. A published head also needs a new commit, or a change to
    the rule that refuses its build. Effort: Large.
  - **F.** A cache version field in the Mokly configuration, which the store
    key covers. A commit that changes the field moves every key, and old
    entries age out under decision 3. It works in Mokly Cloud, in other
    receivers, in CI, and in the local store, with no route, no screen, and
    no authorization rule. A pull request can test the refresh before the
    merge. Cost: a permanent configuration field, a commit for each refresh,
    and one cold build. Effort: Medium.
- **Left out:** Sampled renders that replace a mismatched entry, because a
  small sample finds a wrong document late, and a large sample removes the
  gain. The letter E is not used, because the options check named its new
  option F.
- **Wider fix:** F. It works wherever the open exchange runs, and C works
  only in Mokly Cloud.
- **Previous examples:** The authoring guide tells Serve users to delete the
  Mokly cache to refresh a view (`docs/guides/authoring/screens.md:141-144`).
- **Related:** Decision 3. Its options B and E limit how long a wrong entry
  lives, which makes A less costly.
- **Recommendation:** F. It covers every cause and every receiver at the
  effort of B, and it adds no destructive route. The first recommendation was
  B. The options check changed it.
- **Action:** ask the user, because F adds a field to the open Mokly
  configuration, and no requirement covers it.

### 5. Where cached documents live, and how builds download them

Answered on 2026-12-02: Cal chose E.

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design. Found on 2026-12-02, when Cal asked where Mokly Cloud
  stores data and what it costs per GB.
- **Category:** Performance.
- **Location:** `infra/terraform/modules/storage/main.tf:22-52`,
  `crates/mkc-file-store-gcs/src/credentials.rs:51-58`, the cloud
  [boundaries](../docs/architecture/cloud.md#boundaries), and the receiver
  design calls of this plan.
- **Terms:**
  - **Egress:** data that leaves Google Cloud for the internet. Google Cloud
    bills it for each GiB.
  - **R2:** the object storage of Cloudflare. It charges no egress.
  - **Signed URL:** a short-lived URL that grants access to one object by
    itself, with no bearer token.
  - **Pack:** one stored object that holds many cache entries. A fetch can
    read a part of it with a byte range.
- **Background:**
  - Mokly Cloud keeps publication files in one Google Cloud Storage bucket in
    `us-central1`, in the Standard storage class.
  - The API runs on GKE Autopilot in the same region, behind a global
    external Application Load Balancer and Cloudflare
    (`docs/ops/environment.md:3-5` and `:80-84`).
  - The receiver design of this plan stores one object for each document,
    and serves each one through the API. So each fetched GiB leaves Google
    Cloud.
  - List prices that the provider pages gave on 2026-12-02, in USD:
    - Standard storage in `us-central1`: $0.020 for each GiB-month. Live,
      old-version, and soft-deleted objects cost the same.
    - Writes cost $0.005 and reads cost $0.0004 for each 1,000.
    - Egress from the API in the Premium Tier: the first GiB of each month is
      free, then $0.12 for each GiB up to 1 TiB, $0.11 up to 10 TiB, and
      $0.08 above. The load balancer adds $0.008 for each GiB, in each
      direction.
    - Direct reads from the bucket to the internet: $0.12 for each GiB up to
      10 TiB, after 100 GB free each month.
    - Reads by a Google Cloud machine: free in the same region, and $0.02 for
      each GiB elsewhere in North America.
    - Egress in the Standard Tier, through a regional load balancer: the first
      200 GiB of each month are free, then $0.085 for each GiB.
    - Cloud CDN: $0.08 for each GiB from its caches to North America, $0.01
      for each GiB to fill them, and $0.0075 for each 10,000 lookups.
    - Egress to a CDN Interconnect provider in the same region: $0.08 for each
      GiB. Nobody has checked whether our traffic through Cloudflare gets
      that rate.
    - R2: $0.015 for each GB-month, $4.50 for each million writes, and $0.36
      for each million reads, with no egress. Each month, 10 GB-months, 1
      million writes, and 10 million reads are free.
    - A sandbox of the build template costs $0.000092 each second: $0.000056
      for 4 vCPUs and $0.000036 for 8 GiB of memory. That is about $0.33 for
      each hour.
  - Nobody has checked where E2B runs. When it runs in Google Cloud, a direct
    read from the bucket costs far less than internet egress.
  - Serve stored 1,494 documents of the `mokly-cloud` catalogue in about
    21 MiB, about 14 KiB each, as the
    [bound decision at the base of this branch](https://github.com/mokly-ai/mokly/blob/3205652bf6f2c3fdebde808f7934980bd8b1bed8/docs/protocol/mokly-render-store.md?plain=1#L207-L212)
    says.
    Nobody has measured a conductive document.
  - A conductive pull request build fetches up to 13,768 documents, 6,884 for
    each side.
    - At 14 KiB each, that is about 190 MiB, or about $0.02 of egress.
    - At ten times that size, it is about 1.9 GiB, or about $0.24.
    - The whole sandbox time of the 480.8 s conductive build cost about $0.044.
  - In a build of Conductive at `3371d05f2` on a 4-vCPU computer, one render
    took 43 to 49 ms while four renders ran at once. That is about $0.000001
    of sandbox time for each render. So one stored object
    for each document costs about as much to write as four or five renders.
  - A move to direct reads and writes changes the exchange. The CLI then
    writes straight to storage, and it tells the receiver with a commit
    request. So a later move to direct reads needs a new CLI release, unless
    the exchange has that form from the start.
  - Cached data is disposable. A move to another store starts an empty cache,
    with no data migration.
  - The storage client of the API has only access tokens of its workload
    identity. It has no key that signs a URL.
  - The Privacy Policy says that publication files live in Google Cloud
    `us-central1`, and that Cloudflare is not the system of record for
    customer content (`apps/site/src/content/legal/privacy.md:110-120`).
- **Problem:** Each cache download through the API leaves Google Cloud at
  about $0.13 for each GiB, and each document costs a write fee. For a large
  catalogue, the cache of one build can cost more than the sandbox time that
  it saves.
- **Impact if no action:** The remote cache makes builds faster, but a build
  can cost more than one without the cache. Nobody knows the size of a
  conductive document, or where E2B runs.
- **Root question:** How do builds read and write cached documents for less
  than the sandbox time that the reuse saves, wherever the build runs?
- **Options:**
  - **A.** Keep them in Google Cloud Storage, one object for each document,
    and serve them through the API, as the receiver design says now. Each
    fetched GiB costs about $0.13. One provider holds every customer file.
    Effort: Small.
  - **B.** Keep them in Google Cloud Storage. The API answers each lookup
    with signed URLs. The CLI reads and writes straight to the bucket, then
    sends a commit request. Egress costs $0.12 for each GiB after 100 GB free
    each month, and less when E2B runs in Google Cloud. The load balancer
    charge goes, and the API holds no cache bytes. The API needs a signing
    key or an IAM grant. Effort: Large.
  - **C.** Keep them in an R2 bucket. The API answers each lookup with signed
    R2 URLs. The CLI reads and writes straight to R2 without the bearer token,
    then sends a commit request. Downloads cost no egress. It adds a second
    store of customer content, R2 credentials in the API, and a Privacy
    Policy change. Effort: Large.
  - **D.** Keep them in an R2 bucket, and serve them from a Cloudflare Worker
    on the API's own host, after the API authorizes each lookup. Downloads
    cost no egress, and every request stays on one host. It needs Worker code
    with an R2 binding, a signed grant from the API that the Worker checks,
    and a Privacy Policy change. Effort: Large.
  - **E.** A now, with a delivery form that any store can serve. The lookup
    answer maps each group of keys to a fetch URL, with an optional byte
    range, that returns a pack of entries. An upload sends a pack to the URL
    and the headers that the answer gives, then sends a commit request. A
    later B or C stores each pack as one object behind a signed URL, with no
    CLI release, and the write fee falls by the size of a pack. It adds a
    commit step now, and eviction by pack in a store that keeps packs.
    Effort: Medium.
  - **F.** Put the cache routes on a second API host, behind a regional load
    balancer in the Standard Tier. Egress is free for 200 GiB each month,
    then $0.085 for each GiB. One provider and the bearer token path stay. It
    needs a new load balancer, host, certificate, and Cloud Armor policy.
    Effort: Large.
  - **G.** The receiver answers a key only when its download costs less than
    its render. Each upload gives the render time of each entry, and the
    receiver compares the size times the egress price with the render time
    times the sandbox price. It works for every store and every later price.
    It adds a field to the open exchange and two price settings, and the
    largest documents render again. Effort: Medium.
  - **H.** Put Cloud CDN with signed URLs in front of a cache bucket. A cache
    hit costs $0.08 for each GiB in North America, plus fill and lookup fees,
    on one provider. It needs a backend bucket, signing keys, and the direct
    form of B. Effort: Large.
- **Left out:**
  - The Cloudflare cache in front of the API, because a cached authorized
    answer could reach a caller without the token check.
  - A colder storage class, because the cache reads its data often, and the
    colder classes add read fees and minimum storage times.
  - A stronger compression, because it is not a choice of store. It cuts the
    bytes of every option by the same factor, and the store already
    compresses each document with zlib.
  - The bucket region, because it is a setting of B, and it matters only when
    E2B runs in Google Cloud.
- **Wider fix:** C, with the packs of E. C removes the egress cost at every
  document size, and packs remove most of the write fee.
- **Previous examples:**
  - Publication files already leave Google Cloud through Cloudflare, because
    the catalogue origin streams them from storage
    (`docs/protocol/cloud/catalogue-hosting.md:207`).
  - The branch `calummoore/ci-speed-r2-cache-and-sccache-trial-f6hg` tried R2
    for the Rust build cache of CI. It did not merge.
- **Related:**
  - Decision 3. Its option E puts the entries in a bucket of their own.
    Under C or D, that bucket is an R2 bucket, and its retention rules apply
    there.
  - Decision 1. The API checks the writer right before it gives any URL,
    under every option.
- **Recommendation:** E. It starts as A, and a later move to B or C then
  changes only the receiver, after the stage 1 measure gives the size of a
  conductive document and where E2B runs. Packs also cut the write fee in
  every store. C with the packs of E best removes the cost, at a Large cost.
  The first recommendation was A. The options check changed it, because B
  and C need a commit step that the form of A lacks.
- **Action:** ask the user, because no option is clearly best until the
  stage 1 measure gives the document size and where E2B runs, and C and D
  move customer content to a new provider.

### 6. The words that name the shared cache right

- **Severity:** Low. **Effort:** Small.
- **Source:** Design. The mockups of Milestone 1 raised it on 2026-12-02.
- **Category:** UX wording.
- **Location:** `docs/mockups/src/screens/product/settings/tokens-create.tsx`,
  the switch label, and `docs/mockups/src/screens/product/settings/tokens-pane.tsx`,
  the row line.
- **Background:** The plan calls the right the "writer right" and its scope
  the "shared CI scope". Neither name is product copy. The drawing names the
  right in two places: the switch label of the create modal and a line on
  the token row. The guide and the app copy these words. The protocol pages
  say "writer right" and "shared CI scope", apart from "shared cache right"
  in `docs/protocol/cloud/settings-dialog.md`. The project pane names a
  similar setting "Automatic builds", with one line under it.
- **Problem:** No doc or decision gives the product words for the right.
- **Impact if no action:** The drawn words go into the guide and the app
  without a review.
- **Root question:** Which words let an admin recognise the right and decide
  whether a token needs it?
- **Options:**
  - **A.** Keep the drawing. The switch says "Write the shared cache", and the
    row says "Writes the shared cache from `main`". No line explains the
    benefit. Effort: Small.
  - **B.** Name the right as a setting, as "Automatic builds" is named. The
    switch says "Shared cache", with the line "Every branch reuses the
    screens it renders." under it. The row says "Shared cache from `main`".
    Effort: Small.
  - **C.** Do not use the word "cache". The switch says "Share renders with
    every branch", and the row says "Shares renders from `main`". Effort:
    Small.
- **Left out:** The plan's own words, "writer right" and "CI scope", because
  they name the mechanism, not what the admin gets.
- **Wider fix:** None, because a choice of words is not a class of defect.
- **Previous examples:** The "Automatic builds" switch of the project pane.
- **Related:** Decision 7. Option B adds a helper line, and decision 7 keeps
  one under the Branch field.
- **Recommendation:** A. Its verb names only what this token adds, and that
  stays true, because an ordinary token still reads the shared cache. B's
  label "Shared cache" reads as "no cache" when the switch is off, and B and
  C claim "every branch", which is false for branches that publish through
  cloud builds, because cloud builds never read a CI scope. The options
  check of 2026-12-02 found no new option.
- **Action:** ask the user, because all three options are correct texts, and
  no copy rule picks one.

### 7. What the line under the Branch field says

- **Severity:** Low. **Effort:** Small.
- **Source:** Design. The mockups of Milestone 1 raised it on 2026-12-02.
- **Category:** UX wording.
- **Location:** `docs/mockups/src/screens/product/settings/tokens-create.tsx`,
  the helper text of the Branch field.
- **Background:** Anyone who can read a writer token can declare its branch
  and write the shared cache. So the admin must keep the token where only
  jobs on that branch can read it. The drawing says this in one line under
  the Branch field: "Keep this token in a secret only this branch can read,
  such as a GitHub environment secret." The copy contract
  (`docs/protocol/cloud/product-copy.md:53-67`) keeps information needed
  before acting at the decision point, and puts optional background in
  contextual help.
- **Problem:** The drawn GitHub example is incomplete, and it may be optional
  background, which the copy
  contract moves out of the screen.
- **Impact if no action:** The line ships with an example that names one CI
  provider.
- **Root question:** Where, and in how much detail, does the product tell an
  admin to keep a writer token in a secret that only its branch can read?
- **Options:**
  - **A.** Keep the line with its example. The admin learns what to use
    without the guide. Effort: Small.
  - **B.** Remove the example: "Keep this token in a secret only this branch
    can read." The guide gives the GitHub steps. Effort: Small.
  - **C.** Move the line to the reveal modal, where the admin copies the
    secret. Effort: Small.
  - **D.** B's line, plus a link to the guide section that gives the steps.
    It is the first help link in the product: the helper takes plain text
    only today, and product navigation must record the link. Effort: Medium.
  - **E.** A, corrected: "Keep this token in a secret only this branch can
    read, such as a GitHub environment that only this branch can deploy."
    It keeps a concrete step, but it names one provider. Effort: Small.
- **Left out:** No line at all, because a writer token in a secret that every
  branch can read brings back the risk that decision 1 removes. A line in
  both the create and the reveal state, because the copy contract says each
  thing once.
- **Wider fix:** D. A line that names no CI provider, with a link, keeps each
  provider's steps in the guide, so the screen stays correct when a provider
  changes.
- **Previous examples:** None found. No other product drawing gives helper
  text to an input.
- **Related:** Decision 6.
- **Recommendation:** B. A is not a correct text: a GitHub environment limits
  branches only after its optional deployment branch rule names them, and
  private repositories need a paid GitHub plan for environments. C shows the
  rule too late, after the token exists. Choose D if the steps must be one
  click away. The mockup agent recommended A. The options check of
  2026-12-02 added D and E and kept B.
- **Action:** ask the user, because B, D, and E are correct texts with
  different trade-offs, and no copy rule picks one.

## Earlier Work

- PR #639, merged on 2026-12-01, renders the views that assembly needs in
  parallel. It left a disk-backed capture open in
  `plans/follow-ups/head-capture-overflow-renders-twice.md`. Stage 1 reads a
  dropped view back from the render store when the store holds it, and the
  item keeps the views that still render twice.
- `plans/follow-ups/conductive-cloud-build-time-check.md` measures #639 in
  the cloud template. Its run gives the baseline of this change.
- The plan `plans/base-prepare-command.md` on the branch
  `calummoore/mokly-base-prepare-command-7jlm` adds a command that runs
  before each base render. This change keeps the base preparation, so a
  prepared base still runs that command in each pull request build.
- The brainstorm notes of 2026-12-01 are in
  `.context/remote-render-cache/notes.md` of this workspace.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Draw the writer right of decision 1 in the project token screens of the
settings dialog. Read the `mockups` and `product-ui` skills first.

- [x] Update `docs/mockups/src/entries/product/settings/tokens/create.mockup.tsx`:
      the writer right and its branch, set when an admin creates a token.
- [x] Update `docs/mockups/src/entries/product/settings/tokens/index.mockup.tsx`:
      a token row that shows the right and its branch.
- [x] Check the copy against `docs/protocol/cloud/product-copy.md`.
- [x] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test
      the changed pages.
- [x] Update the design and the TODOs of this plan for each problem that the
      mockups show.
- Evidence: the mockup report, `.context/remote-render-cache/reports/m1-mockups.md`,
  and 36 screenshots in `.context/remote-render-cache/screenshots/`.

## Milestone 2: Documentation and protocol

Depends on: 1

Write the requirements and the decisions of both stages. Each page whose
behaviour a later milestone builds starts with a status line that links that
milestone. The Privacy Policy changes in Milestone 6 instead, because it
describes the live service. The work that waits for decisions 4, 6, and 7
moved to Milestones 4.1 and 4.2 on 2026-12-02, after review finding 108.

- [x] `docs/protocol/mokly-render-store.md`: `build` and `publish` read and
      write the store on both sides. Their writes start at once, and a
      successful command finishes its held writes. Add the bound rule of
      decision 2. Replace the decision at lines 23-30 with the decision of
      2026-12-01. Split the page when it passes 250 lines.
- [x] `docs/protocol/mokly-comparison-serving.md` and
      `docs/protocol/mokly-export.md`: a view that a capture drops is read
      back from the render store when the store holds it. The serving page
      has 249 lines, so split it first.
- [x] `docs/protocol/mokly-timings.md`: the store bound of decision 2, the
      `render.store` records of `build` and `publish`, and the `cache.*`
      spans.
- [x] `docs/protocol/mokly-terminal-cache.md`: the warnings of the cache
      exchange.
- [x] A new page `docs/protocol/mokly-render-cache-exchange.md`: the
      configuration, the lookup with its packs and byte ranges, the upload
      request, the pack writes, the commit, the URL and credential rules, the
      bounds and time limits, the entry checks, the faults, and the scope
      rules that a receiver applies.
- [x] `docs/protocol/mokly-upload.md`: `--cache-endpoint` and
      `MOKLY_CACHE_ENDPOINT` of `publish`.
- [x] `docs/protocol/mokly-format-versions.md`: the remote render cache
      entry and pack, each version 1.
- [x] `docs/architecture/rust-core.md`: the store in every command, and the
      remote tier of `publish`.
- [x] A new page `docs/protocol/cloud/render-cache.md`: the routes, the
      authorization by build grant and project token, the scopes and the
      writer right of decision 1, the storage, bound, and retention of
      decision 3, the recovery of decision 4, the packs and routes of
      decision 5, and deletion with the project and the workspace.
- [x] `docs/protocol/cloud/platform-model.md` and
      `docs/protocol/cloud/settings-dialog.md`: the writer right of a project
      token, who sets it, and the token screens of Milestone 1.
- [x] `docs/protocol/cloud/cloud-build-runner.md`: `MOKLY_CACHE_ENDPOINT` in
      the publish environment. Keep the page within 250 lines.
- [x] `docs/protocol/cloud/rest-api.md` and `rest-api-surface.md`: the new
      routes, the new token fields, and their reasons.
- [x] `docs/protocol/cloud/retention.md`,
      `persistence-boundaries.md`, and
      `persistence-publication-storage.md`: the cache table, its collector,
      its storage, and its deletion.
- [x] `docs/architecture/cloud.md` and `cloud-data-flows.md`: the cache in
      the publishing flow.
- [x] Update each follow-up item that cites the decision at
      `docs/protocol/mokly-render-store.md:23-30`. The only one,
      `plans/follow-ups/head-capture-overflow-renders-twice.md`, goes in
      Milestone 3, which fixes it.
- [x] Run `npm run format:check` and
      `npm test -- tests/markdown_links.test.ts`.
- Evidence: `.context/remote-render-cache/reports/m2-docs.md`.

## Milestone 3: Stage 1, the render store in build and publish

Depends on: 2

Let `build` and `publish` read and write the render store, so that a view
that a capture drops is read back from the store when the store holds the
view, and does not render again.

- [x] Measure conductive at its current `main` with the release CLI on a
      4-vCPU computer: `mokly build --no-changes --debug-timings` and a build
      with Changes. Record the build time, the `output.stage` span, the
      sidecar renders, and the zlib size of one pass of documents. Save the
      record under `.context/remote-render-cache/`. When one pass with
      Changes does not fit the free disk of the cloud sandbox, stop and
      raise a new decision.
- [x] From that measure, estimate the bytes that one conductive pull request
      build would fetch, and their egress cost under the answer to the
      download decision, decision 5. Find out where E2B runs, because a read
      from the bucket's own region is free. When the cost passes the sandbox
      time that the cache saves, add a follow-up item, with the numbers, that
      moves the packs to signed URLs under option B or C of decision 5.
- [x] Record the free disk of a `mokly-build-v10` sandbox, which needs E2B
      access. The E2B API gives the template a disk of 23,105 MB in total,
      and the swap file takes 4 GiB of it. Check that the store's peak use
      under decision 2 fits beside the checkout, the installs, and the
      output.
- [x] Open the render store in `build` and `publish`, and read it after a
      render cache miss on both sides.
- [x] Give one-shot commands their writer rule: writes start at once, a
      successful command finishes its held writes, and a failed or cancelled
      command drops them.
- [x] Read a view that the head or base capture dropped back from the store.
- [x] Apply decision 2 E: the 2 GiB bound, and the hold of a command on its
      own entries until it ends.
- [x] Write the `render.store` state records in `build` and `publish`.
- [x] Tests, each seen to fail first:
  - [x] A build whose head capture keeps one view renders each view once,
        by the sidecar render count, and writes the same output.
  - [x] A second build of an unchanged catalogue renders no view, and its
        output bytes equal the first build's.
  - [x] A damaged entry gives the entry warning once, renders its view, and
        leaves the output unchanged.
  - [x] A cancelled build drops its held writes, and a successful build
        finishes them.
  - [x] A build whose documents pass the bound still renders each view once,
        and the store is back within the bound after the build.
- [x] Update `docs/guides/authoring/screens.md`: a render with unsupported
      inputs keeps its result across builds and publishes too.
- [x] Update the READMEs of `mokly-compare`, `mokly-graph`, and `mokly-cli`.
- [x] Measure conductive again as in the first TODO. Save the record.
- Evidence: `.context/remote-render-cache/conductive-measure-2026-12-02.md`.
  Stage 1 cut cold `build --no-changes` from 283.7 s to 206.4 s and a cold
  build with Changes from 1,041.2 s to 610.9 s. A pull request build stores
  about 0.81 GiB. The sandbox has 20.0 GiB free before its 4 GiB swap file,
  so the store fits. E2B runs in Google Cloud `us-west1`. The egress of a
  fetch through the API costs about seven times the sandbox time saved, so
  `plans/follow-ups/render-cache-downloads-cost-egress.md` records the move
  to signed URLs.
- [x] Make the `build` scenario of the large benchmark under `scripts/large/`
      record a cold run with an empty render store and a warm run, as
      `docs/protocol/mokly-timings.md` now requires.
- [x] Delete `plans/follow-ups/head-capture-overflow-renders-twice.md`,
      which this milestone fixes, and update each item that links it.
- [x] Fix round 1, from the docs check of 2026-12-02 (report:
      `.context/remote-render-cache/reports/m3-docs-finish.md`):
  - [x] Offer a view that renders again outside a capture, after its link
        checks, from `comparison_document`, so assembly, comparison
        snapshots, and move detection all reach the store.
  - [x] Hold the "Mokly cache" line only while the head renders, as
        `docs/protocol/mokly-terminal-cache.md` says.
  - [x] Bound the lease lock files with a fixed set of lock stripes, as the
        bundle cache bounds its entry locks.
  - [x] Docs: the store page says that a final trim that meets another
        process's lock leaves the trim to the next open or write; the
        timings row of `render.store.initialize` names no thread; the
        timings page lists the drain-start `render.store` record;
        `crates/mokly-graph/cache.md` names the one-shot store and the early
        offers; stale sentences in the follow-up items that stage 1 changed.
  - [x] Record the follow-up item for the Serve index limit of 16,384 stored
        documents and the unbounded one-shot index.
- [x] Remove or narrow each status line that links this milestone. Fix
      round 1 removed the last stage 1 part.
- Fix round 1 evidence: commit `e8981eaa9`; reports
  `.context/remote-render-cache/reports/m3-docs-finish.md` and
  `.context/remote-render-cache/reports/item-check-m3-2026-12-02.md`. The
  second docs check added the follow-up items
  `plans/follow-ups/render-lease-stripes-hold-neighbours.md` and
  `plans/follow-ups/serve-skips-offers-of-rerendered-views.md`.

## Milestone 4: Stage 1 verification and pull request

Depends on: 3

- The merge resolution report is in
  `.context/remote-render-cache/merge-2026-12-02/resolution-report.md`.
- [x] Run the targeted tests and the complete gate named in `AGENTS.md`.
  - Gate run 3, 2026-12-02, at `d50477642`, failed. The repository suite
    passed. Five Node tests of the viewer suite and the determinism test of
    the `cloud-mockups` suite failed because of stage 1: `build` and
    `publish` print the cache line, and a second build reuses the stored
    documents. The `cloud-rust` and `cloud-app` suites could not link
    `libpq`, and `cloud-infrastructure` found no BuildKit, which are faults
    of the computer. The other 14 suites passed. Evidence:
    `.context/remote-render-cache/gate-stage1-run3.log`,
    `.context/remote-render-cache/gate-run3-failures.md`, and the single
    suite runs in `.context/remote-render-cache/gate-run3-suites/`.
  - Gate run 4, 2026-12-02, after fix round 1, at `f5754f8d5`: all 20
    suites passed. Evidence: `.context/remote-render-cache/gate-r1/`.
  - Gate run 5, 2026-12-02, after fix round 2, on the code of `afdaf06b8`:
    all 20 suites passed. The first browser run passed every case, then
    its teardown hit the known flaky stop of
    `plans/follow-ups/flaky-example-serve-stop-git-revision.md`. Its one
    rerun passed. Evidence: `.context/remote-render-cache/gate-r2/`.
- [x] Commit with Conventional Commits and push the branch.
- [x] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
  - [x] Round 1, 2026-12-02, of `d50477642`: three first-pass reviews, of
        the code, of the Mokly docs, and of the cloud docs, mockups, and
        plans, then a check of each finding. It gave 26 findings: 2 removed,
        3 repeats of other findings, 17 to fix now, finding 5 to fix after
        the merge, and findings 52, 102, and 103, which wait for Cal.
        Findings file:
        `.context/reviews/calummoore/remote-cache-feature-jkjb/findings.md`.
  - [x] Fix round 1: apply the final call of each finding. Commits
        `049aee8d7`, `22170e45d`, `a9d4a58b2`, and `fcd108768`.
    - Code: findings 1, 2, 3, 6, 7, and 106, as the stage 1 design calls of
      2026-12-02 say, with the render store pages, the crate READMEs, and
      the status lines of finding 58.
    - Tests: the failures of gate run 3. Each test and the mockup
      determinism guard give each build that must render its own Mokly
      cache.
    - Mockups: finding 109. The create token modal opens without the writer
      right.
    - Docs:
      - Findings 55 and 57: the exchange messages name the JSON requests and
        the JSON answers once.
      - Finding 101: each pack URL carries a read capability.
      - Finding 104: a fetch that answers 404 is a miss.
      - Finding 105: the grant rule of the cache routes.
      - Finding 109: the create token modal opens without the writer right.
      - The cloud render cache page passed 250 lines, so its storage, bound,
        retention, and deletion moved to
        `docs/protocol/cloud/render-cache-storage.md`.
    - Plan: findings 107 and 108 correct this plan. Findings 55, 101, 104,
      105, 106, and 109 add tasks to Milestones 5, 6, and 7. The TODOs that
      wait for decisions 4, 6, and 7 moved to Milestones 4.1 and 4.2.
    - Milestone 3 deleted
      `plans/follow-ups/head-capture-overflow-renders-twice.md` as fixed.
      Finding 107 showed that the writer still drops some offers, so some
      views still render twice. This round restores the item, narrowed to
      the causes that remain.
    - Follow-up items that this round adds or rewrites:
      - They wait for Cal:
        `plans/follow-ups/head-capture-overflow-renders-twice.md` (finding
        107), `plans/follow-ups/render-lease-stripes-hold-neighbours.md` (the
        lease class of findings 1, 51, 3, and 53),
        `plans/follow-ups/render-store-key-checkout-paths.md` (finding 52),
        `plans/follow-ups/render-cache-entry-encryption.md` (finding 101,
        option D), `plans/follow-ups/render-cache-default-branch-writes.md`
        (finding 102),
        `plans/follow-ups/render-cache-ended-reference-scopes.md` (finding
        103), and `plans/follow-ups/render-cache-answered-pack-window.md`
        (finding 104, option C).
      - They wait for Cal and change the shared skills:
        `plans/follow-ups/partial-fix-narrows-item.md`,
        `plans/follow-ups/multi-pull-request-plan-milestones.md`,
        `plans/follow-ups/follow-up-status-line-step.md`, and
        `plans/follow-ups/follow-up-pointer-form.md`.
      - They wait until after the merge:
        `plans/follow-ups/render-eviction-unmeasured-entries.md` (finding 5)
        and `plans/follow-ups/render-store-offers-unchecked-compositions.md`
        (finding 2, option C).
      - The problems outside the review scope:
        `plans/follow-ups/assembly-fallback-skips-closure-walk.md` and
        `plans/follow-ups/graph-cache-probe-contention-text.md`.
      - Findings 110 and 111 correct other follow-up items.
  - [x] Re-review once, and report.
    - [x] Round 2, 2026-12-02, of `fcd108768`: the same three first-pass
          reviews, then a check of each finding. It gave 21 findings: 2
          repeats of other findings, finding 200, which waits for Cal, and
          18 to fix now. Option B of finding 155 also waits for Cal.
          Findings file:
          `.context/reviews/calummoore/remote-cache-feature-jkjb/findings.md`.
    - [x] Fix round 2: apply the final call of each finding. Commits
          `7b4022ac9`, `a12169d97`, and `6b5aba618`, and the plan and the
          follow-up items in the commit after them.
      - Code: findings 112, 113, 114, and 118, as the stage 1 design calls of
        round 2 say, with the comment fix of finding 150, the repeat of 113.
        Finding 152: three native builds that share one test-owned cache.
        Finding 155, option C: the reason of the writer's startup wait moves
        from the render store page to the code of the writer.
      - Tests and benchmark: findings 115, 116, and 117.
      - Docs: finding 151 with its repeat 203, and findings 153, 154, 201,
        and 206, in the exchange pages, the exchange fixture, and the Mokly
        Cloud pages.
      - Plan: findings 118, 151, 153, 201, 202, 204, 206, and 207 change
        the design, the citations, and the tasks of Milestones 4.2, 5, 6,
        and 8.
      - Finding 118 adds command-level tests of the completion of `build`
        and `publish`. A publish test calls the real publication adapter
        with `CommandDocuments`, the completion owner that both commands
        share. It keeps a second write queued until completion starts. The
        build fixture runs the production build path. Until then, the ticked
        Milestone 3 test of a successful build that finishes its held writes
        had a writer-level test only. The test of a cancelled command still
        exercises the writer only.
      - Finding 205 corrects the count in
        `plans/follow-ups/unchanged-uncaptured-views-render-base.md`.
      - Follow-up items that this round adds:
        - They wait for Cal:
          `plans/follow-ups/render-store-preparation-before-render.md`
          (finding 155, option B),
          `plans/follow-ups/render-cache-waits-and-build-deadline.md`
          (finding 200), and
          `plans/follow-ups/cloud-build-check-waits-for-cache-upload.md` (a
          new problem of finding 200).
        - It waits until after the merge:
          `plans/follow-ups/benchmark-cache-state-owner.md` (option B of
          finding 115 and option C of finding 116).
      - Follow-up items that this round changes:
        `plans/follow-ups/render-store-offers-unchecked-compositions.md`
        (finding 112, option E),
        `plans/follow-ups/head-capture-overflow-renders-twice.md` and
        `plans/follow-ups/cli-integration-tests-use-host-cache.md` (the new
        problems of finding 152),
        `plans/follow-ups/installed-docs-link-unshipped-pages.md` (finding
        154, option B), `plans/follow-ups/multi-pull-request-plan-milestones.md`
        (finding 202, option F),
        `plans/follow-ups/render-cache-ended-reference-scopes.md` and
        `plans/follow-ups/render-cache-answered-pack-window.md` (the bound of
        finding 206), and
        `plans/follow-ups/privacy-policy-omits-cloud-builds.md` and
        `plans/follow-ups/follow-up-pointer-form.md` (finding 207).
- [ ] Open the stage 1 pull request. It keeps this plan. Its description
      gives the decisions and the design calls of stage 1 with their dates,
      a permalink to this plan, and the follow-up items that it adds.

## Milestone 4.1: Stage 2 mockups for decisions 4, 6, and 7

Tags: mockup

Depends on: 1

Draw what the answers to decisions 4, 6, and 7 need, after Cal answers them.
Read the `mockups` and `product-ui` skills first. Review finding 108 moved
this work out of Milestone 2 on 2026-12-02, so that stage 1 does not wait for
these answers.

- [ ] Record Cal's answers to decisions 4, 6, and 7 in this plan, with their
      dates.
- [ ] When the answer to decision 4 needs a screen, such as options C and D,
      draw it.
- [ ] When Cal answers decisions 6 and 7, align the copy of the token
      mockups with the answers. Keep the create token modal open without the
      writer right.
- [ ] Run the mockup check that `docs/mockups/README.md` gives. Smoke-test
      the changed pages.
- [ ] Update the design and the TODOs of this plan for each problem that the
      mockups show.

## Milestone 4.2: Stage 2 docs, open answers, and the shared fixture

Depends on: 4.1

Apply the answers that change the Stage 2 contract, and give both sides the
exchange fixture before Milestones 5 and 6 start. Review finding 202 added
the third and fourth TODOs on 2026-12-02, so that neither milestone builds on
an open answer or edits the fixture generator.

- [ ] When Cal answers decision 4, add its recovery to
      `docs/protocol/cloud/render-cache.md`, and its configuration field to
      `docs/protocol/mokly-configuration.md` when the answer is F.
- [ ] When Cal answers decisions 6 and 7, align the product words of the
      writer right in `docs/protocol/cloud/settings-dialog.md` and
      `docs/protocol/cloud/product-mockups-settings.md` with the answers.
- [ ] When Cal answers finding 102 and option C of finding 104, apply the
      answers to the exchange pages, the Mokly Cloud render cache pages, and
      the exchange fixture. The fixture copy below and Milestones 5 and 6
      wait for these answers (review finding 202, option E).
- [ ] Add `render-cache-exchange-v1.json` to the copy list of
      `xtask/scripts/mokly-fixtures.mjs`, and regenerate the cloud contract
      fixtures with `cargo xtask mokly-fixtures`. Milestones 5 and 6 then
      read one fixture, and neither edits the generator (review findings 55,
      option D, and 202, option D).
- [ ] Run `npm run format:check` and
      `npm test -- tests/markdown_links.test.ts`.

## Milestone 5: Stage 2, the cache exchange in mokly publish

Depends on: 2, 3, 4.2

Add the open cache exchange to `publish`.

- [ ] Before any other TODO of this milestone, record Cal's answers to
      findings 52 and 200 and to option D of finding 101 in this plan.
      Change the tasks of this milestone to match them (review finding 202,
      option E).
- [ ] Add `--cache-endpoint` and `MOKLY_CACHE_ENDPOINT` to `publish`, with
      the URL rules and the token of the upload exchange. Each request names
      the branch and the pull request of the upload envelope.
- [ ] Send the bearer token only to the origin of the cache endpoint. Fetch
      and upload with no credential when the receiver gives a URL on another
      origin.
- [ ] When decision 4 takes option F, read the cache version field and let
      the store key cover it.
- [ ] Put the wire types of the exchange and the entry codec in a Mokly
      crate. Mokly Cloud keeps its own exchange types, as it does for the
      upload exchange, so the exchange pages and the fixture are the only
      shared contract (review finding 202, option D).
- [ ] Look up each side's store keys after its graph preparation, fetch the
      held documents into the local store before its first render, and check
      each fetched entry.
- [ ] Fetch the byte ranges of the lookup answer, with the ranges of one pack
      merged into as few requests as possible, and check each entry of each
      range.
- [ ] Upload the rendered documents that the lookup did not find, or whose
      fetch answered 404, after the Complete answer, within the time limits:
      packs of whole entries up to 16 MiB, the upload request, the pack
      writes, and the commit request with the byte range of each key.
- [ ] Run the cache upload in the completion owner that `build` and
      `publish` share since review finding 118. The upload runs after its
      drain step, which finishes the held writes, and before its release
      step, which ends the hold of the command on its entries. So the upload
      reads entries that the command still holds. Extend the production-code
      test of the owner: the upload starts after the drain, and the release
      waits for the upload.
- [ ] Apply the fault rules and the warnings, and add the `cache.*` spans.
- [ ] Reuse the HTTP adapter, the certificate trust, the retries, and the
      secret redaction of `mokly-publish`.
- [ ] Install the CLI of `.github/actions/publish` at a fixed path under
      `$RUNNER_TEMP`, named by its version. Extend
      `tests/publish_action.test.ts`: two runs of one version use the same CLI
      path. See the test fail with the random directory first.
- [ ] Tests, each seen to fail first, against an in-process receiver double.
      The exchange test fixture starts each run with an empty local store.
      Only a test that checks reuse asks it for a shared store (review
      finding 204, option F).
  - [ ] A second publish of an unchanged catalogue fetches every document,
        renders no view, and uploads the same publication bytes. These
        `--debug-timings` counts show that it renders no view: the
        `cache.fetch` documents, the `render.store` hits, misses, and writes,
        and the `render.fragment` spans. The fetch brings every document that
        the first publish uploaded, the store has hits and no miss or write,
        and no `render.fragment` span runs. The `render.document` spans do
        not count, because they include reads from the store.
  - [ ] A fetched entry with a wrong digest, another version, or another
        store key renders its view and gives one warning.
  - [ ] A failed lookup, a timeout, or a redirect turns the exchange off with
        one warning, and the publication succeeds.
  - [ ] The upload sends only the documents that the lookup did not find,
        and a failed upload leaves the exit status at 0.
  - [ ] The commit names each uploaded key once, with a byte range inside its
        pack, and no pack passes 16 MiB.
  - [ ] A fetched range that holds a damaged entry keeps the other entries
        of the range, and renders only the damaged entry's view.
  - [ ] The token never appears in the output of a cache fault, and never
        reaches a URL on another origin.
  - [ ] A fetch that answers 404 makes each key of its range a miss. Their
        views render with no warning, the exchange stays on for the other
        packs, the other side, and the upload, and the upload sends those
        documents (review finding 104).
  - [ ] `publish` prints its result lines before the cache upload starts.
        When the upload request reaches the receiver double, the output
        already holds the result lines (review finding 153).
- [ ] Run every case of `docs/protocol/fixtures/render-cache-exchange-v1.json`
      through the real CLI client of the exchange, as
      `crates/mokly-publish/tests/fixture_server_tests.rs` runs the upload
      plan fixture. A case with `valid` succeeds, a case with `miss` gives a
      miss, and each other case gives a fault. The run of the fetch case
      checks the fetch result: the status, the `Content-Range`, and the body
      bytes. It checks no entry hit, because fixture packs are opaque. The
      fetch cases also show that the CLI keeps the query of a pack URL
      (review findings 55, option D, and 151).
- [ ] Regenerate the cloud contract fixtures with
      `cargo xtask mokly-fixtures` when the change adds or changes exchange
      fixtures.
- [ ] Update `docs/guides/cli/publish.md`, `docs/guides/ci/publish-from-ci.md`,
      and the READMEs of `mokly-publish`, `mokly-cli`, and `packages/mokly`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 6: Stage 2, the render cache in Mokly Cloud

Depends on: 2, 4.2

Implement the receiver in the API, with its storage, retention, and
authorization. This milestone has no screen work.

- [ ] Before any other TODO of this milestone, record Cal's answer to
      finding 103 in this plan. Change the tasks of this milestone to match
      it (review finding 202, option E).
- [ ] Add the migration of the cache table and of the writer right of
      project tokens, with a `down.sql` that reverses it, and update
      `migration-lock.txt`.
- [ ] Add the store queries: the lookup by keys and read scopes, the writes,
      the used times, the bound eviction, the retention, and the deletion
      with the project and the workspace.
- [ ] Store packs under their own prefix in the publication bucket, through
      the file store binding. Collect them in the daily maintenance command
      after a grace. Under decision 3 B, no Terraform change is needed.
- [ ] Add the lookup, upload request, pack write, pack read with a byte
      range, and commit routes: the operations, the bearer policy, the body
      bounds, the utoipa paths with their reasons, and the generated OpenAPI
      document through `cargo xtask openapi`.
- [ ] Add the writer right and its branch to the token create and list
      routes, with their reasons, and regenerate the app's API types.
- [ ] Authorize a build grant while its attempt runs with a live lease.
      Authorize a project token under decision 1: the CI scopes, and the
      shared CI scope for a writer token that declares its branch. Derive the
      scopes.
- [ ] Give the cache bearer check one owner, next to `check_build` in
      `crates/mkc-publications/src/build_upload.rs`, and call it from every
      cache route in place of the upload authorization, which refuses a
      consumed grant. The unit test of a consumed grant then runs the same
      function as the routes (review finding 105, option D).
- [ ] Sign the read capability of each pack URL in the lookup answer. Extend
      the HMAC capability of `crates/mkc-publications/src/capability.rs`,
      which the catalogue capability uses, with an audience of its own. Bind
      the granted entries as a set over the entries of the pack, such as one
      bit for each entry in offset order, not as a list of byte ranges. The
      pack read checks the signature, the expiry, and the bearer before the
      pack lookup, and a failed check answers 403 `upload-forbidden`. When
      these checks pass, a removed pack answers 404 `not-found` for any
      range, so no range data outlives the pack. A range outside the granted
      entries of a stored pack answers 403 `upload-forbidden` (review
      findings 101 and 201, option A of each).
- [ ] Give the cache capability a stated size bound. `Capabilities::verify`
      in `crates/mkc-publications/src/capability.rs` rejects a value over 256
      characters, and no rule bounds the number of entries in a pack. State
      the largest cache capability and its reason in
      `docs/protocol/cloud/render-cache.md`, and keep the granted set of each
      pack within it. A rule that refuses a pack because of its entry count
      is a new rejection, so ask Cal before you add one. Test the largest
      granted set that the bound allows (review finding 201).
- [ ] Apply decision 4 when its answer needs a route.
- [ ] Update `apps/site/src/content/legal/privacy.md` and
      `docs/protocol/cloud/site-legal.md` with the cache, its retention, the
      days that its storage keeps deleted objects: each pack goes 14 days
      after it was written, a project keeps at most 20 GB, and the bucket
      keeps a deleted pack about 37 more days. Under decision 5 E, the
      provider stays Google Cloud.
- [ ] Update `docs/guides/ci/project-tokens.md` and
      `apps/site/src/content/docs/cloud/settings.md`: the writer right, and
      how to keep a writer token in a secret that only default-branch jobs
      can read. For GitHub, give the deployment branch rule of an
      environment, and say that environments on private repositories need a
      paid GitHub plan. Say to leave the right off when the CI cannot limit a
      secret to one branch.
- [ ] Tests, each seen to fail first:
  - [ ] Unit tests at the store and clock boundaries: the scopes of each
        trigger and token kind, a pull request build that cannot write the
        default scope, a default-branch build that cannot read a pull
        request scope, and a consumed grant that still works while its lease
        lives.
  - [ ] Unit tests of the writer right: a plain token cannot write the
        shared CI scope, also when it declares the default branch. A writer
        token that declares another branch writes only that branch's CI
        scope. A cloud build never reads a CI scope.
  - [ ] Postgres tests: the lookup of read scopes only, the eviction of
        whole packs above the bound, retention, project deletion, and a
        `down.sql` that reverses `up.sql`.
  - [ ] API tests: a lookup, upload request, pack write, commit, and ranged
        read round trip with a build grant. A pack with a wrong size or
        digest, and a commit with a range outside its pack or with ranges
        that overlap, are refused. Also a refused cookie session, the
        response headers, and the body bounds.
  - [ ] An API round trip with a build grant of a pull request build
        completes a publication first. Then it writes and commits cache
        packs with the same grant while the attempt's lease lives, and a
        later build of the same pull request looks the keys up and finds
        them. A published build gets no next attempt, so the later build is
        another build (review finding 105, option A).
  - [ ] API tests of the read capability: a pack read with another bearer, a
        bad signature, or an expired capability is refused with 403, also for
        a missing pack. A read of a stored pack with a range outside the
        lookup answer is refused with 403, and so is a pack read for a scope
        that the caller may not read. A pack read whose signature, expiry,
        and bearer pass answers 404 for a removed pack, also for a range
        outside the lookup answer (review findings 101, 104, and 201).
  - [ ] Run every case of `docs/protocol/fixtures/render-cache-exchange-v1.json`
        through the real receiver routes, as
        `crates/mkc-api/src/_tests_/upload/plan_tests.rs` runs the upload plan
        fixture from the cloud contract fixtures. Seed the receiver with the
        stored packs of the fixture, and remove the pack for the case of a
        removed pack. Compare the exact answers of the routes with the cases
        of Mokly Cloud, which the suite finds by name, and check the other
        write and commit cases only as successes of their step (review
        findings 55, option D, 151, and 203).
  - [ ] Add a recorded-runner mode next to `RunMode::Publish` in
        `crates/mkc-api/tests/github/build_provider.rs`. After
        `build_exchange::publish`, it sends the cache upload request, a pack
        write, and the commit with the same build token, before it returns.
        A test under `crates/mkc-api/tests/github/build_api/` runs two
        requested builds of one branch. The first build's commit answers 200
        after its publication is ready, and the second build's lookup finds
        the keys (review finding 105, option E).
  - [ ] A collector test: deleted packs lose their objects after the grace,
        and publication blobs under `sha256/` stay.
- [ ] Update the READMEs of `mkc-api`, `mkc-store-pg`, and
      `mkc-publications`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 7: Stage 2, the writer right in the token screens

Tags: ui

Depends on: 1, 4.1, 6

Build the token screens of Milestones 1 and 4.1 in the app. Read the
`product-ui` skill and the app README first.

- [ ] Add the writer right and its branch to the create token dialog, as the
      mockup draws it.
- [ ] Show the right and its branch in each token row.
- [ ] App tests of the create dialog and the row, each seen to fail first.
  - [ ] A token that an admin creates without a change to the writer right
        has no right, and the create request sends no branch (review finding
        109, option D).
- [ ] Check both screens in a browser, and save a screenshot under
      `.context/remote-render-cache/`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 8: Stage 2, cloud builds use the cache

Depends on: 5, 6

- [ ] Before any other TODO of this milestone, record Cal's answers to
      finding 200 and to its new problem, the build check that waits for the
      cache upload, in this plan. Change the tasks of this milestone to match
      them (review finding 202, option E).
- [ ] Pass `MOKLY_CACHE_ENDPOINT` to the publish step of each cloud build.
- [ ] A runner test: the publish environment holds the cache endpoint, and
      the checkout and install steps do not.
- [ ] A test drives the real Mokly exchange client against the Mokly Cloud
      receiver routes on a loopback listener: an upload request, the pack
      writes, the commit, a lookup, and a ranged fetch. It checks real pack
      bytes, digests, ranges, and statuses, with no fixture bytes. The cloud
      test may depend on the Mokly client crate, as the
      [repository boundary](../docs/protocol/repository-layout.md#boundary)
      allows (review findings 151 and 203, option G).
- [ ] Smoke test: with `npm run dev:cloud`, publish `examples/basic` twice
      through the workspace CLI with a project token and the cache endpoint.
      Give each publish its own empty cache home (review finding 204, option
      F). The second publish fetches every document and renders no view, by
      its `--debug-timings` counts: the `cache.fetch` documents, the
      `render.store` hits, misses, and writes, and the `render.fragment`
      spans, read as the first exchange test of Milestone 5 reads them. Save
      the record under `.context/remote-render-cache/`.
- [ ] Update the README of `mkc-build-sandbox`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 9: Verification, commit, review, and pull request

Depends on: every other milestone

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the
      plan".
- [ ] Open the pull request. Its description gives the decisions and the
      design calls of this plan with their dates, a permalink to this plan,
      and the follow-up items that the change adds.

## Post-merge follow-up (non-blocking)

- [ ] After a Mokly release that holds both stages and a cloud deploy,
      measure a conductive pull request build: the build interval, the
      fetched documents and bytes, the renders, and the cache bytes of the
      project. Record it in `docs/ops/build-template.md`.
- [ ] Two weeks later, compare the cache bytes of the conductive project with
      the bound of decision 3, and the cache egress with the answer to
      decision 5.
