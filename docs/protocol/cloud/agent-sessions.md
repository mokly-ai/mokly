# Agent Sessions

Status: No member can start a Codex session yet: both starts make Claude sessions, and the composer offers the Claude models only. In the Codex sessions plan of the private repository `mokly-ai/mokly-cloud`, Milestone 4 (`plans/codex-sessions.md#milestone-4-domain-and-api-contract`) and Milestone 10 (`plans/codex-sessions.md#milestone-10-private-model-list-favourites-and-start-routes`) make a start take the agent of its first message's model and refuse a model of the other agent, Milestone 5 (`plans/codex-sessions.md#milestone-5-app`) builds the model menu that picks the agent, and Milestone 7 (`plans/codex-sessions.md#milestone-7-branch-sandbox-template`) installs Codex in the branch sandbox.

An agent branch lets a member change a project's mockups from the viewer. The
member writes a message in the New branch dialog. That message makes a new
branch from the branch that the member picks, starts a Mokly sandbox for it,
and starts a session of an agent, Claude or Codex, there. The agent edits the
mockup source in the sandbox, the stage shows the branch's live screens, and
the agent commits and pushes with `git` and `gh`. **Open pull request** opens
the branch's pull request.

This page owns the agent branches, their sessions and the roles.
[Agent sessions: turns](./agent-sessions-turns.md) owns the turns of each
session. [Agent sessions: routes](./agent-sessions-routes.md) owns the REST
routes of agent branches, their sessions and their start branches.
[Agent sessions: the pull request route](./agent-sessions-pull-request-route.md)
owns Open pull request and its route.
[Agent sessions: diffs](./agent-sessions-diffs.md) owns the diff read of a
changed file of a turn.
[Agent sessions: branch sandboxes](./agent-sessions-sandbox.md) owns the
sandbox of each branch: its states, its start, its pause, its limit, its live
screens and its commit count, and
its screens and tools (`docs/protocol/cloud/agent-sessions-sandbox-tools.md`) own
`git` and `gh` in a turn.
[Agent sessions: ended sandboxes](./agent-sessions-sandbox-ends.md) owns a
lost sandbox and the log line of each end of a sandbox.
[Agent sessions: names and tabs](./agent-sessions-names-and-tabs.md) owns the
name of each agent branch, the title of each session, the hidden tabs and the
session history, and their routes.
[Agent sessions: notices](./agent-sessions-notices.md) owns the live notices of
agent branches and sessions, and the panel's reads that follow them.
[Agent models](./agent-models.md) owns the model list, the default choice and
the favourites.
[Agent logins](./agent-logins.md) owns the logins that pay for each turn.
Model gateway (`docs/protocol/cloud/model-gateway.md`) adds a login to each
model request. [Agent usage](./agent-usage.md) owns the pools and the overage.
Agent usage: meter (`docs/protocol/cloud/agent-usage-meter.md#the-meter`) owns
the meter. [Agent usage notices](./agent-usage-notices.md) says how clients
learn of changes. Agent credit holds
(`docs/protocol/cloud/agent-credit-holds.md`) owns the holds.
[GitHub App requests](./github-app-requests.md#agent-branches) owns the commit
author and the pull request. GitHub App requests: server
(`docs/protocol/cloud/github-app-requests-server.md#the-github-token-of-a-turn`)
owns the GitHub token of a turn.
Agent sessions: runtime (`docs/protocol/cloud/agent-sessions-runtime.md`)
owns what the agent may use in a session.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) owns the + beside the
branch selector, the New branch dialog, the Agent tab and the live stage.

## Agent Branches

- An agent branch is a Git branch that Mokly makes for agent sessions. It belongs to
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
  needs no publication of the start branch. The agent works on the agent
  branch, not on the start branch.
- Decision: each change goes to a new agent branch, rather than to the branch
  on screen through Publish by the GitHub App, so that the agent commits and
  pushes with `git` and `gh`, and the change reaches its start branch only
  through a pull request.
- [Branch names](./agent-sessions-names-and-tabs.md#branch-names) owns the
  name of an agent branch and the proposed name.
- No agent branch and no session ends. A branch's sandbox pauses when it is
  idle, as [Pause and resume](./agent-sessions-sandbox.md#pause-and-resume)
  says.

## Sessions

- A session is one runner (`docs/protocol/cloud/agent-sessions-sandbox-runtime.md#the-runner`) thread in
  the sandbox of its agent branch. Its starter is the member whose first
  message started it.
- Each session runs one agent, Claude or Codex, and keeps that agent for its
  whole life. Sessions of both agents can run on one agent branch, in its one
  sandbox.
- Decision: a choice of Claude or Codex, rather than Claude only, so that a
  member runs the agent that they use and pay for. A Codex session runs only
  on a Codex login of the member or of the workspace, as
  [Login Order](./agent-logins.md#login-order) says.
- The model of a session's first message chooses its agent, as
  [Agent sessions: routes](./agent-sessions-routes.md) says. The composer's
  [model menu](./viewer-chrome-agent-model-menu.md) offers the models of both
  agents.
- A session never changes its agent. A message whose model belongs to the
  other agent gets `validation-failed`, as
  [Model And Effort](./agent-sessions-turns.md#model-and-effort) says, and the
  model menu opens a new session for such a model. Reason: neither agent
  program can switch agents inside one session (Codex sessions decision 5 A).
- A draft has no messages, and it lives in the app only. It takes the agent
  of its model, and a pick of a model of the other agent changes its agent.
- Decision: the model chooses the agent, as Conductive does, rather than an
  agent switch on a new session, the New branch dialog for every session of
  the branch, a workspace setting, or a second runner thread in one session
  (Codex sessions decision 3 A). Reason: one menu picks a full choice, and
  sessions of both agents share one branch.
- [Session titles](./agent-sessions-names-and-tabs.md#session-titles) owns
  the title of each session, and
  [Hidden tabs](./agent-sessions-names-and-tabs.md#hidden-tabs) the × of a
  session's tab and the session history.

## Roles

**Member access** is the access that the [cloud build API](./cloud-build-api.md#access)
defines: an active workspace membership of any role or a direct project grant
of any role. Public visibility alone never grants it.

- Each reader with member access and the `agents:read` scope can read every
  agent branch and session of the project: the log, the state and the screens.
- Owners, admins and members can start agent branches and add sessions to
  every agent branch of the project. The project read reports this right as
  `canStartAgents` from the reader's effective project role and the
  credential's `agents:write` scope. The app also
  checks configuration, publishing permission and repository access.
  Reviewers have read-only access.
- Only a session's starter sends its messages and stops its turns. Another
  reader's tab shows the same log, with "{starter} runs this session." in the
  composer's place.
- Decision: any member adds a session to another member's branch, because
  the branch is shared work. Only the starter sends, so that each turn's
  login is its starter's, and each turn's GitHub token comes from its
  starter's user token.
- A start needs a connected GitHub account, because the agent pushes with a
  GitHub token that Mokly makes from the user token of each turn's starter,
  as GitHub App requests (`docs/protocol/cloud/github-app-requests-server.md#the-github-token-of-a-turn`)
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

[Agent sessions: turns](./agent-sessions-turns.md) owns the turns of a
session: their messages, Stop, their events, their ends and their changed
files.

## Open Pull Request

[Agent sessions: the pull request route](./agent-sessions-pull-request-route.md#open-pull-request)
owns Open pull request: when an agent branch is on GitHub, when the branch line
offers the press, the base, and the pull request that the branch read gives.
