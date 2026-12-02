# Remote render cache

Status: Active. On branch `calummoore/remote-cache-feature-jkjb`, no pull request yet. The work spans two pull requests, one for each stage. The stage 1 pull request keeps this plan, and the stage 2 pull request deletes it, as the `plans` skill says. Decisions 1 to 4 wait for Cal. No product code changes before Cal approves this plan.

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
and `publish` read and write the render store on disk, so each view renders at
most once per command, and a later command reuses the stored documents. Stage
2 adds an open render cache exchange to `mokly publish`, and Mokly Cloud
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
- A new cloud page, `docs/protocol/cloud/render-cache.md`, the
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
- These choices replace the decision at
  `docs/protocol/mokly-render-store.md:28-30` that keeps `build` and
  `publish` off the store. A render with unsupported inputs, such as the
  clock or environment variables, can then reuse an earlier result in a
  publication. Serve already accepts this.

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
  render again when assembly or the comparison reads them.

## Plan-Wide Assumptions

Every decision shares these assumptions. Each one is a contract in force or a
user decision.

1. Both sides render with the current Mokly version. A stored document counts
   only for an equal store key. Source: `docs/protocol/mokly-comparison.md:152`
   and `docs/protocol/mokly-render-store.md:32-63`.
2. A stored document equals a fresh render for supported inputs, so a cache
   changes time only. Source: `docs/protocol/mokly-render-store.md:221-226`.
3. No cache fault fails a command. Source:
   `docs/protocol/mokly-render-store.md:180-182` and
   `docs/protocol/mokly-terminal-cache.md:55-58`.
4. Mokly never depends on the cloud. A receiver needs only the published
   package and its protocol pages. Source: `docs/protocol/mokly-upload.md:5-6`
   and the repository rules in `AGENTS.md`.
5. `mokly build` is local-only. Source: `docs/protocol/mokly-upload.md:7`.
6. A cloud build runs the repository's own CLI, and the runner imports
   nothing from Mokly. Source:
   `docs/protocol/cloud/cloud-build-runner.md:8-9` and `:132-151`.
7. Pull request builds never write what default-branch builds read. Source:
   the user decision of 2026-12-01.
8. The store adds no document memory outside the render cache bound. Source:
   `docs/protocol/mokly-render-store.md:120-129`.

## Design

### Stage 1: the render store in `build` and `publish`

- My call, 2026-12-01: `build`, `publish`, and Serve share the one render
  kind of the repository's cache. A `build` warms a later Serve, and the
  reverse. A second namespace was not chosen, because the store key already
  separates builds, so it would only lose reuse.
- My call, 2026-12-01: `build` and `publish` read the store after a render
  cache miss, on both sides, as Serve does. So a view that the head capture
  or the base capture drops is read back from the store when the store holds
  it, and it does not render again. This settles
  `plans/follow-ups/head-capture-overflow-renders-twice.md`, whose left-out
  reason the user decision of 2026-12-01 removed. The stage 1 pull request
  deletes that item.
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

### Stage 2: the render cache exchange

- My call, 2026-12-01: only `publish` uses the exchange, and only when
  `--cache-endpoint` or `MOKLY_CACHE_ENDPOINT` names a receiver. The bearer
  token is the token of the upload exchange, with its grammar and redaction.
  A cache URL that the publication receiver advertises was not chosen,
  because the Plan request comes after the build, and receiver paths stay
  opaque to the CLI.
- My call, 2026-12-01: the exchange moves documents in batches. One lookup
  request lists the store keys of a side, and the receiver answers with the
  keys that the caller's read scopes hold. Fetches and uploads carry many
  documents in each request. One request for each document was not chosen,
  because conductive has 6,884 views on each side.
- My call, 2026-12-01: after the graph preparation of a side knows its store
  keys, and before the first render of that side, the CLI fetches the held
  documents into the local store, within its bound. The base side fetches
  only the keys that the head fetch did not bring. Renders then read them as
  local hits, so the graph needs no remote reads. The fetch writes entries to
  disk in batches with a fixed buffer, so it adds no document memory.
- My call, 2026-12-01: after the publication's Complete answer, the CLI
  uploads the documents that this command rendered and that the lookup did
  not find, from the local store. Each request has the 120-second limit of the
  upload exchange, and the whole upload stops after 300 seconds. A cache
  upload never delays or changes the publication result.
- My call, 2026-12-01: the CLI checks the format version, the Mokly version,
  the digest, and the store key of each fetched document before it stores it.
  It trusts the receiver for the content under a key, because a key names the
  inputs, not the output. The scope rules protect that content.
- My call, 2026-12-01: a fault of the exchange turns it off for the rest of
  the command, with one warning line for each fault class. The command then
  renders as it would without the remote cache. A rejected document renders
  locally and adds the entry warning once.
- My call, 2026-12-01: a remote entry holds one document with the lossless
  content of a render store document. Its header names the entry format
  version 1, the Mokly version, the store key, and the SHA-256 of the
  payload. The format inventory lists it.
- My call, 2026-12-01: `--debug-timings` adds `cache.lookup`,
  `cache.fetch`, and `cache.upload` spans with their key, document, and byte
  counts. The command adds no ordinary output line, apart from the warnings.
- My call, 2026-12-02: the public GitHub Action at `.github/actions/publish`
  installs the CLI at a fixed path under `$RUNNER_TEMP`, named by its version,
  instead of a new random directory. The toolchain identity holds the real
  path of the Mokly package, so a random path gives each run its own keys,
  and no run reuses a React document. The protocol requires only runner
  temporary storage (`docs/protocol/mokly-upload.md:212-214`), so the
  requirement stays.

### Stage 2: Mokly Cloud as a receiver

- My call, 2026-12-01: the receiver routes live under
  `/v1/projects/{projectId}/render-cache`. The lookup answer gives the fetch
  and upload URLs, as the Plan answer gives the Blob URLs.
- My call, 2026-12-02: the receiver has no route that lists keys or entries.
  A lookup names its keys, and only someone with the sources and the same
  Mokly build can compute them. So a cache read reveals nothing that the
  sources do not give.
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
- My call, 2026-12-01: entries live in the file store apart from the
  `sha256/` publication blobs, with their own table and their own collector.
  The `blobs` table counts references only through publication files
  (`crates/mkc-db/migrations/202609271200_project_owned_blobs/up.sql:48-80`),
  so a separate store keeps publication blob collection unchanged. Decision 3
  sets whether they get their own bucket. The table records the project, the
  scope, the store key, the size, and the written and used times, for the
  lookups, the bound, and the retention of decision 3. The migration has a
  `down.sql` that reverses it. Project and workspace deletion remove the rows
  at once, and the objects after the collector's grace and the version rules
  of their bucket.
- My call, 2026-12-01: the API serves cache entries only to bearer requests,
  as `application/octet-stream` with `X-Content-Type-Options: nosniff`, and
  never to a cookie session. A cache entry is a compressed record for the
  CLI, not a publication file, so the rule that the app and the API never
  serve publication files (`docs/architecture/cloud.md:101-103`) still holds.
  A cache route on the catalogue server was not chosen, because that server
  serves only ready publications on their own hosts.
- My call, 2026-12-01: the receiver checks only the size and the payload
  digest of an entry. It parses nothing else, so a new Mokly entry format
  needs no cloud change. Entries of an earlier Mokly build never match a new
  key, and they age out. An entry is at most 64 MiB, the cap of the file
  store. Cache requests share the upload memory budget of the API process,
  and the lookup body has its own bound above the 16 KiB JSON limit.
- My call, 2026-12-01: no billing plan limits the cache, because billing
  defines no usage limit, as for builds. No route adds a rate limit for each
  project, as the upload routes have none.
- My call, 2026-12-01: the daily maintenance command of the API collects the
  expired and evicted entries, beside publication retention.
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
    variables or from Git (`docs/protocol/mokly-upload.md:132-139`). The server
    stores them as sent and checks neither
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

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `docs/protocol/mokly-timings.md:222` and
  `crates/mokly-compare/src/render_store.rs:17`.
- **Background:**
  - The render store keeps at most 128 MiB per repository. Eviction removes
    whole entries, least recently used first.
  - The other cache kinds keep 2 GiB for sources, 2 GiB for dependencies,
    and 512 MiB for bundles, per repository. Eviction never removes a leased
    entry (`docs/protocol/mokly-base-cache.md:44`).
  - The 128 MiB bound came from Serve: a cold pass of a 1,508-view catalogue
    stored 1,494 documents in about 21 MiB
    (`docs/protocol/mokly-render-store.md:207-212`).
  - In stage 1 the store keeps the views that the captures drop, and
    assembly reads them back in route order. In stage 2 the CLI fetches
    remote documents into it.
  - The cloud build template sets no disk size
    (`infra/e2b/build/e2b.toml:1-4`).
- **Problem:** A build that writes more than the bound evicts each entry
  before it reads it again, because it reads in route order. So it gets almost
  no reuse, and a fetch above the bound fails in the same way. The head
  capture keeps 986 of 6,884 conductive views in 256 MiB, which puts one
  conductive side near 1.7 GiB. That is an estimate until Milestone 2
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
  in `docs/protocol/mokly-timings.md:220`, and the leases that eviction never
  removes in `docs/protocol/mokly-base-cache.md:44`.
- **Related:** Decision 3 sizes the cloud copy of the same documents. D, E,
  and G let disk use pass 2 GiB during a command, so Milestone 2 records the
  free disk of the cloud sandbox.
- **Recommendation:** E. It meets the stage 1 goal at every catalogue size,
  and the store returns to its bound after each command. The first
  recommendation was B. The options check changed it, because B gives almost
  no reuse to a catalogue above 2 GiB.
- **Action:** ask the user, because E changes the bound rule of the render
  store and a budget in `docs/protocol/mokly-timings.md`, and no recorded
  decision covers that change.

### 3. How long Mokly Cloud keeps cached documents

- **Severity:** Medium. **Effort:** Medium.
- **Source:** Design.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/cloud/retention.md:9-19` and
  `infra/terraform/modules/storage/main.tf:29-44`.
- **Background:**
  - Mokly Cloud keeps every ready publication until its project or workspace
    is deleted.
  - The render cache keeps a second copy of rendered documents, with the
    private render records that a publication does not hold.
  - An entry goes stale when the Mokly build or its sources change. A new
    key then replaces it, and the old entry is never read again.
  - The publication bucket keeps object versions and a 7-day soft delete. It
    deletes an old version 30 days after it stops being current. So a deleted
    object stays stored about 37 more days.
  - The Privacy Policy lists each kind of stored data with its exact
    retention (`apps/site/src/content/legal/privacy.md:26-51` and
    `:155-189`). A retention change must update it in the same change
    (`docs/protocol/cloud/site-legal.md:101-102`).
  - No billing plan limits storage
    (`docs/protocol/cloud/billing-plan-gates.md:31-32`).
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
- **Previous examples:** The decision at
  `docs/protocol/cloud/retention.md:15-19` keeps ready publications without
  expiry. The Privacy Policy states the wait before publication files are
  deleted (`apps/site/src/content/legal/privacy.md:186-189`).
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

## Earlier Work

- PR #639, merged on 2026-12-01, renders the views that assembly needs in
  parallel. It left the disk-backed capture open as
  `plans/follow-ups/head-capture-overflow-renders-twice.md`. Stage 1 settles
  that item with the render store, as the design says.
- `plans/follow-ups/conductive-cloud-build-time-check.md` measures #639 in
  the cloud template. Its run gives the baseline of this change.
- The plan `plans/base-prepare-command.md` on the branch
  `calummoore/mokly-base-prepare-command-7jlm` adds a command that runs
  before each base render. This change keeps the base preparation, so a
  prepared base still runs that command in each pull request build.
- The brainstorm notes of 2026-12-01 are in
  `.context/remote-render-cache/notes.md` of this workspace.

## Milestone 1: Documentation and protocol

Depends on: none

Write the requirements and the decisions of both stages. Each page whose
behaviour a later milestone builds starts with a status line that links that
milestone. The Privacy Policy changes in Milestone 5 instead, because it
describes the live service.

- [ ] Record Cal's answers to decisions 1 to 4 in this plan, with their
      dates. When an answer needs a screen, such as options C and D of
      decision 4 or option E of decision 1, add a mockup milestone before
      this one, as the `plans` skill says.
- [ ] `docs/protocol/mokly-render-store.md`: `build` and `publish` read and
      write the store on both sides. Their writes start at once, and a
      successful command finishes its held writes. Add the bound rule of
      decision 2. Replace the decision at lines 23-30 with the decision of
      2026-12-01. Split the page when it passes 250 lines.
- [ ] `docs/protocol/mokly-comparison-serving.md` and
      `docs/protocol/mokly-export.md`: a view that a capture drops is read
      back from the render store when the store holds it. The serving page
      has 249 lines, so split it first.
- [ ] `docs/protocol/mokly-timings.md`: the store bound of decision 2, the
      `render.store` records of `build` and `publish`, and the `cache.*`
      spans.
- [ ] `docs/protocol/mokly-terminal-cache.md`: the warnings of the cache
      exchange.
- [ ] A new page `docs/protocol/mokly-render-cache-exchange.md`: the
      configuration, the lookup, fetch, and upload requests, the URL and
      credential rules, the bounds and time limits, the entry checks, the
      faults, and the scope rules that a receiver applies.
- [ ] `docs/protocol/mokly-upload.md`: `--cache-endpoint` and
      `MOKLY_CACHE_ENDPOINT` of `publish`.
- [ ] `docs/protocol/mokly-format-versions.md`: the remote render cache
      entry, version 1.
- [ ] When decision 4 takes option F,
      `docs/protocol/mokly-configuration.md`: the cache version field, and
      the store key that covers it.
- [ ] `docs/architecture/rust-core.md`: the store in every command, and the
      remote tier of `publish`.
- [ ] A new page `docs/protocol/cloud/render-cache.md`: the routes, the
      authorization by build grant and project token, the scopes of decision
      1, the storage, bound, and retention of decision 3, the recovery of
      decision 4, and deletion with the project and the workspace.
- [ ] `docs/protocol/cloud/cloud-build-runner.md`: `MOKLY_CACHE_ENDPOINT` in
      the publish environment. Keep the page within 250 lines.
- [ ] `docs/protocol/cloud/rest-api.md` and `rest-api-surface.md`: the new
      routes and their reasons.
- [ ] `docs/protocol/cloud/retention.md`,
      `persistence-boundaries.md`, and
      `persistence-publication-storage.md`: the cache table, its collector,
      its storage prefix, and its deletion.
- [ ] `docs/architecture/cloud.md` and `cloud-data-flows.md`: the cache in
      the publishing flow.
- [ ] Update each follow-up item that cites the decision at
      `docs/protocol/mokly-render-store.md:23-30`.
- [ ] Run `npm run format:check` and
      `npm test -- tests/markdown_links.test.ts`.

## Milestone 2: Stage 1, the render store in build and publish

Depends on: 1

Let `build` and `publish` read and write the render store, so that each view
renders at most once per command while the store has room.

- [ ] Measure conductive at its current `main` with the release CLI on a
      4-vCPU computer: `mokly build --no-changes --debug-timings` and a build
      with Changes. Record the build time, the `output.stage` span, the
      sidecar renders, and the zlib size of one pass of documents. Save the
      record under `.context/remote-render-cache/`. When the answer to
      decision 2 cannot hold one pass, stop and raise a new decision.
- [ ] Record the free disk of a `mokly-build-v10` sandbox, which needs E2B
      access, and check that the store's peak use under decision 2 fits
      beside the checkout, the installs, and the output.
- [ ] Open the render store in `build` and `publish`, and read it after a
      render cache miss on both sides.
- [ ] Give one-shot commands their writer rule: writes start at once, a
      successful command finishes its held writes, and a failed or cancelled
      command drops them.
- [ ] Read a view that the head or base capture dropped back from the store.
- [ ] Apply decision 2: the bound, and when chosen, the hold of a command on
      its own entries until it ends.
- [ ] Write the `render.store` state records in `build` and `publish`.
- [ ] Tests, each seen to fail first:
  - [ ] A build whose head capture keeps one view renders each view once,
        by the sidecar render count, and writes the same output.
  - [ ] A second build of an unchanged catalogue renders no view, and its
        output bytes equal the first build's.
  - [ ] A damaged entry gives the entry warning once, renders its view, and
        leaves the output unchanged.
  - [ ] A cancelled build drops its held writes, and a successful build
        finishes them.
  - [ ] When decision 2 takes option E, a build whose documents pass the
        bound still renders each view once, and the store is back within the
        bound after the build.
- [ ] Update `docs/guides/authoring/screens.md`: a render with unsupported
      inputs keeps its result across builds and publishes too.
- [ ] Update the READMEs of `mokly-compare`, `mokly-graph`, and `mokly-cli`.
- [ ] Measure conductive again as in the first TODO. Save the record.
- [ ] Delete `plans/follow-ups/head-capture-overflow-renders-twice.md`,
      which this milestone fixes, and update each item that links it.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 3: Stage 1 verification and pull request

Depends on: 2

- [ ] Run the targeted tests and the complete gate named in `AGENTS.md`.
- [ ] Commit with Conventional Commits and push the branch.
- [ ] Review the complete local diff against `origin/main` with the
      `implementation-review` skill after the push. Report the findings,
      then apply the fix rule: fix the `fix now` findings, record follow-up
      items under `plans/follow-ups/` for the rest, re-review once, and
      report.
- [ ] Open the stage 1 pull request. It keeps this plan. Its description
      gives the decisions and the design calls of stage 1 with their dates,
      a permalink to this plan, and the follow-up items that it adds.

## Milestone 4: Stage 2, the cache exchange in mokly publish

Depends on: 1, 2

Add the open cache exchange to `publish`.

- [ ] Add `--cache-endpoint` and `MOKLY_CACHE_ENDPOINT` to `publish`, with
      the URL rules and the token of the upload exchange. Each request names
      the branch and the pull request of the upload envelope.
- [ ] When decision 4 takes option F, read the cache version field and let
      the store key cover it.
- [ ] Put the wire types of the exchange and the entry codec in a Mokly
      crate, so that Mokly Cloud uses the same types.
- [ ] Look up each side's store keys after its graph preparation, fetch the
      held documents into the local store before its first render, and check
      each fetched entry.
- [ ] Upload the rendered documents that the lookup did not find, after the
      Complete answer, within the time limits.
- [ ] Apply the fault rules and the warnings, and add the `cache.*` spans.
- [ ] Reuse the HTTP adapter, the certificate trust, the retries, and the
      secret redaction of `mokly-publish`.
- [ ] Install the CLI of `.github/actions/publish` at a fixed path under
      `$RUNNER_TEMP`, named by its version. Extend
      `tests/publish_action.test.ts`: two runs of one version use the same CLI
      path. See the test fail with the random directory first.
- [ ] Tests, each seen to fail first, against an in-process receiver double:
  - [ ] A second publish of an unchanged catalogue fetches every document,
        renders no view, and uploads the same publication bytes.
  - [ ] A fetched entry with a wrong digest, another version, or another
        store key renders its view and gives one warning.
  - [ ] A failed lookup, a timeout, or a redirect turns the exchange off with
        one warning, and the publication succeeds.
  - [ ] The upload sends only the documents that the lookup did not find,
        and a failed upload leaves the exit status at 0.
  - [ ] The token never appears in the output of a cache fault.
- [ ] Regenerate the cloud contract fixtures with
      `cargo xtask mokly-fixtures` when the change adds exchange fixtures.
- [ ] Update `docs/guides/cli/publish.md`, `docs/guides/ci/publish-from-ci.md`,
      and the READMEs of `mokly-publish`, `mokly-cli`, and `packages/mokly`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 5: Stage 2, the render cache in Mokly Cloud

Depends on: 1

Implement the receiver in the API, with its storage, retention, and
authorization.

- [ ] Add the migration of the cache table, with a `down.sql` that reverses
      it, and update `migration-lock.txt`.
- [ ] Add the store queries: the lookup by keys and read scopes, the writes,
      the used times, the bound eviction, the retention, and the deletion
      with the project and the workspace.
- [ ] Store entries apart from the publication blobs, under decision 3: a
      bucket of their own or a rule for their prefix, in Terraform and in the
      file store binding. Collect them in the daily maintenance command after
      a grace.
- [ ] Add the lookup, fetch, and upload routes: the operations, the bearer
      policy, the body bounds, the utoipa paths with their reasons, and the
      generated OpenAPI document through `cargo xtask openapi`.
- [ ] Authorize a build grant while its attempt runs with a live lease, and
      a project token under decision 1. Derive the scopes.
- [ ] Apply decision 4 when its answer needs a route or a screen.
- [ ] Update `apps/site/src/content/legal/privacy.md` and
      `docs/protocol/cloud/site-legal.md` with the cache, its retention, and
      the days that its bucket keeps deleted objects.
- [ ] Tests, each seen to fail first:
  - [ ] Unit tests at the store and clock boundaries: the scopes of each
        trigger and token kind, a pull request build that cannot write the
        default scope, a default-branch build that cannot read a pull
        request scope, and a consumed grant that still works while its lease
        lives.
  - [ ] Postgres tests: the lookup of read scopes only, eviction above the
        bound, retention, project deletion, and a `down.sql` that reverses
        `up.sql`.
  - [ ] API tests: a lookup, fetch, and upload round trip with a build
        grant, a refused cookie session, the response headers, and the body
        bounds.
  - [ ] A collector test: deleted entries lose their objects after the
        grace, and publication blobs under `sha256/` stay.
- [ ] Update the READMEs of `mkc-api`, `mkc-store-pg`, and
      `mkc-publications`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 6: Stage 2, cloud builds use the cache

Depends on: 4, 5

- [ ] Pass `MOKLY_CACHE_ENDPOINT` to the publish step of each cloud build.
- [ ] A runner test: the publish environment holds the cache endpoint, and
      the checkout and install steps do not.
- [ ] Smoke test: with `npm run dev:cloud`, publish `examples/basic` twice
      through the workspace CLI with a project token and the cache endpoint.
      The second publish fetches every document and renders no view, by its
      `--debug-timings` counts. Save the record under
      `.context/remote-render-cache/`.
- [ ] Update the README of `mkc-build-sandbox`.
- [ ] Remove or narrow each status line that links this milestone.

## Milestone 7: Verification, commit, review, and pull request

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
      fetched documents, the renders, and the cache bytes of the project.
      Record it in `docs/ops/build-template.md`.
- [ ] Two weeks later, compare the cache bytes of the conductive project with
      the bound of decision 3.
