# GitHub App Requests

Status: No turn runs yet, so no turn gets a GitHub token or a commit author. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) adds the turns.

This is the provider request sub-contract of [GitHub App](./github-app.md): the
requests to GitHub, the installation token cache, and the GitHub access of
agent branches. [Agent sessions](./agent-sessions.md) owns the agent branches
and Open pull request in the agents panel.

## Provider Requests And Token Cache

Requests use `Accept: application/vnd.github+json`, a Mokly User-Agent and
`X-GitHub-Api-Version: 2022-11-28`. REST paths escape individual segments;
pagination requests 100 rows and follows a bounded page count without following
untrusted absolute URLs. Responses are bounded to 8 MiB and requests to 30 seconds.

RS256 App JWTs use the configured client ID as issuer, `iat = now - 60 seconds`
and `exp = now + 9 minutes`. An installation token is reused until 60 seconds
before the provider's `expires_at`, and concurrent misses never issue duplicate
tokens. Failed/expired tokens are never cached. Uninstall, suspension and
disconnect invalidate the cached token. A provider 401 invalidates it and
retries once with a fresh token. Each build attempt requires a new installation
token with `repository_ids: [repository ID]` and
`permissions: {contents: "read"}`. It bypasses the cache and shared refresh lock.
GitHub adds Metadata read implicitly. A build token requests no other
repository permission. The clone of a branch sandbox uses a token of the same
form.

Primary exhaustion uses `X-RateLimit-Remaining: 0` and `X-RateLimit-Reset`.
Secondary 403/429 uses `Retry-After`; absent that header, wait at least 60
seconds. Permission 403 responses are distinguished from rate limits by the
documented response fields/headers, never string matching arbitrary errors.
Honor the later of reset and retry deadlines. Retry one explicit rate-limit
rejection when the delay is at most 60 seconds; otherwise return the typed
delay. Do not retry uncertain transport failures for create operations.
Durable handlers schedule their own bounded retries.

## Agent Branches

Claude commits and pushes an [agent branch](./agent-sessions.md#agent-branches)
with `git` and `gh` in its branch sandbox.

- In a turn, `git` and `gh` act with the GitHub App user token of the turn's
  starter. The runner's Git credential helper asks the Git credential route
  of the [model gateway](./model-gateway.md#github-logins) for it with the
  turn token, as the agent-runner
  [GitHub credentials](https://github.com/Firna-AI/agent-runner/blob/30e0f6be998e4d3e049f0318bc14d904916dfee2/docs/credential-sidecar.md#github-credentials)
  say.
- The route answers the starter's user token only while the turn runs. It
  refuses an ended or an unknown turn.
- The route answers with the token that Mokly kept for the starter when the
  turn started.
- When a new sign-in or connection of the starter replaces the kept token
  during the turn, the turn's later Git requests get no token. The next turn
  uses the new token.
- A turn whose starter has no token that Mokly can use gets no GitHub token.
  So `git` and `gh` get no GitHub access in that turn.
- Outside a turn, `git` and `gh` get no GitHub access.
- [GitHub sign-in](./github-sign-in.md#web-flow) says which flows keep a
  member's user token.
- A user token reaches each repository where the App is installed and the
  member has access. It can push only where both the App and the member can
  write.
- The agent-runner
  [accepted risks](https://github.com/Firna-AI/agent-runner/blob/30e0f6be998e4d3e049f0318bc14d904916dfee2/docs/credential-sidecar.md#accepted-risks)
  apply: each process of the agent user in the sandbox can get the GitHub
  token of a running turn, and a copy works until GitHub expires it.
- Decision: Claude pushes with `git`, `gh` and the starter's own token,
  rather than commits that the App makes through the GitHub API with no write
  token in the sandbox, so that Claude uses its own Git tools and each push
  names the member who asked for it.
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
  [Agent sessions: routes](./agent-sessions-routes.md) gives its route, its
  answers and its refusals.
- The base is the start branch.
- When GitHub no longer has the start branch, and a pull request from the
  start branch merged in the linked repository, the base is the base of the
  newest such pull request. Mokly reads GitHub's closed pull requests whose
  head is the start branch to find it.
- Decision: such a start branch sends the new pull request to the base of its
  merged pull request, rather than a refusal, because GitHub moves an open
  pull request the same way (decision 1500 F).
- Mokly opens the pull request into one other base at most.
- When GitHub refuses the pull request and names neither the branch nor the
  base, Mokly reads the open pull requests from the agent branch into the
  base. Without one, Mokly reads GitHub's compare of the base with the agent
  branch.
- Mokly tells the causes of a refusal apart with GitHub's documented fields
  and these reads, never with GitHub's message text.
- Each read of Open pull request uses the member's user token, as the create
  does.
- The pull request is ready for review, not a draft. It has no body.
- Its title is the title of the branch's first session. Until that session
  has a title, the title is the first line of text in the session's first
  message. Mokly cuts the title to 256 characters, GitHub's limit of a title.
- Mokly gets the member's user token from the
  [model gateway](./model-gateway.md#github-logins), as the agent-runner
  [GitHub credentials](https://github.com/Firna-AI/agent-runner/blob/30e0f6be998e4d3e049f0318bc14d904916dfee2/docs/credential-sidecar.md#github-credentials)
  say for a request of the backend outside a turn. The gateway refreshes the
  token under the same rotation as the Git requests of a turn.
- Decision: the token comes through the gateway, rather than through a
  refresh of Mokly's own. Reason: GitHub spends a refresh token at its first
  use, so a second refresh path can lose the member's kept token.
- Mokly stores the new pull request, or the open pull request that it found,
  from GitHub's answer, so the branch read shows it at once. GitHub's later `pull_request` event refreshes the same
  record.
- The branch read gives the branch's pull request, also one that Claude
  opened with `gh`, as [Open pull request](./agent-sessions.md#open-pull-request)
  says.
