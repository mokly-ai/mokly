# Agent Sessions: The Pull Request Route

This is the pull request sub-contract of
[Agent sessions](./agent-sessions.md) and of
[Agent sessions: routes](./agent-sessions-routes.md), which owns the other
routes of agent branches. This page owns Open pull request, and the route that opens the pull request
of an agent branch, with its checks, its answers and its refusals.

The route follows [REST transport](./rest-transport.md) for bodies, CSRF,
cache headers and error envelopes. It needs
[member access](./agent-sessions.md#roles). Without it, the route answers
`not-found`.

- `POST /v1/projects/{projectId}/agent-branches/{branchId}/pull-request` opens
  the branch's pull request, as
  [GitHub App requests](./github-app-requests.md#open-pull-request) says. It
  takes no body.
- The pull request route answers 201 with a new pull request, in the shape of
  `pullRequest`.
- When the branch already has an open pull request into the base, the route
  answers 200 with that pull request. Claude can have opened it with `gh`.
- Decision: a press that finds the open pull request answers it, rather than a
  refusal. A double press, or a pull request that Claude opened, then gives
  the member the pull request (decision 1500 F).
- The pull request route checks, in this order: a signed-in reader, CSRF, the
  empty body, member access, the role that a start needs, the branch, the
  [repository access rule](./github-app.md#repository-access), and a GitHub
  token of the reader that Mokly can use. Then GitHub decides.
- A project that fails the repository access rule gets `permission-denied`.
- The pull request route returns these reasons after its checks:
  - `github-sign-in-required` when Mokly holds no GitHub token of the reader
    that it can use, or GitHub refuses that token.
  - `permission-denied` when GitHub answers HTTP 403 to any of its requests,
    or HTTP 404 to the create or to a read of pull requests. A GitHub 404 to the
    compare (`docs/protocol/cloud/github-app-requests-server.md#open-pull-request`) gives
    `internal-error`. GitHub answers that 404 when the branch and its base
    share no history, after the earlier requests reached the repository.
  - `pull-request-no-commits` when GitHub does not have the agent branch, or
    the agent branch has no commit that its base lacks.
  - `start-branch-missing` when GitHub no longer has the start branch, and no
    merged pull request of the start branch gives a
    [base](./github-app-requests.md#open-pull-request).
- Decision: a GitHub 404 to the create or to a read of pull requests gives
  `permission-denied`, rather than `not-found` or a reason of its own. The
  route answers `not-found` for an unknown agent branch, so `not-found` would
  tell the client that the branch is gone. The panel offers the press to no
  reviewer and to no project that fails the repository access rule. At this
  route, `permission-denied` then means that GitHub refused the member
  (decision 1500 F).
- Decision: `github-sign-in-required`, `pull-request-no-commits` and
  `start-branch-missing` each ask the member for one action. Each has a reason
  of its own, rather than one reason with a cause, or a reason that the API
  already has. The panel then tells the member the next step, and
  `internal-error` would say that Mokly failed (decision 1500 F).
- The pull request route does not check the Free rule or the pool, because a
  pull request uses no sandbox time and no credits.
- Without the GitHub configuration or the key that seals
  [agent logins](./agent-logins.md#routes), the pull request route
  answers `operation-unavailable`, as
  [REST API surface](./rest-api-surface.md#implemented-surface) says for every
  GitHub operation.

## Open Pull Request

- An agent branch is on GitHub from the time that Mokly made it there for a
  [thread](./threads.md#create), or while the newest push that Mokly stored
  for its name left a commit on the branch. Only the pushes to the project's
  linked repository count. A push that deletes the branch ends this state.
- Once the agent branch is on GitHub and has a commit that its start branch
  lacks, the branch line of the Agent tab offers
  **Open pull request**, while the API can use the reader's GitHub token.
  Each member who can add a session to the branch can press it.
- Open pull request opens the agent branch's pull request into its base, as
  [GitHub App requests](./github-app-requests.md#open-pull-request) says.
- The start branch is the base, because the New thread box offers no other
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
