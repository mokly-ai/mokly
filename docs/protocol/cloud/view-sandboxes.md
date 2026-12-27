# View Sandboxes

A view sandbox shows the live screens of a branch or a pull request that has
no ready publication, or of one commit of it that has none, so that a project
reader sees its screens without a publish first. It also shows the stored
commit of a [prop edit](./viewer-chrome-live-stage.md#live-screens-over-stored-screens)
live, and gets [the newest commit](./viewer-chrome-live-stage.md#the-newest-commit)
of a reference ready. It is a branch sandbox that runs `mokly connect` with
Serve, but it runs no agent session and makes no branch.
[Agent sessions: branch sandboxes](./agent-sessions-sandbox.md) owns the
sandbox of an agent branch. [Viewer builds](./viewer-builds.md#references-without-a-ready-publication)
owns the order in which the stage chooses a view sandbox, and
[Viewer chrome: live stage](./viewer-chrome-live-stage.md#view-sandboxes)
owns what the stage shows of it.

## The View Sandbox

- A view sandbox belongs to one project and one reference: a branch of the
  project, or an open pull request from the project's repository. A pull
  request from a fork, and a closed or merged pull request, get none.
- The viewer starts a view sandbox with a **pinned commit**: the commit in
  the address, the commit of a prop edit, or the observed head of the
  reference that the address resolves to. Background preparation also pins
  the observed head. The pin does not change the viewer address.
- In the rare case that the viewer has no observed head and no commit to
  pin, it starts with null. Once the sandbox reports its first checkout,
  the visit uses that reported commit for its screens. Only a sandbox
  started with null follows the reference, including later checkouts.
- A project has at most one view sandbox that has not ended for each
  reference and pinned commit, and one for each reference with a null pin.
  Readers who start with the same reference and pin share it. Its ID stays
  the same while its sandbox pauses and resumes. A view sandbox that ended gets a new
  ID at its next start. Decision: the ID of the record, as the server keeps
  one record for each sandbox that has not ended.
- The sandbox clones the project's repository and checks out the newest head
  of the reference, the branch or the head of the pull request, or the pinned
  commit, detached. It makes no branch and pushes nothing.
- Each start and each resume of a view sandbox that follows the head checks
  out the newest head again. While it runs, a push to the reference makes the
  sandbox fetch and check out the new head, and serve rebuilds from the
  files. A view sandbox with a pinned commit resumes that commit and follows
  no push. The viewer can prepare and offer a new head without changing the
  live screens in view.
- The server does not check that a pinned commit belongs to the reference.
  The address names both, and the sandbox shows the commit. A commit that
  GitHub does not give ends the start with `clone-failed`.
- A start for a commit with no ready publication also schedules one cloud
  build of that commit, under the `open` trigger of
  [Cloud builds](./cloud-builds.md#triggers), so that its next open needs no
  sandbox.
- The sandbox has the states and the setup steps of an agent sandbox, as
  [States](./agent-sessions-sandbox.md#states) defines them: `starting`,
  `running`, `paused` or `lost`, the step `cloning`, `installing` or
  `starting-screens`, and the link with its serve state. A reference whose
  view sandbox has no sandbox that has not ended counts as `lost`.
- A start fails as the start of an agent sandbox fails, with the
  [repository access](./github-app.md#repository-access) causes,
  `clone-failed`, `start-failed`, or `start-branch-missing` when the
  reference's branch is no longer on GitHub. A failed start ends the sandbox,
  so the view sandbox reads `lost`.

## Pause And Minutes

- A running view sandbox pauses 10 minutes after the latest of its start or
  resume and the newest report of a reader that shows it. It pauses within a
  minute of that time. It has no busy state.
- The app reports a reader to the [reader route](#routes) as it reports a
  reader of an agent branch: when it shows the live screens, once a minute
  while it shows them, and only from a visible tab, as
  [Pause And Resume](./agent-sessions-sandbox.md#pause-and-resume) says.
- The app starts or resumes the view sandbox when a project reader opens the
  reference, or the reference at its pinned commit, with no ready
  publication, and at the first prop edit on stored screens. Preparing the
  newest commit in the background does not resume a sandbox. Decision: opening the
  address resumes a view sandbox, unlike an agent sandbox, which only a
  message resumes. That rule kept a reader from pausing another member's
  sandbox at the limit of two, which view sandboxes do not use.
- View sandboxes do not count toward the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) and have no
  limit of their own. Their running time uses the workspace's session
  minutes, and paused time uses none, as for an agent sandbox.
- When the workspace gets no new sandbox time, each of its view sandboxes
  that starts or runs pauses at once, and a start gets the
  [minutes refusal](./agent-usage.md#the-minutes-refusal).
- A paused view sandbox ends 14 days after its pause when no reader opened
  its address in that time, as a paused agent sandbox ends with `idle` in
  [A Removed Sandbox](./agent-sessions-sandbox-ends.md#a-removed-sandbox).
  It then reads `lost`, and the next opening of its address starts a new
  sandbox. Reason: a view sandbox holds no edits.

## Routes

Every route of this section follows [REST transport](./rest-transport.md) for
bodies, cursors, CSRF, cache headers and error envelopes. Except for background
preparation, each route needs the branch sandbox settings and without them answers
`operation-unavailable` before the other checks, as the agent starts do in
[Agent sessions: routes](./agent-sessions-routes.md). The API checks the
credential and its [scope](./scope-routes.md#agents). For a private
project, a request with no credential gets `not-found`. Every route needs project read access: a member, a reader
with a grant of the project, or any reader of a public project. Without it,
the route answers `not-found`. A reader with no credential may call every
route for a public project. Such a request sends `Origin` and no CSRF token,
because CSRF binds a browser session. Decision: project read access, not
member access, so that every reader of the project sees the live screens
(Cal, 2026-12-21). The workspace pays the session minutes of every reader's
visit.

- Without a mode, `POST /v1/projects/{projectId}/view-sandboxes` starts the view sandbox of
  a reference, resumes it while it is paused, starts a new sandbox for it
  while it is lost, or returns it while it starts or runs. Its body is
  `{"reference": {"kind": "branch", "name": "..."}, "commit": null}` or
  `{"reference": {"kind": "pull-request", "number": 12}, "commit": "{SHA}"}`.
  A null `commit` names the head, and a full lowercase SHA of 40 or 64
  hexadecimal characters names the pinned commit, also one with a ready
  publication. Any other `commit` gets `validation-failed`. It answers 200 with the [view sandbox read](#the-read).
- The foreground start checks, in this order: the credential, any required CSRF and
  scope, the body, project read access, the reference, its eligibility, the Free
  rule, the project's repository and the
  [pool](./agent-usage.md#the-minutes-refusal). A branch name follows the
  branch name rule of the agent start.
- A branch that the API never observed, and a pull request number that it
  never observed, get `not-found`. A closed or merged pull request gets
  `view-sandbox-ineligible` with the cause `closed-pull-request`, and a pull
  request from a fork gets it with the cause `fork-pull-request`, as the
  [read-model fork rule](./viewer-read-model.md#pull-requests--listpullrequests)
  decides.
- A private project on Free gets `plan-required`, as builds and agent starts
  do. A project that fails the
  [repository access rule](./github-app.md#repository-access) gets
  `permission-denied`. A workspace that gets no new sandbox time gets
  `agent-minutes-spent`.
- The start needs no connected GitHub account of the reader and no Claude
  login, because the sandbox pushes nothing and runs no turn.
- `POST /v1/projects/{projectId}/view-sandboxes?mode=background` prepares an
  observed head. It takes the same body with the full `commit` SHA, and the
  same project read access. It answers 200 with one `outcome`:
  - `stale`: the reference no longer has that head.
  - `sandbox`: `sandbox` is the [view sandbox read](#the-read) for this
    reference and commit. It returns an existing record even if it is paused
    or lost. It never resumes or replaces that record.
  - `ready`: a ready publication already shows the commit.
  - `waiting`: a queued or running build of this project and commit gets it
    ready. The route starts no sandbox.
  - `failed`: a retained build of this project and commit failed or timed out,
    or no sandbox can start. The route starts no sandbox.
    The route can give these outcomes even when the deployment cannot start
    sandboxes. It gives no build ID, trigger, exact state or log. Only a new
    sandbox needs the start checks for the reference, plan, repository and pool.
- `GET /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}` reads a view
  sandbox. An unknown ID gets `not-found`.
- `POST /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/reader`
  reports that a reader shows the view sandbox, and it answers 204. It takes
  no body. It checks the credential, any required CSRF and scope, project
  read access and the view sandbox, as the agent reader route does.
- `POST /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/screen-grants`
  gives a grant for the live screens of the view sandbox. It takes no body,
  and it answers 201 with `grant`, `exchangeUrl` and `screensUrl`, as the
  [screen grant route](./catalogue-session-host.md#screen-grants) of an agent
  branch does, for the [session host](#session-host) of the view sandbox.
- Every route takes `publications:read` from a credential that names scopes,
  as the catalogue grant does.

## The Read

The view sandbox read, `ViewSandbox`, gives:

- `id`, the view sandbox ID, and `projectId`.
- `reference`, as the start takes it: `{"kind": "branch", "name": "..."}` or
  `{"kind": "pull-request", "number": 12}`.
- `commit`, the pinned commit, or null for a view sandbox that follows the
  head.
- `headSha`, the 40-character head that the sandbox checked out, or null
  before its first checkout.
- `sandbox`, with `state`, `step` and `link`, in the shape of the branch
  read's `sandbox` of [Agent sessions: routes](./agent-sessions-routes.md).

## Live Notices

A view sandbox sends the notice kind `view-sandbox` to its project's sockets
with publication read access, with the view sandbox ID as `id` and 0 as `sequence`.
It sends one on a new view sandbox, a new sandbox of it, a change of the
sandbox's state, setup step or link, and a change of `headSha`. The
[live channel](./live-channel.md#notices) gives the scope of the kind. While
the app has no open socket, as for a reader with no credential, it reads the
view sandbox every 3 seconds while the sandbox starts, and every 60 seconds
otherwise, from a visible tab. With an open socket, these reads go on until
the viewer has installed the live screens, also during an access check and
behind its failed card. Reason: when the link comes back before the refusal
arrives, no notice follows. A background start installs no live screens, so
with an open socket its reads end once serve is ready.

## Session Host

- The catalogue server serves the live screens of a view sandbox on the host
  `v-{view sandbox ID}.{catalogue domain}`, with the access, the answers and
  the requests of the [session host](./catalogue-session-host.md) of an agent
  branch.
- Every project reader gets the live screens. The screen grant and the screen
  cookie of a reader with no credential name no user, and the host serves
  them while the project is public. A request gets 503
  `unavailable` unless the view sandbox's sandbox is unpaused and its link is
  online.
- Decision: a host prefix of its own, rather than the agent branch's `s-`,
  so that an ID names one kind of record on the catalogue domain.

## Decisions

- Every project reader sees the live screens of a view sandbox, rather than
  "Nothing to show yet" for a reader without member access (Cal, 2026-12-21,
  decision 4.1). The live screens of an agent branch and the builds stay
  with members.
- An address of a reference at one commit with no ready publication gets a
  view sandbox of that commit, rather than the reference's current stage with
  a note (Cal, 2026-12-21, decision 4.2).
- A project reader sees an unpublished commit through a live view sandbox at
  its first open, with a cloud build of it behind the sandbox, rather than a
  view sandbox at each open, or automatic builds on by default (Cal,
  2026-12-23).
- View sandboxes have no limit and use the session minutes (Cal,
  2026-12-21).
- Branches and open pull requests from the project's repository get a view
  sandbox (Cal, 2026-12-21).
- One refusal reason with a cause for a closed and a fork pull request,
  `view-sandbox-ineligible`, rather than a reason for each, as
  `build-ineligible` has one with the same causes.
