# Agent Sessions

Status: The API stores agent branches, their sessions, the sessions' events and the [branch sandboxes](./agent-sessions-sandbox.md), and it serves their routes, but no session runs Claude yet. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) adds the turns, the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) the panel and its sign-in notice, and the follow-up item [Claude's web tools stay on in turns](../../../plans/follow-ups/claude-web-tools-stay-on-in-turns.md) starts Claude with no web tools.

An agent branch lets a member change a project's mockups from the viewer. The
member writes a message in the New branch dialog. That message makes a new
branch from the branch that the member picks, starts a Mokly sandbox for it,
and starts a Claude session there. Claude edits the mockup source in the
sandbox, the stage shows the branch's live screens, and Claude commits and
pushes with `git` and `gh`. **Open pull request** opens the branch's pull
request.

This page owns the agent branches, their sessions, the roles, the turns, Open
pull request and the notices.
[Agent sessions: routes](./agent-sessions-routes.md) owns the REST routes of
agent branches, their sessions and their start branches.
[Agent sessions: branch sandboxes](./agent-sessions-sandbox.md) owns the
sandbox of each branch: what it runs, the runner and its link, its start,
its pause, its limit, its live screens, and `git` and `gh` in a turn.
[Agent sessions: ended sandboxes](./agent-sessions-sandbox-ends.md) owns a
lost sandbox and the log line of each end of a sandbox.
[Agent sessions: names and tabs](./agent-sessions-names-and-tabs.md) owns the
name of each agent branch, the title of each session, the hidden tabs and the
session history, and their routes.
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
- [Branch names](./agent-sessions-names-and-tabs.md#branch-names) owns the
  name of an agent branch and the proposed name.
- No agent branch and no session ends. A branch's sandbox pauses when it is
  idle, as [Pause and resume](./agent-sessions-sandbox.md#pause-and-resume)
  says.

## Sessions

- A session is one [runner](./agent-sessions-sandbox.md#the-runner) thread in
  the sandbox of its agent branch. Its starter is the member whose first
  message started it.
- Each session runs Claude. Decision: Claude only, rather than a choice of
  Claude or Codex, so that the first version ships sooner.
- [Session titles](./agent-sessions-names-and-tabs.md#session-titles) owns
  the title of each session, and
  [Hidden tabs](./agent-sessions-names-and-tabs.md#hidden-tabs) the × of a
  session's tab and the session history.
- Claude has no web tools, no secret runs, no backend tools and no skills,
  because a source edit needs none of them.
- In v1, the API refuses each `secret.request` of the runner in the branch
  sandbox, and it offers the runner no backend tools. The host decides on
  both, as [Mokly Connect Agents](../mokly-connect-agents.md#runner) says.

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
  login is its starter's, and each turn's GitHub token comes from its
  starter's user token.
- The sessions of all members of a branch share its sandbox. So while a turn
  runs, code of another session can use that turn's tokens, as
  [Branch sandboxes](./agent-sessions-sandbox.md#what-the-sandbox-runs) says.
- A start needs a connected GitHub account, because Claude pushes with a
  GitHub token that Mokly makes from the user token of each turn's starter,
  as [GitHub App requests](./github-app-requests.md#the-github-token-of-a-turn)
  says. A reader without a connected GitHub account sees no + and no Agent
  tab. A start from such a reader gets `permission-denied`, as a
  reviewer's start does, because the panel never offers that start.
- An owner, admin or member with a connected GitHub account sees the + and
  the Agent tab also when Mokly does not hold the account's token, or can no
  longer refresh it. The `githubTokenUsable` field of the `user` of
  [`GET /v1/session`](./auth-sessions.md#sessions) tells the app whether the
  API can use the reader's token. When it cannot, the Agent tab and the New
  branch dialog ask the reader to sign in with GitHub again. Reason: such a
  reader then finds the way back to the panel.
- The project read's `repositoryConnected` reports the
  [repository access rule](./github-app.md#repository-access). A project whose
  `repositoryConnected` is false shows no + and no Agent tab, as for a reader
  without GitHub. Decision: the same as for a reader without GitHub, rather than a dialog
  that names what is missing, or a refusal with a code of its own.
- In a deployment without the key that seals agent logins, the app shows no +
  and no Agent tab. The
  [configuration answer](./rest-api-surface.md#configuration-answer) of such a
  deployment says `agentLogins: false`. Reason: no turn can run there, and a
  sign-in keeps no token, so the sign-in notice would never clear.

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

## Open Pull Request

- An agent branch is on GitHub while the newest push that Mokly stored for its
  name left a commit on the branch. Only the pushes to the project's linked
  repository count. A push that deletes the branch ends this state.
- Once the agent branch is on GitHub, the branch line of the Agent tab offers
  **Open pull request**, while the API can use the reader's GitHub token.
  Each member who can add a session to the branch can press it.
- Open pull request opens the agent branch's pull request into its base, as
  [GitHub App requests](./github-app-requests.md#open-pull-request) says.
- The start branch is the base, because the New branch dialog offers no other
  target.
- When GitHub deleted the start branch after a pull request from it merged,
  the base is the base of that merged pull request, as
  [GitHub App requests](./github-app-requests.md#open-pull-request) says.
- While the start branch is the base, the pull request carries only the
  commits that Claude pushed.
- Decision: a control in the branch line, rather than a pull request that
  Claude opens when asked, or a draft pull request after the first push, so
  that a member opens the pull request with one press and no turn.
- The branch read gives one pull request of the agent branch, or none. Its
  head is the agent branch in the project's linked repository, never in a
  fork. It can be a pull request that Claude opened with `gh`.
- The read gives an open pull request into the start branch first. Else it
  gives the newest open pull request. Without an open pull request, it gives
  the newest pull request of the branch.
- The branch line links to the branch's pull request only while it is open,
  as [Viewer chrome: agents panel](./viewer-chrome-agent.md#the-agent-tab)
  says.

## Notices

Agent branches and sessions send three [notice kinds](./live-channel.md#notices)
to the live sockets of their project. Only members hold a live socket, so these
notices reach only the readers that the reads admit.

| Kind            | Sent on                                                                                                                                                                                                                  | `id`           | `sequence`                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------- | ---------------------------- |
| `agent-branch`  | A new agent branch, a change to a column of the branch row that the branch read shows, a new sandbox of the branch or a change of its state or setup step, or a stored push or pull request that changes the branch read | The branch ID  | Always 0                     |
| `agent-session` | A new session, or a change to a column of the session row that the session read shows, other than `lastSequence`                                                                                                         | The session ID | The session's `lastSequence` |
| `agent-event`   | A new event of a session                                                                                                                                                                                                 | The session ID | The event's `sequence`       |

A new event raises the session's `lastSequence` to the event's `sequence`. The
`agent-event` notice carries that value, so the new event sends no
`agent-session` notice. Decision: one notice for each event, rather than an
`agent-session` notice as well, because a turn writes many events.

A hide or a show of a session's tab sends no notice, as
[Hidden tabs](./agent-sessions-names-and-tabs.md#hidden-tabs) says.

A `message` event takes its `body` from the stored message. The write that
adds the event also stores the message. No write changes a stored message. So
the `agent-event` notice covers the `body`.

When a branch's sandbox ends, each session of the branch gets one `sandbox`
event, with the `cause` of the end and no actor. Its `agent-event` notice is
the notice of any new event. A `sandbox` event is not a message. The start
steps of a sandbox leave no event, because the branch read gives them, and
each change of them sends the branch's `agent-branch` notice.

Mokly stores the pushes and the pull requests of GitHub, as
[GitHub App](./github-app.md#event-handlers) says. A stored push or pull
request sends an `agent-branch` notice for each agent branch whose read it
changes. The pull request that
[Open pull request](./github-app-requests.md#open-pull-request) stores also
sends one.

The branch read takes the link of the branch's pull request from the name of
the project's repository. A rename of the repository sends no `agent-branch`
notice. A reader of the branch sees the new link on its next read, as the
[live channel](./live-channel.md#notices) says.

The session read takes `branch` from the name of its agent branch. A change
to that name sends an `agent-branch` notice but no `agent-session` notice. A
reader of the session sees the new name on its next read, as the
[live channel](./live-channel.md#notices) says.

The branch read takes `sandbox.link` from the current link of the branch's
sandbox. A write of that link sends a `connect-link` notice, as
[Connected machines](./connected-machines.md#notices) says, and no
`agent-branch` notice. After a `connect-link` notice, the panel reads again
the agent branch whose `sandbox.link.id` is the notice's `id`, and each agent
branch whose `sandbox.link` is null. Decision: the panel follows the
`connect-link` notice, rather than an `agent-branch` notice from each write of
a link, because Connected machines leaves the read after a link notice to the
agents panel.

The panel reads the branch, the session and its events through the
[routes](./agent-sessions-routes.md) after each notice. A notice that the
panel missed loses nothing, because the events read in sequence order.
