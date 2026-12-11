# Agent Sessions: Sandbox Screens And Tools

Status: The follow-up item [Restart commit count falls after a push](../../../plans/follow-ups/restart-commit-count-falls-after-push.md) adds the count after a push, and the base of `gh`, in a new sandbox whose start branch is gone. In a turn with no GitHub token, `git` can still use a credential helper saved in the sandbox, until [the saved Git helper item](../../../plans/follow-ups/turn-without-grant-keeps-saved-git-helpers.md) clears it. `gh auth status` and `gh auth token --user` still read a saved `gh` login, until [the saved `gh` login item](../../../plans/follow-ups/wrapped-gh-still-reads-saved-logins.md) hides it.

This is the sub-contract of [Agent sessions: branch sandboxes](./agent-sessions-sandbox.md)
for the live screens of a branch's sandbox, `git` and `gh` in it, and its
Mokly MCP server.

## Live Screens

- The stage shows the branch's live screens from the Mokly serve that
  `mokly connect` runs in the sandbox. A
  [session host](./catalogue-session-host.md) on the catalogue domain reaches
  that serve through the link, because the screens are user content.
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
- The [base instructions](./agent-sessions-turns.md#instructions-and-commits)
  of a session say nothing about commits, pushes or pull requests.
- The checkout sets the start branch as the base of the agent branch for `gh`.
  So a pull request that Claude opens with `gh` targets the start branch by
  default.
- The checkout keeps no remote branch other than the start branch. A new
  sandbox after a loss sets the same base.
- The branch line counts the commits of the agent branch that its start branch
  lacks, from the runner's changes report. A push does not lower the count.
- Reason: the runner counts the commits that no remote branch holds, and a
  push from such a checkout makes no remote branch of the agent branch.
- The accepted cost: a fetch of the agent branch into a remote branch lowers
  the count until the next sandbox. A new sandbox whose start branch is gone
  counts only the commits since its start.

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
