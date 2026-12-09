# Agent Sessions: Branch Sandboxes

Status: The [sessions on the link milestone](../../../plans/agents-panel.md#milestone-10-sessions-on-the-link) adds the agent sessions on the sandbox's link, the [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) the base instructions and `git` and `gh` in a turn with the commit author, the [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) the live screens, the [Mokly MCP server milestone](../../../plans/agents-panel.md#milestone-33-the-mokly-mcp-server) the MCP server, and the [agents panel milestone](../../../plans/agents-panel.md#milestone-13-agents-panel) the panel's limit refusal.

This is the sandbox sub-contract of [Agent sessions](./agent-sessions.md): the
Mokly sandbox of each agent branch, and the runner and the link in it.
[Viewer chrome: agents panel](./viewer-chrome-agent.md#the-live-stage) owns
what the stage and the pill show of it, and
[GitHub App requests](./github-app-requests.md#agent-branches) owns the
GitHub token of a turn and the commit author.

## What The Sandbox Runs

- Each agent branch has one Mokly sandbox. The sandbox holds the repository
  on the agent branch, `git`, `gh`, the Mokly MCP server, `mokly connect` with
  the runner and Mokly serve, and Claude.
- Every session of the branch runs in that one sandbox, so the sessions of a
  branch share its files, its serve and its MCP server.
- The sessions of several members share the sandbox of their branch. While a
  turn runs, code of another session in the same sandbox can use the turn
  token and the GitHub token of that turn.
- Decision: one shared sandbox for each branch, rather than one member for
  each sandbox or one sandbox for each member, so that a branch stays shared
  work.
- The sandbox's template pins the versions of the Mokly CLI, `claude`, `git`,
  `gh` and Node. The runner never updates itself. Reason: a template rebuild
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

## States

- A branch's sandbox is `starting`, `running`, `paused` or `lost`. A branch
  with no sandbox that has not ended counts as `lost`.
- `starting` lasts from a start or a resume until the provider work is done
  and the sandbox's link is online, so that the first turn can wait for
  `running`. While a start clones, starts `connect` or installs, the branch
  read names the step: `cloning`, `starting-screens` or `installing`.

## Start

- The first message of an agent branch starts its sandbox. The sandbox clones
  the start branch at its newest commit, and it makes the agent branch there.
- The start applies the
  [repository access rule](./github-app.md#repository-access) again at the
  clone, and it takes the installation of its clone from the rule. When the
  rule fails, the start fails with the rule's cause: `no-repository`,
  `repository-not-selected`, `installation-missing`,
  `installation-suspended`, `installation-disconnected` or
  `installation-elsewhere`. The new sandbox of a lost branch does the same.
- The clone uses a Contents read token of that one repository, as a build
  does. Reason: an installation token, because no turn runs yet, and the Git
  credential route answers only while a turn runs, as
  [The GitHub Token Of A Turn](./github-app-requests.md#the-github-token-of-a-turn)
  says.
- When the start branch no longer exists, the start fails with
  `start-branch-missing`. When GitHub refuses the token or the clone fails in
  another way, it fails with `clone-failed`. Decision: the clone step fails,
  rather than a refusal of the start by the API, because the Start from list
  offers only branches that exist, so the case is rare.
- Right after the clone, before any code of the branch runs, the sandbox
  starts `mokly connect` with a one-use code, from a folder outside the work
  tree, with an absolute configuration path, with a `PATH` of system folders
  only, and with no `LD_` or `DYLD_` variable. `mokly connect` starts Mokly
  serve. Reason: no code of the branch can then change what `connect` runs.
- The sandbox then installs the dependencies in the lockfile order of the
  cloud builds, with a 10-minute limit. A failed or late install does not fail
  the start, because serve runs from the bundled CLI and Claude can install
  again.
- The start is done when the sandbox's link is online. When the link is not
  online 3 minutes after the install, the start fails with `start-failed`. A
  provider failure that three attempts do not overcome fails it with
  `start-failed` too.
- A failed start ends the sandbox, as a lost one ends, with the line of its
  cause. A sandbox that pauses while it starts goes on from its step when it
  resumes.
- While the sandbox starts, the Agent tab's log names its steps, as
  [The Agent tab](./viewer-chrome-agent.md#the-agent-tab) says.

## Pause And Resume

- A running sandbox pauses 10 minutes after the latest of its start or
  resume, the newest event of a session of the branch, the end of the newest
  turn of the branch, and the newest report of a reader that shows the branch,
  unless a turn of the branch runs. A check each minute pauses each such
  sandbox. The app reports a reader as
  [Agent sessions: routes](./agent-sessions-routes.md) says.
- The next message resumes a paused sandbox. Opening the branch does not
  resume it.
- Decision: only a message resumes the sandbox, rather than the opening of
  the branch too, so that a reader who only looks never pauses another
  member's sandbox at the limit of two.
- A resume is done when the sandbox's link is online again. When the provider
  no longer has the sandbox, or its link is not online 3 minutes after the
  provider resumed it, the sandbox is lost.
- The provider pauses a sandbox on its own 15 minutes after its last renewal.
  The API renews it every 5 minutes while the sandbox runs. Reason: when every
  API replica stops, each sandbox pauses within 15 minutes, so no sandbox runs
  unwatched.
- When the workspace gets no new sandbox time, each of its sandboxes that
  starts or runs pauses at once, also while a turn runs or a reader shows the
  branch, as [Agent usage](./agent-usage.md#spent-pools) says. Until sandbox
  time comes back, a message resumes or starts no sandbox, and it gets the
  [minutes refusal](./agent-usage.md#the-minutes-refusal).
- Paused time uses no session minutes, as
  [Agent usage](./agent-usage.md#the-meter) says.

## The Limit Of Two

- A workspace runs at most two unpaused branch sandboxes, so that the cost of
  the sandboxes stays bounded.
- A sandbox is busy while it starts or a turn of its branch runs. Decision: a
  starting sandbox is busy, rather than idle, because the message that
  started it waits to join the first turn.
- A start or a resume past the limit pauses the sandbox that is not busy and
  has been idle longest. With equal idle times, the older sandbox pauses.
- When both other unpaused sandboxes are busy, the start or the message gets
  `agent-sandbox-limit`, `failed-precondition` 400, and nothing changes. Its
  `branches` hold one `{branch, session}` row for each busy branch of a
  project where the caller has member access, oldest branch first, as the
  read routes give them. `session` runs the turn, or its message started the
  sandbox. The rows come from the transaction that counted the sandboxes.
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
  sandboxes are busy.
- Decision: the refusal has a code of its own with the readable branches as
  its data, rather than the branch names only, or one shared code with a
  cause.

## A Lost Sandbox

- A running sandbox is lost when its link stays offline for 5 minutes and the
  provider reports no paused sandbox, or when the provider no longer has it.
  A sandbox that the provider paused on its own becomes `paused`. Reason: a
  reconnect after a deploy or a resume takes at most about 90 seconds, as the
  [delays of the link](../mokly-connect-link.md#the-socket) say.
- When a branch's sandbox is lost, its place in the limit frees at once, its
  session minutes stop, each session of the branch gets the line of `lost`,
  and Mokly destroys the provider sandbox.
- The next message starts a new sandbox from the agent branch as pushed.
  When the agent branch was never pushed, the new sandbox starts from the
  newest commit of the start branch.
- Decision: the next message starts the new sandbox, as a message resumes a
  paused sandbox, rather than a Restart control or an automatic restart.

## Log Lines

When a branch's sandbox ends, each session of the branch gets one `sandbox`
event with the cause of the end. The event has no actor. The log shows the
line of its cause. The start steps leave no line, because the branch read
gives them while they run.

| Cause                       | Line                                                                                                        |
| --------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `lost`                      | "The sandbox was lost. Edits that were not pushed are lost."                                                |
| `start-branch-missing`      | "The start branch is no longer on GitHub. Restore it, then send a message."                                 |
| `clone-failed`              | "The sandbox couldn’t clone the branch. Send a message to try again."                                       |
| `start-failed`              | "The sandbox didn’t start. Send a message to try again."                                                    |
| `no-repository`             | "This project has no GitHub repository. Connect one, then send a message."                                  |
| `repository-not-selected`   | "The Mokly app can no longer read this repository. Allow it on GitHub, then send a message."                |
| `installation-missing`      | "The Mokly app isn’t installed for this repository. Install it, then send a message."                       |
| `installation-suspended`    | "This repository’s GitHub account is suspended. Resume it on GitHub, then send a message."                  |
| `installation-disconnected` | "This repository’s GitHub account isn’t connected to Mokly. Connect it, then send a message."               |
| `installation-elsewhere`    | "This repository’s GitHub account is connected to another workspace. Connect it here, then send a message." |

Decision: every session of the branch gets the line, rather than only the
session whose message started the sandbox, because the sessions share the
sandbox and a reader of any of them must see why it stopped.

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
  sandbox. The server lists the catalogue's entries, renders a screen to a
  picture, and reads serve's build errors, so that Claude checks its work
  before it ends a turn.
- `mokly connect` gives the server to its runner, so the turns that the API
  sends name no MCP server. Reason: `mokly connect` knows the port of serve,
  and the API does not.
- Decision: these three tools, rather than the same server with calls on the
  sessions too, or no MCP server.
