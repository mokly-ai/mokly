# View Sandboxes

Status: No server serves these routes yet, and the app does not start a view sandbox yet. Live view sandboxes, Milestone 4: Server (`plans/live-view-sandboxes.md#milestone-4-server`) in `mokly-ai/mokly-cloud` builds the routes, the sandbox and the session host, and Live view sandboxes, Milestone 5: App (`plans/live-view-sandboxes.md#milestone-5-app`) builds the stage.

A view sandbox shows the live screens of a branch or a pull request that has
no ready publication, so that a member sees its screens without a publish
first. It is a branch sandbox that runs `mokly connect` with serve on the head
of the reference, as the sandbox of an agent branch does, but it runs no agent
session and makes no branch.
[Agent sessions: branch sandboxes](./agent-sessions-sandbox.md) owns the
sandbox of an agent branch. [Viewer builds](./viewer-builds.md#references-without-a-ready-publication)
owns the order in which the stage chooses a view sandbox, and
[Viewer chrome: live stage](./viewer-chrome-live-stage.md#view-sandboxes)
owns what the stage shows of it.

## The View Sandbox

- A view sandbox belongs to one project and one reference: a branch of the
  project, or an open pull request from the project's repository. A pull
  request from a fork, and a closed or merged pull request, get none.
- A project and a reference have one view sandbox, which every member who
  opens the reference shares. Its ID stays the same while its sandbox pauses,
  resumes or starts again after a loss. Decision: one stable ID, as an agent
  branch has, so the app keeps one session host while the sandbox pauses.
- The sandbox clones the project's repository and checks out the newest head
  of the reference: the branch, or the head of the pull request. It makes no
  branch and pushes nothing.
- Each start and each resume checks out the newest head again. While the
  sandbox runs, a push to the reference makes the sandbox fetch and check out
  the new head, and serve rebuilds from the files.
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
- The app starts or resumes the view sandbox when a member opens the
  reference. Decision: opening the reference resumes a view sandbox, unlike
  an agent sandbox, which only a message resumes. That rule kept a reader
  from pausing another member's sandbox at the limit of two, which view
  sandboxes do not use.
- View sandboxes do not count toward the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) and have no
  limit of their own. Their running time uses the workspace's session
  minutes, and paused time uses none, as for an agent sandbox.
- When the workspace gets no new sandbox time, each of its view sandboxes
  that starts or runs pauses at once, and a start gets the
  [minutes refusal](./agent-usage.md#the-minutes-refusal).

## Routes

Every route of this section follows [REST transport](./rest-transport.md) for
bodies, cursors, CSRF, cache headers and error envelopes. Each route needs
the branch sandbox settings, and without them answers
`operation-unavailable` before the other checks, as the agent starts do in
[Agent sessions: routes](./agent-sessions-routes.md). The API checks the
credential and its [scope](./scope-routes.md#agents). A read with no
credential gets `not-found`, and a write with no credential gets
`unauthenticated`. Every route needs
[member access](./agent-sessions.md#roles), of any role. Without it, the
route answers `not-found`.

- `POST /v1/projects/{projectId}/view-sandboxes` starts the view sandbox of
  a reference, resumes it while it is paused, starts a new sandbox for it
  while it is lost, or returns it while it starts or runs. Its body is
  `{"reference": {"kind": "branch", "name": "..."}}` or
  `{"reference": {"kind": "pull-request", "number": 12}}`. It answers 200
  with the [view sandbox read](#the-read).
- The start checks, in this order: the credential, any required CSRF and
  scope, the body, member access, the reference, its eligibility, the Free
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
- `GET /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}` reads a view
  sandbox. An unknown ID gets `not-found`.
- `POST /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/reader`
  reports that a reader shows the view sandbox, and it answers 204. It takes
  no body. It checks the credential, any required CSRF and scope, member
  access and the view sandbox, as the agent reader route does.
- `POST /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/screen-grants`
  gives a grant for the live screens of the view sandbox. It takes no body,
  and it answers 201 with `grant`, `exchangeUrl` and `screensUrl`, as the
  [screen grant route](./catalogue-session-host.md#screen-grants) of an agent
  branch does, for the [session host](#session-host) of the view sandbox.
- The read takes `agents:read`. The start, the reader route and the screen
  grant route take `agents:write`.

## The Read

The view sandbox read, `ViewSandbox`, gives:

- `id`, the view sandbox ID, and `projectId`.
- `reference`, as the start takes it: `{"kind": "branch", "name": "..."}` or
  `{"kind": "pull-request", "number": 12}`.
- `headSha`, the 40-character head that the sandbox checked out, or null
  before its first checkout.
- `sandbox`, with `state`, `step` and `link`, in the shape of the branch
  read's `sandbox` of [Agent sessions: routes](./agent-sessions-routes.md).

## Live Notices

A view sandbox sends the notice kind `view-sandbox` to its project's sockets
with agent read access, with the view sandbox ID as `id` and 0 as `sequence`.
It sends one on a new view sandbox, a new sandbox of it, a change of the
sandbox's state, setup step or link, and a change of `headSha`. The
[live channel](./live-channel.md#notices) gives the scope of the kind. While
the app has no open socket, it reads the view sandbox every 3 seconds while
the sandbox starts, and every 60 seconds otherwise, from a visible tab.

## Session Host

- The catalogue server serves the live screens of a view sandbox on the host
  `v-{view sandbox ID}.{catalogue domain}`, with the access, the answers and
  the requests of the [session host](./catalogue-session-host.md) of an agent
  branch.
- Only a reader with member access gets the live screens. A request gets 503
  `unavailable` unless the view sandbox's sandbox is unpaused and its link is
  online.
- Decision: a host prefix of its own, rather than the agent branch's `s-`,
  so that an ID names one kind of record on the catalogue domain.

## Decisions

- A member sees an unpublished reference through a live view sandbox, rather
  than an automatic cloud build when a builder opens it, or automatic builds
  on by default (Cal, 2026-12-21).
- View sandboxes have no limit and use the session minutes (Cal,
  2026-12-21).
- Branches and open pull requests from the project's repository get a view
  sandbox (Cal, 2026-12-21).
- One refusal reason with a cause for a closed and a fork pull request,
  `view-sandbox-ineligible`, rather than a reason for each, as
  `build-ineligible` has one with the same causes.
