# Agent Sessions: Sandbox Screens And Tools

Status: The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) adds the base instructions and `git` and `gh` in a turn with the commit author, the [session screens milestone](../../../plans/agents-panel.md#milestone-12-session-screens) the live screens, and the [Mokly MCP server milestone](../../../plans/agents-panel.md#milestone-33-the-mokly-mcp-server) the build errors tool of the MCP server.

This is the sub-contract of [Agent sessions: branch sandboxes](./agent-sessions-sandbox.md)
for the live screens of a branch's sandbox, `git` and `gh` in it, and its
Mokly MCP server.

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
