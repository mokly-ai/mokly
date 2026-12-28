# Agent Sessions

Status: Threads, and an Agent tab without a draft on the default branch, wait for Milestones 4 (`plans/threads.md#milestone-4-threads-in-the-store-and-the-api`) and 7 (`plans/threads.md#milestone-7-new-thread-and-the-palette-in-the-app`) of the threads plan.

An agent branch lets a member change a project's mockups from the viewer. The
member writes a message in the New thread box, or in the Agent tab of a
branch with no sessions. A message in the box makes a new branch from the
branch that the member picks. A message in the Agent tab makes the shown
branch an agent branch. Each such branch belongs to a [thread](./threads.md). The message then
starts a Mokly sandbox for the branch, and starts a Claude session there. Claude edits the mockup source in the
sandbox, the stage shows the branch's live screens, and Claude commits and
pushes with `git` and `gh`. **Open pull request** opens the branch's pull
request.

This page owns the agent branches, their sessions and the roles.
[Agent sessions: turns](./agent-sessions-turns.md) owns the turns of each
session. [Agent sessions: routes](./agent-sessions-routes.md) owns the REST
routes of agent branches, their sessions and their start branches.
[Agent sessions: attachments](./agent-sessions-attachments.md) owns the files
that a starter attaches to a message, and their routes.
[Agent sessions: context](./agent-sessions-context.md) owns the context of a
message: what the starter looked at when they sent it.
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
owns what Claude may use in a session.
[Viewer chrome: agents panel](./viewer-chrome-agent.md) owns the Agent tab
and the live stage, and
[Viewer chrome: New thread](./viewer-chrome-new-thread.md) the New thread box.

## Agent Branches

- An agent branch is a Git branch with Claude sessions. Mokly makes it for
  Claude, or a member adopts an existing branch. It belongs to one project,
  and it has a start branch and the member who made or adopted it.
- Each agent branch has one Mokly sandbox, and any number of sessions run on
  the branch in that sandbox.
- A message of the New thread box makes the agent branch, its first session
  and its sandbox, as [Create](./threads.md#create) says.
- The Agent tab's draft on a branch with no sessions adopts the shown branch
  with its first message: the branch becomes an agent branch with its own
  name, and Claude works on that branch. Its start branch is the branch that
  Mokly made it from [for a thread](./threads.md#the-first-message), and else
  the default branch.
- On the default branch, and when the shown reference is no branch of the
  repository, such as a pull request from a fork, "This build" or "This
  project", the Agent tab has no draft and offers New thread.
- Decision by Cal on 2026-12-21: the Agent tab works on the branch that it
  shows, rather than on a new branch, because the reader asks for a change
  to that branch. The default branch takes no message, so that a
  change reaches it only through a pull request.
- Decision by Cal on 2026-12-22: the draft on an adopted branch shows no
  line over the composer, rather than "Claude works on {branch}" or "Claude
  commits and pushes to {branch}" (decision 3 B).
- Decision: the first message makes the records, rather than the opening of
  the draft, because the first message starts the work and an empty record
  would need a cleanup of its own. A draft lives in the app only.
- A new agent branch starts at the newest commit of its start branch. An
  adopted branch keeps its own commits. A start needs no publication of the
  start branch. Claude works on the agent branch, not on the start branch.
- Decision: Claude commits and pushes with `git` and `gh`, rather than
  through Publish by the GitHub App, and a change reaches the start branch
  only through a pull request.
- Open pull request of an adopted branch targets its start branch. When the adopted branch already has an
  open pull request, the branch line links that pull request (decision 2 A of
  2026-12-22).
- [Branch names](./threads.md#branch-names) owns the name of a new
  branch.
- No agent branch and no session ends. A branch's sandbox pauses when it is
  idle, as [Pause and resume](./agent-sessions-sandbox.md#pause-and-resume)
  says.

## Sessions

- A session is one runner (`docs/protocol/cloud/agent-sessions-sandbox-runtime.md#the-runner`) thread in
  the sandbox of its agent branch. Its starter is the member whose first
  message started it.
- Each session runs Claude. Decision: Claude only, rather than a choice of
  Claude or Codex, so that the first version ships sooner.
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
- A start needs a connected GitHub account, because Claude pushes with a
  GitHub token that Mokly makes from the user token of each turn's starter,
  as GitHub App requests (`docs/protocol/cloud/github-app-requests-server.md#the-github-token-of-a-turn`)
  says. A reader without a connected GitHub account has no New thread and
  no Agent tab. A start from such a reader gets `permission-denied`, as a
  reviewer's start does, because the panel never offers that start.
- An owner, admin or member with a connected GitHub account has New thread and
  the Agent tab also when Mokly does not hold the account's token, or can no
  longer refresh it. The `githubTokenUsable` field of the `user` of
  [`GET /v1/session`](./auth-sessions.md#sessions) tells the app whether the
  API can use the reader's token. When it cannot, the Agent tab and the New
  thread box ask the reader to sign in with GitHub again. Reason: such a
  reader then finds the way back to the panel.
- The project read's `repositoryConnected` reports the
  [repository access rule](./github-app.md#repository-access). A project whose
  `repositoryConnected` is false shows no New thread and no Agent tab, as for a reader
  without GitHub. Decision: the same as for a reader without GitHub, rather than a dialog
  that names what is missing, or a refusal with a code of its own.
- In a deployment without the key that seals agent logins, the app shows no New
  thread and no Agent tab. The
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
  defines. It shows no New thread, and its Agent tab shows the Team card of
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
