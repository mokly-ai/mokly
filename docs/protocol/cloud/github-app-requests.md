# GitHub App Requests

This page holds what a member sees of the GitHub access of agent branches: the
author of each commit, and the pull request that **Open pull request** opens.
The provider requests, the installation token cache and the GitHub token of a
turn are in GitHub App requests: server
(`docs/protocol/cloud/github-app-requests-server.md`).
[Agent sessions](./agent-sessions.md) owns the agent branches
and Open pull request in the agents panel.

## Agent Branches

The agent commits and pushes an [agent branch](./agent-sessions.md#agent-branches)
with `git` and `gh` in its branch sandbox.

- The author and the committer of each commit of a turn is the turn's
  starter: the display name of the starter's GitHub account without its outer
  white space, and the account's GitHub no-reply address,
  `{id}+{login}@users.noreply.github.com`.
- The login replaces a display name that is missing or that Git cannot use.
  Git cannot use a name made only of white space and the characters `.` `,`
  `:` `;` `<` `>` `"` `\` `'`. Git also cannot use a name with a control
  character.
- Mokly takes the display name and the login from the starter's newest
  GitHub sign-in, connection or installation.
- Decision: the turn's starter as the author, rather than the App's bot,
  because the commits then name the same person as the push and the pull
  request.

### Open Pull Request

- **Open pull request** opens a pull request from the agent branch into its
  base, with the GitHub App user token of the member who presses it.
  [Agent sessions: the pull request route](./agent-sessions-pull-request-route.md)
  gives its route, its answers and its refusals.
- The base is the start branch.
- When GitHub no longer has the start branch, and a pull request from the
  start branch merged in the linked repository, the base is the base of the
  newest such pull request.
- Decision: such a start branch sends the new pull request to the base of its
  merged pull request, rather than a refusal, because GitHub moves an open
  pull request the same way (decision 1500 F).
- Mokly opens the pull request into one other base at most.
- The pull request is ready for review, not a draft. It has no body.
- Its title is the title of the branch's first session. Until that session
  has a title, the title is the first line of text in the session's first
  message. Mokly cuts the title to 256 characters, GitHub's limit of a title.
- The branch read gives the branch's pull request, also one that the agent
  opened with `gh`, as [Open pull request](./agent-sessions-pull-request-route.md#open-pull-request)
  says.
