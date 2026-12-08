# Agent Sessions

Status: The API stores agent branches, their sessions and the sessions' events, and it serves their routes, but no branch has a sandbox and no session runs Claude yet. The start makes each branch name, because no route proposes one yet. The [session sandbox milestone](../../../plans/agents-panel.md#milestone-9-session-sandbox) adds the [branch sandboxes](./agent-sessions-sandbox.md), the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) the turns, the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) the panel and its sign-in notice, the [GitHub access milestone](../../../plans/agents-panel.md#milestone-32-github-access-in-branch-sandboxes) the check of a project's repository at a start and the read of whether Mokly can use a member's GitHub token, the [Open pull request milestone](../../../plans/agents-panel.md#milestone-34-open-pull-request) Open pull request, and the [session tabs milestone](../../../plans/agents-panel.md#milestone-35-session-tabs) the hidden tabs, the session titles and the proposed branch name.

An agent branch lets a member change a project's mockups from the viewer. The
member writes a message in the New branch dialog. That message makes a new
branch from the branch that the member picks, starts a Mokly sandbox for it,
and starts a Claude session there. Claude edits the mockup source in the
sandbox, the stage shows the branch's live screens, and Claude commits and
pushes with `git` and `gh`. **Open pull request** opens the branch's pull
request.

This page owns the agent branches, their sessions, the roles, the turns, Open
pull request, the notices and the routes.
[Agent sessions: branch sandboxes](./agent-sessions-sandbox.md) owns the
sandbox of each branch: what it runs, the runner and its link, its start,
its pause, its limit, its loss, its live screens, and `git` and `gh` in a
turn.
[Agent logins](./agent-logins.md) owns the logins that pay for each turn,
[Model gateway](./model-gateway.md) the gateway that adds a login to each model
request, [Agent usage](./agent-usage.md) the pools and the meter, and
[GitHub App requests](./github-app-requests.md#agent-branches) the GitHub
token of a turn, the commit author and the pull request.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) owns the + beside the
branch selector, the New branch dialog, the Agent tab and the live stage.

## Agent Branches

- An agent branch is a Git branch that Mokly makes for Claude. It belongs to
  one project, and it has a start branch and the member who made it.
- Each agent branch has one Mokly sandbox, and any number of sessions run on
  the branch in that sandbox.
- The first message of the New branch dialog makes the agent branch, its
  first session and its sandbox. The first message of the Agent tab's draft
  on a branch that Mokly did not make does the same, with the shown branch as
  the start branch.
- Decision: the first message makes the records, rather than the opening of
  the dialog, because the first message starts the work and an empty record
  would need a cleanup of its own. A draft lives in the app only.
- The agent branch starts at the newest commit of its start branch. A start
  needs no publication of the start branch. Claude works on the agent branch,
  not on the start branch.
- Decision: each change goes to a new agent branch, rather than to the branch
  on screen through Publish by the GitHub App, so that Claude commits and
  pushes with `git` and `gh`, and the change reaches its start branch only
  through a pull request.
- The name of an agent branch is `{login}/{city}-{suffix}`: the member's
  GitHub login in lower case, a city from a fixed list, and four random
  characters from `a` to `z` and `0` to `9`, such as `calummoore/lisbon-7k2q`.
  The name is unique in the project. Reason: lower case, because GitHub
  logins ignore case and Git branch names do not.
- When the New branch dialog opens, the app reads a proposed free name from
  the API, and the start takes that name back. The API keeps the name when
  it still follows the name rule and is free. Else it makes a new name.
  Reason: the name rule and the city list stay in the API.
- No agent branch and no session ends. A branch's sandbox pauses when it is
  idle, as [Pause and resume](./agent-sessions-sandbox.md#pause-and-resume)
  says.

## Sessions

- A session is one [runner](./agent-sessions-sandbox.md#the-runner) thread in
  the sandbox of its agent branch. Its starter is the member whose first
  message started it.
- Each session runs Claude. Decision: Claude only, rather than a choice of
  Claude or Codex, so that the first version ships sooner.
- A small model names each session from its first message. Until then, the
  session's tab says Untitled.
- The × of a session's tab hides the tab for that reader only. The session
  keeps its log and its place on the branch, and the × does not touch the
  branch's sandbox. Mokly stores the tabs that each reader hid.
- The session history of the tab row lists every session of the branch. It
  shows a hidden tab again.
- Decision: the × only hides the tab for its reader, rather than moving the
  session to the history for every reader or ending the session for good, so
  that a close changes nothing for anyone else.
- Claude has no web tools, no secret runs, no backend tools and no skills,
  because a source edit needs none of them.

## Roles

**Member access** is the access that the [cloud build API](./cloud-build-api.md#access)
defines: an active workspace membership of any role or a direct project grant
of any role. Public visibility alone never grants it.

- Each reader with member access can read every agent branch and session of
  the project: the log, the state and the screens.
- Owners, admins and members start agent branches, and they add sessions to
  every agent branch of the project. A reviewer starts nothing, because the
  role is read-only.
- Only a session's starter sends its messages and stops its turns. Another
  reader's tab shows the same log, with "{starter} runs this session." in the
  composer's place.
- Decision: any member adds a session to another member's branch, because
  the branch is shared work. Only the starter sends, so that each turn's
  login and GitHub token are its starter's.
- A start needs a connected GitHub account, because Claude pushes with the
  GitHub token of each turn's starter. A reader without one sees no + and no
  Agent tab. A start from such a reader gets `permission-denied`, as a
  reviewer's start does, because the panel never offers that start.
- An owner, admin or member with a connected GitHub account sees the + and
  the Agent tab also when Mokly does not hold the account's token, or can no
  longer refresh it. The API tells the app whether it can use that token.
  When it cannot, the Agent tab and the New branch dialog ask the reader to
  sign in with GitHub again. Reason: such a reader then finds the way back to
  the panel.
- A project with no linked repository, or with no installation of the GitHub
  App on its repository, shows no + and no Agent tab, as for a reader without
  GitHub. Decision: the same as for a reader without GitHub, rather than a
  dialog that names what is missing, or a refusal with a code of its own.

## Limits

- A workspace runs at most two unpaused branch sandboxes. A start, or a
  message to a branch whose sandbox is paused or lost, can meet that limit
  and get the refusal of
  [The limit of two](./agent-sessions-sandbox.md#the-limit-of-two).
- A private project of a Free workspace starts no agent branch and no
  session, as [Billing plan gates](./billing-plan-gates.md#plan-gated-writes)
  defines. It shows no +, and its Agent tab shows the Team card of
  [Billing](./billing.md#copy).
- The pools of [Agent usage](./agent-usage.md) bound the sandbox time and the
  Mokly credits that agent branches use.

## Turns

A turn is one message of a session's starter and Claude's work on it.

- A message during a turn steers the running turn. **Stop** stops it.
- A message that the starter sends while the sandbox starts is stored. It
  joins the first turn when the runner is ready. Decision: the composer stays
  ready while the sandbox starts, rather than waiting for the runner, because
  the stored messages reach the runner once it is ready.
- Each turn carries the model and the effort that the composer chose, from
  the Claude models and efforts that the runner offers.
- Each turn picks its login when it starts, as
  [Agent logins](./agent-logins.md#login-order) says.
- The log shows a turn as the runner reports it: the message, Claude's steps,
  the reply as it streams, and the files that the turn changed, each with its
  diff. The newest entries stay at the log's foot. The changed files and
  their diffs are the runner's
  [file reports](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/files-and-stats.md#file-reports).
- A subagent shows as a read-only child thread under its session.
- A stopped turn keeps the reply as far as it went, with "You stopped this
  turn.". A failed turn says "Claude couldn’t finish this turn", with
  **Try again**.
- Mokly stops a turn after 2 hours. The log then ends the turn with "This
  turn stopped at the 2-hour limit.", and the composer is ready again.
  Decision: a 2-hour cap, rather than no cap, because a stuck turn keeps its
  sandbox running and spends the pool.
- A turn that Mokly stops when the workspace's sandbox time ends ends with
  "This turn stopped when the session minutes ran out.", and one that Mokly
  stops at spent Mokly credits with "This turn stopped when the Mokly
  credits ran out.".

## Open Pull Request

- Once the agent branch is on GitHub, the branch line of the Agent tab offers
  **Open pull request**. Each member who can add a session to the branch can
  press it.
- Open pull request opens the agent branch's pull request into its start
  branch, as [GitHub App requests](./github-app-requests.md#open-pull-request)
  says.
- The branch line links to any open pull request of the agent branch, also
  one that Claude opens with `gh`.
- The start branch is the base, because the New branch dialog offers no other
  target.
- The pull request carries only the commits that Claude pushed.
- Decision: a control in the branch line, rather than a pull request that
  Claude opens when asked, or a draft pull request after the first push, so
  that a member opens the pull request with one press and no turn.

## Notices

Agent branches and sessions send three [notice kinds](./live-channel.md#notices)
to the live sockets of their project. Only members hold a live socket, so these
notices reach only the readers that the reads admit.

| Kind            | Sent on                                                                                                          | `id`           | `sequence`                   |
| --------------- | ---------------------------------------------------------------------------------------------------------------- | -------------- | ---------------------------- |
| `agent-branch`  | A new agent branch, or a change to a column of the branch row that the branch read shows                         | The branch ID  | Always 0                     |
| `agent-session` | A new session, or a change to a column of the session row that the session read shows, other than `lastSequence` | The session ID | The session's `lastSequence` |
| `agent-event`   | A new event of a session                                                                                         | The session ID | The event's `sequence`       |

A new event raises the session's `lastSequence` to the event's `sequence`. The
`agent-event` notice carries that value, so the new event sends no
`agent-session` notice. Decision: one notice for each event, rather than an
`agent-session` notice as well, because a turn writes many events.

A `message` event takes its `body` from the stored message. The write that
adds the event also stores the message. No write changes a stored message. So
the `agent-event` notice covers the `body`.

The session read takes `branch` from the name of its agent branch. A change
to that name sends an `agent-branch` notice but no `agent-session` notice. A
reader of the session sees the new name on its next read, as the
[live channel](./live-channel.md#notices) says.

The panel reads the branch, the session and its events through the
[routes](#routes) after each notice. A notice that the panel missed loses
nothing, because the events read in sequence order.

## Routes

The REST routes of agent branches and sessions follow
[REST transport](./rest-transport.md) for bodies, cursors, CSRF, cache
headers and error envelopes. Every route needs member access. Without it, the
route answers `not-found`.

- `POST /v1/projects/{projectId}/agent-branches` starts an agent branch. It
  takes the start branch and the first message, as `startBranch` and
  `message`. In one transaction, it makes the agent branch, its first session
  with the agent `claude`, and the message. It answers 201 with the branch
  and the session, as `branch` and `session`.
- `POST /v1/projects/{projectId}/agent-branches/{branchId}/sessions` adds a
  session to an agent branch. It takes the first message, as `message`, and
  it answers 201 with the session.
- Both starts check, in this order: a signed-in reader, CSRF, the body,
  member access, the role, the Free rule, the reader's GitHub account, and
  the pool. A start needs an effective project role of `admin` or `member`,
  so a reviewer gets `permission-denied`. A private project on Free gets
  `plan-required`, as builds do. A reader with no connected GitHub account
  gets `permission-denied`.
- The agent branch start and the build commands use the same branch name
  rule. It is Git's branch name rule, as `git check-ref-format --branch`
  checks it, with a limit of 255 UTF-8 bytes. So a name must have 1 to 255
  UTF-8 bytes. It cannot start with `-` or be `HEAD`. The rule forbids `..`,
  `@{`, spaces, ASCII control characters, and the characters `~`, `^`, `:`,
  `?`, `*`, `[`, and `\`. Slash-separated parts must contain at least one
  character. They cannot start with `.` or end with `.lock`. The whole name
  cannot end with `.`. The start route returns `validation-failed` for names
  outside this rule. The API does not check that the start branch exists, as
  [Start](./agent-sessions-sandbox.md#start) says.
- A route proposes a free branch name for the New branch dialog, and the
  start of an agent branch takes that name back, as
  [Agent branches](#agent-branches) says.
- `GET /v1/projects/{projectId}/agent-branches/{branchId}` reads an agent
  branch.
- `GET /v1/projects/{projectId}/agent-sessions?branch={name}` lists the
  sessions of the agent branch of that name, newest first. Any other branch
  name gets an empty page.
- `GET /v1/projects/{projectId}/agent-sessions/{sessionId}` reads one
  session, and `GET .../agent-sessions/{sessionId}/events` reads its events
  by sequence, from a given sequence number.
- `POST .../agent-sessions/{sessionId}/messages` sends a message, and
  `POST .../agent-sessions/{sessionId}/stop` stops the running turn. Both
  need the signed-in starter and CSRF. Another reader gets
  `permission-denied`.
- While the workspace gets no new sandbox time, a start and a message get
  `agent-minutes-spent`, `failed-precondition` 400, as
  [The minutes refusal](./agent-usage.md#the-minutes-refusal) says. The
  refusal comes after the permission check and, on a start, the
  `plan-required` check, and before
  every later refusal, such as the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) and the
  refusal of a message that no login can run. A stop never gets it.
- The text of every message, the first message of a start included, must not
  be blank. Text that is empty or only white space gets `validation-failed`.
  The 16 KiB body limit of REST transport is the only size rule.
- Decision: blank text is refused and the body limit is the one size rule,
  rather than accepting blank text, a 16,000-character limit beside the body
  limit, or a larger body limit for these routes.
