# Ordinary tokens can write default-branch CI documents

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from round 1 of the review of the branch
  `calummoore/remote-cache-feature-jkjb`, stage 2 of the remote render cache,
  finding 102.
- **Location:**
  - `docs/protocol/cloud/render-cache.md`, sections "Scopes" and "Writer
    Right".
  - `docs/protocol/mokly-render-cache-exchange-messages.md`, sections
    "Lookup" and "Statuses", and `docs/protocol/mokly-render-cache-exchange.md`,
    section "Faults And Output".
  - `plans/remote-render-cache.md`: user decision 1 E of 2026-12-02, the
    design calls on project-token scopes in "Stage 2: Mokly Cloud as a
    receiver", and the planned unit tests of the writer right in Milestone 6.
  - `crates/mokly-publish/src/identity.rs:39`, `pull_request`, which finds a
    pull request only in GitHub Actions.
  - `docs/guides/ci/github-action.md`, the recommended workflow.
- **Reason:** Every option changes the scope rules of user decision 1 E of
  2026-12-02, and the open exchange first needs an answer that gives no write.

- **Source:** Review.
- **Category:** Security.
- **Terms:**
  - **Project token:** a token that a project admin creates. CI passes it to
    `mokly publish`. It names one project and no branch.
  - **Writer token:** a project token with the writer right, which names one
    branch. Only a writer token writes the shared CI scope.
  - **CI scope:** a part of the cache of a project that project-token
    requests write. Each branch or pull request has one. Cloud builds never
    read a CI scope. The shared CI scope is one more CI scope of each project.
  - **Default scope:** the scope of the cloud builds of the default branch.
  - **Planted document:** a cached document whose content differs from an
    honest render of its store key.
- **Background:**
  - Stage 2 adds the render cache exchange to `mokly publish`. It is an open
    HTTP protocol between the CLI and a cache server, the receiver. Mokly
    Cloud is one receiver. Before a side renders, the CLI sends a lookup with
    the store keys of that side. The lookup answer gives the documents that
    the receiver holds, and the URL of the later upload.
  - User decision 1 E of 2026-12-02: project-token uploads get CI scopes of
    their own, which cloud builds never read. Only a project token with a new
    writer right writes the CI scope of the default branch. An admin gives
    that token only to default-branch jobs. The other options were:
    - A, trust the declared branch.
    - B, CI scopes that any token writes.
    - C, CI reads only.
    - D, a GitHub Actions OIDC proof.
    - F, pull requests only, which was recommended.
  - The server cannot check the branch that a project token declares.
  - The scope table of the cloud page has two rows for project tokens:
    - A writer token whose reference is the branch of its right reads the
      shared CI scope, then the default scope. It writes the shared CI scope.
    - Every other project-token request reads its own CI scope, then the
      shared CI scope, then the default scope. It writes its own CI scope.
  - The reference of a request is its pull request when it names one,
    otherwise its branch. So an ordinary token that declares the default
    branch writes the CI scope of the default branch. A default-branch job
    with an ordinary token reads that scope first.
  - The recommended GitHub workflow in `docs/guides/ci/github-action.md` gives
    one `MOKLY_TOKEN` to default-branch pushes and to pull requests of the
    same repository. Anyone who can push a branch can run a workflow that
    reads a repository secret.
  - A planted document lasts until an input of its view changes, its pack
    expires after 14 days, or a Mokly release changes every key. Each later
    upload that reads its scope publishes it again.
  - The open exchange has no answer that gives read access without write
    access. A lookup answer must give an `uploadUrl`. A 401 or 403 answer to
    the upload request is an upload fault, after which the CLI prints "The
    remote render cache did not take the new documents. The publication is
    unchanged."
  - The CLI finds a pull request only in GitHub Actions (`pull_request` in
    `crates/mokly-publish/src/identity.rs`).
  - A project without a repository link has no cloud builds, and the server
    does not know its default branch.
  - Milestone 6 of `plans/remote-render-cache.md` builds the Mokly Cloud
    receiver, and its tasks are open. It plans unit tests of the writer
    right, which pass under the current table:
    - A plain token cannot write the shared CI scope, also when it declares
      the default branch. Under the current table, such a token writes the
      CI scope of the default branch, not the shared CI scope.
    - A writer token that declares another branch writes only the CI scope of
      that branch.
    - A cloud build never reads a CI scope.
- **Problem:** An ordinary project token that declares the default branch
  writes a CI scope that later default-branch jobs with ordinary tokens read
  first. A token holder can then plant documents that later default-branch
  publications reuse.
- **Impact if no action:** Wrong screens or wrong Changes can stay in the
  publications of the default branch for up to 14 days, and they go around the
  review of the default branch. The fix also gets harder after the first CLI
  release of the exchange. That release needs an `uploadUrl` in each lookup
  answer, and an invalid lookup answer is a fetch fault. So a later answer
  with no `uploadUrl` turns off the whole cache of that release, reads
  included.
- **Root question:** Which credentials may write documents that default-branch
  CI jobs reuse?
- **Options:**
  - **A.** Reserve the known default branch of a linked repository for
    writer-token writes. Ordinary default-branch requests read the shared CI
    scope and the default scope, and write nothing. Projects without a
    repository link stay open. Effort: Medium.
  - **B.** Store a protected branch for each project, also for projects
    without a repository link, and apply the same write rule to that branch
    on every CI provider. It adds project configuration. Effort: Large.
  - **C.** Require a proof that the CI provider signs before a write to any
    scope that default-branch CI reads. It adds provider integration and
    limits which CI systems can write. Effort: Large.
  - **D.** Ordinary tokens write only the CI scope of a pull request. A request
    that names no pull request reads its scopes and writes nothing. The
    exception is a writer token on the branch of its right. Details:
    - No default-branch run then reads a scope that an ordinary token writes,
      in linked and unlinked projects alike.
    - It is close to option F of decision 1, with the writer right of E.
    - Cost: branch runs without a pull request lose the reuse of their own
      earlier runs. Feature branches on other CI providers reuse only
      default-branch documents, because the CLI finds a pull request only in
      GitHub Actions. It narrows the CI scopes of each branch of decision 1 E.
    - Effort: Medium.
  - **E.** Reserve the default branch of the linked repository and each branch
    that a writer token of the project names, revoked tokens included. An
    ordinary-token request on a reserved branch reads the shared CI scope and
    the default scope, and writes nothing. A project with no link and no
    writer token gets the rule of D. Other branches keep their own CI scopes
    on every CI provider. Cost: the reserved branches come from three sources.
    In a project without a link, a writer token of another branch leaves the
    default branch open, which decision 1 E accepts as a wrong setup. Effort:
    Medium.
  - Each option needs an answer of the open exchange that gives no write. An
    example is a null `uploadUrl` in the lookup answer, after which the CLI
    skips the upload with no warning. Without it, a receiver can refuse a
    write only with the upload warning in each command, or with a silent
    discard that wastes the upload. Each option also adds a case to the
    planned unit tests of the writer right: a plain token that declares the
    default branch writes no scope that default-branch jobs read.
- **Left out:**
  - Only a rule in the CI guide, because it cannot stop existing ordinary
    tokens from writing.
  - No writes by ordinary tokens, also for pull requests, because it breaks
    the recorded choice that project-token uploads get CI scopes of their own.
    D protects the default branch as well and keeps that choice for pull
    requests.
  - A new render of a sample of fetched documents, because it finds a planted
    document only by chance, and renders with unsupported inputs give false
    alarms.
  - A shorter expiry for default-branch entries, because a token holder can
    write the plant again.
  - A scope for each token, because the recommended workflow uses one token
    for both kinds of job.
- **Wider fix:** D. It removes the case itself, so the class stays closed when
  the default branch is renamed, unlinked, or unknown. A, B, and E must know
  the branch name, and C must prove it.
- **Previous examples:**
  - Project-token publications are an earlier case of this class. `metadata`
    in `crates/mkc-publications/src/envelope.rs:29` keeps the declared branch
    as sent, and the ready transaction points the alias of that branch at the
    publication (`docs/protocol/cloud/publication-ingest.md:132`). So a token
    holder can publish a false catalogue for the default branch. It lasts
    until the next real publication of that branch.
  - Cloud build uploads prevent the class. They take their trusted branch
    and pull request from the build record, and the server refuses an upload
    whose envelope differs from that record
    (`crates/mkc-publications/src/envelope.rs:45`, `AuthorizedUpload::metadata`).
- **Related:**
  - `plans/follow-ups/render-cache-ended-reference-scopes.md`: the same scope
    rules. Under D, pull request scopes are the only scopes that ordinary
    tokens write, so the answer to that item sets their whole life. It must
    also name the CI scopes of pull requests.
  - `plans/follow-ups/render-cache-entry-encryption.md`: the same page.
    The read capability of each pack URL binds the scope that the lookup resolved,
    so it follows the scope rule that this item picks.
  - `plans/follow-ups/publish-lacks-pull-request-option.md`: a fix of the cost
    of D. That item owns the cause that the cost of D names: the CLI reads a
    pull request number only in GitHub Actions. Its option B,
    `mokly publish --pull-request {number}`, would give the pull request
    scopes of D to the other CI providers.
  - `plans/follow-ups/render-cache-answered-pack-window.md`: the same page.
    Each option here needs a lookup answer that gives no write, and that item
    changes the fetch rows of the "Statuses" section of
    `docs/protocol/mokly-render-cache-exchange-messages.md`. Both change the
    wire form before the first release of the exchange.
- **Recommendation:** D. One rule closes the gap in every project and on every
  CI provider, and the receiver needs no branch name. E keeps the reuse of
  repeat runs of feature branches on other CI providers.
- **Action:** ask the user, because every option changes the scope rules of
  user decision 1 E of 2026-12-02.
