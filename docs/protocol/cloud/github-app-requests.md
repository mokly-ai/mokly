# GitHub App Requests

Status: No turn runs yet, so no turn gets a GitHub token or a commit author, and Mokly opens no pull request of an agent branch yet. The [turns milestone](../../../plans/agents-panel.md#milestone-11-turns) adds the turns, and the [Open pull request milestone](../../../plans/agents-panel.md#milestone-34-open-pull-request) adds the pull request.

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
  [GitHub credentials](https://github.com/Firna-AI/agent-runner/blob/d0ea2631781f811a6d53f8d9af26a89a3a73d5b9/docs/credential-sidecar.md#github-credentials)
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
- [GitHub sign-in](./github-sign-in.md#web-flow) keeps the user token of each
  member, encrypted.
- A user token reaches each repository where the App is installed and the
  member has access. It can push only where both the App and the member can
  write.
- The agent-runner
  [accepted risks](https://github.com/Firna-AI/agent-runner/blob/d0ea2631781f811a6d53f8d9af26a89a3a73d5b9/docs/credential-sidecar.md#accepted-risks)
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
  start branch, with the GitHub App user token of the member who presses it.
- The pull request is ready for review, not a draft. Its title is the title
  of the branch's first session.
- The read of the agent branch carries the number and the state of the
  branch's open pull request, also of one that Claude opened with `gh`.
