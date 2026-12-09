# Agent Sessions: Branch Sandboxes

Status: No agent branch has a sandbox yet. The [session sandbox milestone](../../../plans/agents-panel.md#milestone-9-session-sandbox) adds the sandbox, its start, its pause, also when the workspace's sandbox time ends, the limit of two with its `agent-sandbox-limit` refusal, a lost sandbox, and its minutes, the [sessions on the link milestone](../../../plans/agents-panel.md#milestone-10-sessions-on-the-link) its link, the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) the base instructions and `git` and `gh` in a turn with the commit author, the [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) the live screens, the [Mokly MCP server milestone](../../../plans/agents-panel.md#milestone-33-the-mokly-mcp-server) the build errors tool of the MCP server, and the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) the panel's limit refusal.

This is the sandbox sub-contract of [Agent sessions](./agent-sessions.md): the
Mokly sandbox of each agent branch, and the runner and the link in it.
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage) owns
what the stage and the pill show of it, and
[GitHub App requests](./github-app-requests.md#agent-branches) owns the
GitHub token of a turn and the commit author.

## What The Sandbox Runs

- Each agent branch has one Mokly sandbox. The sandbox holds the repository
  on the agent branch, `git`, `gh`, the Mokly MCP server, `mokly connect` with
  the runner and Mokly serve, and Claude. It also holds Chromium, for the
  pictures of the MCP server.
- Every session of the branch runs in that one sandbox, so the sessions of a
  branch share its files, its serve and its MCP server.
- The sessions of several members share the sandbox of their branch. While a
  turn runs, code of another session in the same sandbox can use the turn
  token and the GitHub token of that turn.
- Decision: one shared sandbox for each branch, rather than one member for
  each sandbox or one sandbox for each member, so that a branch stays shared
  work.
- The sandbox's template pins the versions of the Mokly CLI, `claude`, `git`,
  `gh`, Node and Chromium. The runner never updates itself. Reason: a template rebuild
  then changes every version at once, as the build template does.

## The Runner

Claude runs in `agent-runner` of the public repository
[`Firna-AI/agent-runner`](https://github.com/Firna-AI/agent-runner). The API
speaks its [runner protocol](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/protocol.md),
and the runner's
[turns and agents](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/turns-and-agents.md)
page owns the turns, steering and the agent programs. Mokly uses agent-runner
at one pinned commit, and each agent-runner link of these pages names that
commit. Decision: one runner runs the agent in every place, rather than an
agent loop of Mokly's own in the API, because the vendors' agent programs
already do that work and a session on a member's own computer would then need
the cloud.

- `mokly connect`, the outbound link of the Mokly CLI that a separate plan
  defines, runs the runner in each branch sandbox. It carries the runner
  protocol and the screen requests of the branch between the sandbox and the
  API.
- Sessions run only in Mokly's branch sandboxes. Decision: Mokly's sandboxes
  run `mokly connect`, the one link of every machine, rather than a path of
  their own, so that a session can work the same way on a member's own
  machine later.
- The link carries no model login. Each turn carries its own turn credential,
  as [Model gateway](./model-gateway.md#turn-tokens) says.
- No event of a turn is lost when an API replica stops, and each turn ends
  exactly once. The API confirms an event of the runner's
  [outbox](https://github.com/Firna-AI/agent-runner/blob/08d8587ac4fda340f6c029109c3c68b1a4d0d613/docs/protocol.md#the-outbox)
  only after it stores the event.
- A command that any API replica takes reaches the runner of the branch's
  sandbox.

## Start

- The first message of an agent branch starts its sandbox. The sandbox clones
  the start branch at its newest commit, and it makes the agent branch there.
- The clone uses a Contents read token of that one repository, as a build
  does. Reason: an installation token, because no turn runs yet, and the Git
  credential route answers only while a turn runs, as
  [The GitHub Token Of A Turn](./github-app-requests.md#the-github-token-of-a-turn)
  says.
- The start takes the installation of its clone from the
  [repository access rule](./github-app.md#repository-access). When the rule
  fails, the start fails, and the log names the cause. The new sandbox of a
  lost branch does the same.
- `mokly connect` then starts with a one-use code, and it starts Mokly serve.
- While the sandbox starts, the Agent tab's log names its steps, as
  [The Agent tab](./viewer-chrome-agent.md#the-agent-tab) says.
- When the start branch no longer exists, the clone step fails, and the log
  says so. Decision: the clone step fails, rather than a refusal of the start
  by the API, because the Start from list offers only branches that exist, so
  the case is rare.

## Pause And Resume

- The sandbox runs while a turn runs or a reader shows the branch. After 10
  minutes with neither, it pauses.
- The next message resumes a paused sandbox. Opening the branch does not
  resume it.
- Decision: only a message resumes the sandbox, rather than the opening of
  the branch too, so that a reader who only looks never pauses another
  member's sandbox at the limit of two.
- When the workspace gets no new sandbox time, each of its running sandboxes
  pauses at once, also while a turn runs or a reader shows the branch, as
  [Agent usage](./agent-usage.md#spent-pools) says. Until sandbox time comes
  back, a message resumes or starts no sandbox, and it gets the
  [minutes refusal](./agent-usage.md#the-minutes-refusal).
- Paused time uses no session minutes, as
  [Agent usage](./agent-usage.md#the-meter) says.

## The Limit Of Two

- A workspace runs at most two unpaused branch sandboxes, so that the cost of
  the sandboxes stays bounded.
- A start or a resume past the limit pauses the sandbox that has been idle
  longest.
- When both unpaused sandboxes run a turn, the start or the message gets
  `agent-sandbox-limit`, `failed-precondition` 400. Each row of its data is
  the summary of one of those branches with its running session, as the read
  routes give them, only for a branch that the caller can read. The rows come
  from the transaction that counted the sandboxes.
- The panel then says "Two branches are running turns in this workspace. Try
  again when a turn ends.". It lists one row for each of those branches that
  the reader can read: the branch, its start branch and its running session.
  The rows are not links.
- On a message to a paused branch, the refusal shows in the Agent tab by the
  [Write failure](./folio-chrome.md#compositions) rule, with the composer as
  the control: the rows, then the cause directly above the composer,
  announced as an alert, the composer, and Details with the request reference
  beneath it. The composer keeps the message, and its Send is named Try
  again, because the same send passes once a turn ends.
- Decision: the limit counts unpaused sandboxes and pauses the one idle
  longest, rather than counting paused sandboxes with a Stop sandbox control
  in the notice, or no limit, so that a start waits only while both
  sandboxes run a turn.
- Decision: the refusal has a code of its own with the readable branches as
  its data, rather than the branch names only, or one shared code with a
  cause.

## A Lost Sandbox

- When a branch's sandbox is lost, its place in the limit frees at once.
- The log says "The sandbox was lost. Edits that were not pushed are lost."
- The next message starts a new sandbox from the agent branch as pushed.
  When the agent branch was never pushed, the new sandbox starts from the
  newest commit of the start branch.
- Decision: the next message starts the new sandbox, as a message resumes a
  paused sandbox, rather than a Restart control or an automatic restart.

## Live Screens

- The stage shows the branch's live screens from the Mokly serve that
  `mokly connect` runs in the sandbox. A session host on the catalogue domain
  reaches that serve through the link, because the screens are user content.
- Only a reader with [member access](./agent-sessions.md#roles) gets the live
  screens.
- The live screens never wait for a push, because serve reads the files of
  the sandbox.
- Decision: the stage shows live serve, rather than a publication that each
  turn uploads, so that the screens change as Claude edits, with no commit
  and no build.
- [The live stage](./viewer-chrome-agent.md#the-live-stage) says what the
  stage shows while the sandbox starts and while it is paused.

## Git And GitHub

- In a turn, `git` and `gh` act with the GitHub token of that turn. Mokly
  makes it from the user token of the turn's starter, only for the repository
  of the branch, and revokes it when the turn ends, as
  [GitHub App requests](./github-app-requests.md#the-github-token-of-a-turn)
  says. The member's user token never enters the sandbox.
- Each commit of a turn names the turn's starter as its author, as
  [GitHub App requests](./github-app-requests.md#agent-branches) says.
- Outside a turn, `git` and `gh` get no GitHub access.
- The base instructions of a session say nothing about commits or pushes. So
  Claude commits and pushes when the member asks, or by its own default.
- Decision: the base instructions leave commits and pushes to Claude, rather
  than a push at the end of each turn, or a commit in each turn with a push
  on Open pull request, so that Claude follows its own default. The accepted
  cost: a lost sandbox loses the work since the last push, and a pull request
  carries only the pushed commits.

## The Mokly MCP Server

- The sandbox runs the Mokly MCP server for every agent process of the
  sandbox. The server lists the catalogue's entries, renders an entry to a
  picture, and reads serve's build errors, so that Claude checks its work
  before it ends a turn.
- `mokly connect` gives the server to its runner, so the turns that the API
  sends name no MCP server. Reason: `mokly connect` knows the port of serve,
  and the API does not.
- Decision: these three tools, rather than the same server with calls on the
  sessions too, or no MCP server.
