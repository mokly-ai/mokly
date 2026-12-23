# Agent Sessions: Routes

Status: The follow-up item A partial changes report sets the commit count (`plans/follow-ups/partial-changes-report-sets-commit-count.md`) takes `commits` only from a complete changes report. The hosted server does not take the `attachments` of the starts and of the message route yet. The private plan Message attachments (`plans/message-attachments.md` of `mokly-ai/mokly-cloud`) builds that server work in Milestone 10 (`plans/message-attachments.md#milestone-10-attachments-on-messages`). The hosted server does not take the `context` of the starts and of the message route yet. The private plan Agent selection context (`plans/agent-selection-context.md` of `mokly-ai/mokly-cloud`) adds it to the server in Milestone 8 (`plans/agent-selection-context.md#milestone-8-context-storage-and-app-notes`).

This is the routes sub-contract of [Agent sessions](./agent-sessions.md),
which owns the agent branches, the sessions and the roles, and of
[Agent sessions: turns](./agent-sessions-turns.md), which owns the turns. This
page owns the REST routes of agent branches, their sessions and their start
branches.
[Agent sessions: the pull request route](./agent-sessions-pull-request-route.md)
owns the route of Open pull request.

Every route of this page follows [REST transport](./rest-transport.md) for
bodies, cursors, CSRF, cache headers and error envelopes. A route that needs
an optional configuration answers `operation-unavailable` without it, before
these checks, as [REST API surface](./rest-api-surface.md#implemented-surface)
says. The API checks the credential and its required
[scope](./scope-routes.md#agents). A read with no credential gets
`not-found`, and a write with no credential gets `unauthenticated`.
A supplied invalid or expired credential gets the refusal that
[Scopes](./scopes.md#the-check-point) defines. Every route needs
[member access](./agent-sessions.md#roles). Without it, the route answers
`not-found`.

- `POST /v1/projects/{projectId}/agent-branches` starts an agent branch. It
  takes the first message as `message`, and exactly one of `startBranch` and
  `branch`. With `startBranch`, it makes a new agent branch from that branch.
  With `branch`, it adopts that existing branch, as
  [Agent Branches](./agent-sessions.md#agent-branches) says: the agent branch
  takes the name `branch`, and the default branch of the project's linked
  repository is its start branch. It makes the agent branch, its
  first session with the agent `claude`, and the message together, or none of
  them, and it starts the branch's [sandbox](./agent-sessions-sandbox.md#start).
  It answers 201 with the branch and the session, as `branch` and `session`.
- `POST /v1/projects/{projectId}/agent-branches/{branchId}/sessions` adds a
  session to an agent branch. It takes the first message, as `message`, and
  it answers 201 with the session.
- Both starts also take an optional `model` and an optional `effort` for the
  first message, as
  [Model And Effort](./agent-sessions-turns.md#model-and-effort) defines them.
- Both starts and the message route also take an optional `attachments`, the
  IDs of the attachments of the message, as
  [Attachments Of A Message](./agent-sessions-attachments.md#attachments-of-a-message)
  says. That page also owns the upload route and the read route of
  attachments.
- Both starts and the message route also take an optional `context`, what
  the starter looked at, as
  [Context Of A Message](./agent-sessions-context.md#context-of-a-message)
  says.
- The first message of a new session, and each later message, resumes the
  branch's paused sandbox. For a branch with no sandbox, such as after a
  loss, it starts a new one. A sandbox that starts or runs stays as it is, as
  [Pause And Resume](./agent-sessions-sandbox.md#pause-and-resume) and
  [A Lost Sandbox](./agent-sessions-sandbox-ends.md#a-lost-sandbox) say.
- Both starts check, in this order: the reader's credential, any required
  CSRF and scope, the body, member
  access, the role, the Free rule, the reader's GitHub account, the project's
  repository, the [pool](./agent-usage.md#the-minutes-refusal), the
  [login](./agent-logins.md#login-order) of the first message, and the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) when the start
  starts or resumes a sandbox. A start needs an effective project role of
  `admin` or `member`, so a reviewer gets `permission-denied`. A private
  project on Free gets `plan-required`, as builds do. A reader with no
  connected GitHub account gets `permission-denied`. A project that fails the
  [repository access rule](./github-app.md#repository-access) also gets
  `permission-denied`. A start whose first message no login can run gets
  `agent-login-required`. A start past the limit gets `agent-sandbox-limit`.
- Decision: such a project gets `permission-denied`, rather than
  `builds-unavailable` or a reason of its own, because the panel never offers
  that start (decision 152 A).
- Both starts and the message route need the branch sandbox settings and the
  key that seals [agent logins](./agent-logins.md#routes). Without
  them, these routes answer `operation-unavailable` before they check the
  reader, CSRF or the body. `GET /v1/configuration` then gives
  `branchSandboxes: false`, as
  [Configuration Answer](./rest-api-surface.md#configuration-answer) says.
- Reason: the key also signs the turn tokens and opens the channel to the
  runner. Without it, a start would make a branch whose turns never run.
- Decision: such a deployment refuses these routes at the operation gate,
  rather than with a reason of their own, as builds have
  `builds-unavailable`, because no sandbox can start there and the
  configuration answer lets the app leave out the start.
- While the operator pauses agent messages, both starts and the message route
  answer `agent-messages-paused`, as
  [Operator switches](./operator-switches.md#refusals) says.
- The agent branch start and the build commands use the same branch name
  rule. It is Git's branch name rule, as `git check-ref-format --branch`
  checks it, with a limit of 255 UTF-8 bytes. So a name must have 1 to 255
  UTF-8 bytes. It cannot start with `-` or be `HEAD`. The rule forbids `..`,
  `@{`, spaces, ASCII control characters, and the characters `~`, `^`, `:`,
  `?`, `*`, `[`, and `\`. Slash-separated parts must contain at least one
  character. They cannot start with `.` or end with `.lock`. The whole name
  cannot end with `.`. The start route returns `validation-failed` for a start
  branch or a `branch` outside this rule, and for a body with both or neither
  of them. The API does not check that the start branch or `branch` exists, as
  [Start](./agent-sessions-sandbox.md#start) says.
- After its other checks, the start route returns `validation-failed` for a
  `branch` that is the default branch, or that names an agent branch of the
  project. Decision: `validation-failed`, rather than a reason of its own,
  because the Agent tab offers such a start only on a branch with no
  sessions that is not the default branch.
- [Agent sessions: names and tabs](./agent-sessions-names-and-tabs.md#routes)
  owns the name of a new agent branch, the routes that hide and show a tab,
  and the `hidden` field of each session.
- [Agent sessions: diffs](./agent-sessions-diffs.md) owns the diff read of a
  changed file of a turn.
- The [session host](./catalogue-session-host.md#screen-grants) page owns the
  screen grant route of an agent branch.
- `GET /v1/projects/{projectId}/start-branches` lists the branches that the
  Start from list of the
  [New branch dialog](./viewer-chrome-agent.md#new-branch) offers.
- The list gives the default branch of the project's linked repository first.
  Then come the other branches of that repository that the API observed and
  that GitHub did not delete, newest commit first, then by name. The branches
  with no commit date come after them, by name.
- Each row gives the branch's `name`, and `default`, which says whether it is
  the default branch. Its `committedAt` gives the committer date of the
  branch's head commit. The API keeps that date from its last read of the
  branch on GitHub, at a push, a build request or a setup build.
- `committedAt` is null when the API has no date for the branch, such as for
  a default branch that the API never saw.
- An optional `search` keeps the names that contain its text, ignoring case.
  The branch whose name is exactly the text, case included, comes directly
  after the default branch, whatever its commit date, so it is one of the
  first two rows of a search. A name that equals the text only when case is
  ignored keeps its place among the other names. `search` holds 1 to 2048
  UTF-8 bytes after one URL decode, with no control characters. Another value
  gets `validation-failed`.
- A project with no linked repository gets an empty page.
- `GET /v1/projects/{projectId}/agent-branches/{branchId}` reads an agent
  branch.
- The branch read gives `adopted`, which is true when the branch existed
  before its first session, so Mokly did not make it.
- The branch read gives `onGitHub`, which says whether the branch is
  [on GitHub](./agent-sessions-pull-request-route.md#open-pull-request).
- The branch read gives the branch's pull request as `pullRequest`, or null.
  [Open pull request](./agent-sessions-pull-request-route.md#open-pull-request) says which pull
  request it gives.
- `pullRequest` holds `number`, `state` and `url`. `state` is `open`, `closed`
  or `merged`. `url` links to the pull request on GitHub.
- The branch read gives the branch's sandbox as `sandbox`, with its `state`,
  its setup `step` and its `link`, as [States](./agent-sessions-sandbox.md#states)
  defines them. `step` is null outside the setup steps of a start. `link`
  holds `id`, `online` and `serve`, or is null while the sandbox has no link.
- The branch read gives `commits`, the number of commits of the agent branch
  that its start branch lacks. The newest changes report of the branch's
  current sandbox counts them, as
  [The Commit Count](./agent-sessions-sandbox.md#the-commit-count) says.
- `commits` is 0 until the first changes report of the branch's current
  sandbox, and while the branch has no sandbox that has not ended. Reason: a
  new branch has no commit of its own, and the first report of a new sandbox
  comes within seconds.
- `GET /v1/projects/{projectId}/agent-branches` lists the agent branches of the
  project, newest first, by `createdAt` and then by `id`. Each row is the
  branch as the branch read gives it.
- Reason: the branch selector lists every agent branch of the project with the
  state of its sandbox.
- [Agent sessions: the pull request route](./agent-sessions-pull-request-route.md)
  owns `POST /v1/projects/{projectId}/agent-branches/{branchId}/pull-request`,
  the route of Open pull request.
- `POST /v1/projects/{projectId}/agent-branches/{branchId}/reader` reports
  that a reader shows the branch, and it answers 204. It takes no body.
- The reader route checks, in this order: the reader's credential, any
  required CSRF and scope, the empty body, member access, and the branch.
  Any role may report, so a reviewer
  can. An unknown branch gets `not-found`.
- While the branch's sandbox starts or runs, the route records the time of
  the report for the idle pause of
  [Pause And Resume](./agent-sessions-sandbox.md#pause-and-resume). On a
  paused or lost sandbox, the report changes nothing. It never starts or
  resumes a sandbox, and the branch sandbox settings do not gate it.
- `GET /v1/projects/{projectId}/agent-sessions?branch={name}` lists the
  sessions of the agent branch of that name, newest first. Any other branch
  name gets an empty page.
- `GET /v1/projects/{projectId}/agent-sessions/{sessionId}` reads one
  session, and `GET .../agent-sessions/{sessionId}/events` reads its events
  by sequence, from a given sequence number.
- The session read gives `activity`: `idle`, `waiting`, `running` or
  `stopping`. It is `running` while a turn of the session has no end and no
  stop cause. It is `stopping` while a turn of the session has no end and has
  a stop cause.
- `activity` is `waiting` while no turn of the session runs and a message of
  the session waits. Else it is `idle`.
- `activity` changes only when a write commits, and each change comes with a
  new event of the session or with the session's `agent-session` notice, as
  [Notices](./agent-sessions-notices.md#notice-kinds) says. A turn whose turn token
  expired keeps its `activity` until Mokly ends it, within a minute.
- Reason: the composer shows Stop and "Steer Claude while it works" from one
  read.
- Every session answer gives `credits`: the facts of the credit line for the
  session's starter, or null, as
  [The Credit Facts](./agent-usage-notices.md#the-credit-facts) says.
- The events read gives the kinds `message`, `stop` and `sandbox`, and the
  kinds of a turn that [The Log](./agent-sessions-turns.md#the-log) defines.
- The events read gives each `sandbox` event with no actor, and with the
  `cause` of the sandbox's end, one of the causes of
  [Log Lines](./agent-sessions-sandbox-ends.md#log-lines).
- `POST .../agent-sessions/{sessionId}/messages` sends a message. It takes
  the text as `body`, and an optional `model` and an optional `effort`, as
  [Model And Effort](./agent-sessions-turns.md#model-and-effort) defines them.
- The message route needs the starter's credential, any required CSRF and
  the route's scope. Another reader gets
  `permission-denied`.
- After the starter, the message route checks, in this order: the role that a
  start needs, the Free rule, the
  [pool](./agent-usage.md#the-minutes-refusal), the
  [login](./agent-logins.md#login-order), and the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two).
- A starter whose role fell to reviewer gets `permission-denied`. A private
  project on Free gets `plan-required`.
- Only a message that does not steer a running turn checks the login. When
  no login can run it, the message gets `agent-login-required`.
- The limit of two applies when the message resumes or starts the branch's
  sandbox. Past the limit, the message gets `agent-sandbox-limit`.
- Decision: a message checks the role, the Free rule and the pool as a start
  does, rather than the starter alone. Reason: a message spends sandbox time
  and model use as a start does. A turn that already runs goes on until it
  ends.
- `agent-login-required`, `failed-precondition` 400, refuses a message that no
  login can run, as [Login Order](./agent-logins.md#login-order) says. Its
  data holds `plan`, `creditsSpent` and `resetsAt`.
- `creditsSpent` is true when the deployment serves Mokly credits and the
  Mokly credits of the [payer](./agent-usage.md#terms) are spent.
- `resetsAt` is the renewal of the Team period when the Team credits are
  spent. Else it is null.
- Decision: a reason of its own, as the minutes refusal has, whose data gives
  the facts of the no-login notice. Not chosen: `permission-denied`, because
  the member can act, and `plan-required`, because the app reads it as the
  Team card.
- Also not chosen: no refusal and a failed turn, because the turn would start
  a sandbox that no login can use.
- `POST .../agent-sessions/{sessionId}/stop` stops the running turn and drops
  the waiting messages of the session, as
  [Stop](./agent-sessions-turns.md#stop) says. It checks the starter's
  credential, any required CSRF and the route's scope. Reason: a Stop
  spends nothing and only ends work.
- The text of every message, the first message of a start included, must not
  be blank. Text that is empty or only white space gets `validation-failed`.
  The 16 KiB body limit of REST transport is the only size rule.
- Decision: blank text is refused and the body limit is the one size rule,
  rather than accepting blank text, a 16,000-character limit beside the body
  limit, or a larger body limit for these routes.
