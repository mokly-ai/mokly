# Agent Sessions: Routes

This is the routes sub-contract of [Agent sessions](./agent-sessions.md),
which owns the agent branches, the sessions, the roles and the turns. This
page owns the REST routes of agent branches, their sessions and their start
branches.

Every route of this page follows [REST transport](./rest-transport.md) for
bodies, cursors, CSRF, cache headers and error envelopes. Every route needs
[member access](./agent-sessions.md#roles). Without it, the route answers
`not-found`.

- `POST /v1/projects/{projectId}/agent-branches` starts an agent branch. It
  takes the start branch and the first message, as `startBranch` and
  `message`, and an optional proposed name. In one transaction, it makes the
  agent branch, its first session with the agent `claude`, and the message,
  and it starts the branch's [sandbox](./agent-sessions-sandbox.md#start).
  It answers 201 with the branch and the session, as `branch` and `session`.
- `POST /v1/projects/{projectId}/agent-branches/{branchId}/sessions` adds a
  session to an agent branch. It takes the first message, as `message`, and
  it answers 201 with the session.
- The first message of a new session, and each later message, resumes the
  branch's paused sandbox. For a branch with no sandbox, such as after a
  loss, it starts a new one. A sandbox that starts or runs stays as it is, as
  [Pause And Resume](./agent-sessions-sandbox.md#pause-and-resume) and
  [A Lost Sandbox](./agent-sessions-sandbox-ends.md#a-lost-sandbox) say.
- Both starts check, in this order: a signed-in reader, CSRF, the body, member
  access, the role, the Free rule, the reader's GitHub account, the project's
  repository, the [pool](./agent-usage.md#the-minutes-refusal), and the
  [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) when the start
  starts or resumes a sandbox. A start needs an effective project role of
  `admin` or `member`, so a reviewer gets `permission-denied`. A private
  project on Free gets `plan-required`, as builds do. A reader with no
  connected GitHub account gets `permission-denied`. A project that fails the
  [repository access rule](./github-app.md#repository-access) also gets
  `permission-denied`. A start past the limit gets `agent-sandbox-limit`.
- Decision: such a project gets `permission-denied`, rather than
  `builds-unavailable` or a reason of its own, because the panel never offers
  that start (decision 152 A).
- Without the branch sandbox settings, both starts and the message route
  answer `operation-unavailable` before they check the reader, CSRF or the
  body, and `GET /v1/configuration` gives `branchSandboxes: false`, as
  [Configuration Answer](./rest-api-surface.md#configuration-answer) says.
- Decision: such a deployment refuses these routes at the operation gate,
  rather than with a reason of their own, as builds have
  `builds-unavailable`, because no sandbox can start there and the
  configuration answer lets the app leave out the start.
- The agent branch start and the build commands use the same branch name
  rule. It is Git's branch name rule, as `git check-ref-format --branch`
  checks it, with a limit of 255 UTF-8 bytes. So a name must have 1 to 255
  UTF-8 bytes. It cannot start with `-` or be `HEAD`. The rule forbids `..`,
  `@{`, spaces, ASCII control characters, and the characters `~`, `^`, `:`,
  `?`, `*`, `[`, and `\`. Slash-separated parts must contain at least one
  character. They cannot start with `.` or end with `.lock`. The whole name
  cannot end with `.`. The start route returns `validation-failed` for a start
  branch outside this rule. The API does not check that the start branch exists, as
  [Start](./agent-sessions-sandbox.md#start) says.
- [Agent sessions: names and tabs](./agent-sessions-names-and-tabs.md#routes)
  owns the route of the proposed name, the routes that hide and show a tab,
  the proposed name of a start, and the `hidden` field of each session.
- `GET /v1/projects/{projectId}/start-branches` lists the branches that the
  Start from list of the
  [New branch dialog](./viewer-chrome-agent.md#new-branch) offers.
- The list gives the default branch of the project's linked repository first.
  Then come the other branches of that repository that the API observed and
  that GitHub did not delete, newest commit first, then by name. The branches
  with no commit date come after them, by name.
- Each row gives the branch's `name`, and `default`, which says whether it is
  the default branch. Its `committedAt` gives the committer date of the
  branch's head commit. The API keeps that date from its last read of the
  branch on GitHub, at a push, a build request or a setup build.
- `committedAt` is null when the API has no date for the branch, such as for
  a default branch that the API never saw.
- An optional `search` keeps the names that contain its text, ignoring case.
  `search` holds 1 to 2048 UTF-8 bytes after one URL decode, with no control
  characters. Another value gets `validation-failed`.
- A project with no linked repository gets an empty page.
- `GET /v1/projects/{projectId}/agent-branches/{branchId}` reads an agent
  branch.
- The branch read gives `onGitHub`, which says whether the branch is
  [on GitHub](./agent-sessions.md#open-pull-request).
- The branch read gives the branch's pull request as `pullRequest`, or null.
  [Open pull request](./agent-sessions.md#open-pull-request) says which pull
  request it gives.
- `pullRequest` holds `number`, `state` and `url`. `state` is `open`, `closed`
  or `merged`. `url` links to the pull request on GitHub.
- The branch read gives the branch's sandbox as `sandbox`, with its `state`,
  its setup `step` and its `link`, as [States](./agent-sessions-sandbox.md#states)
  defines them. `step` is null outside the setup steps of a start. `link`
  holds `id`, `online` and `serve`, or is null while the sandbox has no link.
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
    [compare](./github-app-requests.md#open-pull-request) gives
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
  [agent logins](./agent-logins.md#where-logins-live), the pull request route
  answers `operation-unavailable`, as
  [REST API surface](./rest-api-surface.md#implemented-surface) says for every
  GitHub operation.
- `POST /v1/projects/{projectId}/agent-branches/{branchId}/reader` reports
  that a reader shows the branch, and it answers 204. It takes no body.
- The reader route checks, in this order: a signed-in reader, CSRF, the empty
  body, member access, and the branch. Any role may report, so a reviewer
  can. An unknown branch gets `not-found`.
- While the branch's sandbox starts or runs, the route records the time of
  the report for the idle pause of
  [Pause And Resume](./agent-sessions-sandbox.md#pause-and-resume). On a
  paused or lost sandbox, the report changes nothing. It never starts or
  resumes a sandbox, and the branch sandbox settings do not gate it.
- `GET /v1/projects/{projectId}/agent-sessions?branch={name}` lists the
  sessions of the agent branch of that name, newest first. Any other branch
  name gets an empty page.
- `GET /v1/projects/{projectId}/agent-sessions/{sessionId}` reads one
  session, and `GET .../agent-sessions/{sessionId}/events` reads its events
  by sequence, from a given sequence number.
- The events read gives each `sandbox` event with no actor, and with the
  `cause` of the sandbox's end, one of the causes of
  [Log Lines](./agent-sessions-sandbox-ends.md#log-lines).
- `POST .../agent-sessions/{sessionId}/messages` sends a message, and
  `POST .../agent-sessions/{sessionId}/stop` stops the running turn. Both
  need the signed-in starter and CSRF. Another reader gets
  `permission-denied`. A message also checks the pool after the starter, and
  then the [limit of two](./agent-sessions-sandbox.md#the-limit-of-two) when
  it resumes or starts the branch's sandbox. Past the limit, it gets
  `agent-sandbox-limit`.
- The text of every message, the first message of a start included, must not
  be blank. Text that is empty or only white space gets `validation-failed`.
  The 16 KiB body limit of REST transport is the only size rule.
- Decision: blank text is refused and the body limit is the one size rule,
  rather than accepting blank text, a 16,000-character limit beside the body
  limit, or a larger body limit for these routes.

## Screen Grants

- `POST /v1/projects/{projectId}/agent-branches/{branchId}/screen-grants`
  gives a grant for the live screens of the branch. It takes no body.
- The screen grant route checks, in this order: a signed-in reader, CSRF, the
  empty body, member access, and the branch. Without member access, and for an
  unknown branch, it answers `not-found`.
- Any role may ask, so a reviewer can. The branch sandbox settings do not gate
  the route.
- The route answers 201 with `grant`, `exchangeUrl` and `screensUrl`. `grant`
  works once, within 60 seconds. `exchangeUrl` is `/_access` on the
  [session host](./catalogue-session-host.md) of the branch. `screensUrl` is
  the root of that session host.
- The API stores only the SHA-256 of the grant, with the branch, the user and
  the expiry.
