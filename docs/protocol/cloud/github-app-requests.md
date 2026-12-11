# GitHub App Requests

Status: In a turn with no GitHub token, `git` can still use a credential helper saved in the sandbox, until [the saved Git helper item](../../../plans/follow-ups/turn-without-grant-keeps-saved-git-helpers.md) clears it. `gh auth status` and `gh auth token --user` still read a saved `gh` login, until [the saved `gh` login item](../../../plans/follow-ups/wrapped-gh-still-reads-saved-logins.md) hides it.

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

- In a turn, `git` and `gh` act with the GitHub token of that turn, as
  [The GitHub Token Of A Turn](#the-github-token-of-a-turn) says. Outside a
  turn, `git` and `gh` get no GitHub access.
- Decision: Claude pushes with `git`, `gh` and a token that acts as the
  turn's starter, rather than commits that the App makes through the GitHub
  API with no write token in the sandbox, so that Claude uses its own Git
  tools and each push names the member who asked for it.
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

### The GitHub Token Of A Turn

- Each turn gets a GitHub token of its own. GitHub makes it from the GitHub
  App user token of the turn's starter, at Mokly's request with the client ID
  and the client secret of the App.
- The token covers only the repository of the agent branch. Its permissions
  are Contents write, Pull requests write and Metadata read, and no others.
- The token can push only where both the App and the member can write.
- The member's user token never enters a sandbox.
- The runner's Git credential helper asks Mokly's Git credential route for
  the token with the turn token, as the agent-runner
  [GitHub credentials](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/credential-sidecar.md#github-credentials)
  say for the helper. The route is Mokly's own, not the Git route of the
  [model gateway](./model-gateway.md#github-logins).
- The route answers only while the turn runs. It takes the request and gives
  the answer bodies in the forms of the agent-runner
  [GitHub credentials](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/credential-sidecar.md#github-credentials).
  Mokly's rules give the conditions of its answers:
  - 200 with the token and `Cache-Control: no-store`.
  - 204 when the turn's starter has no user token that Mokly can use. A new
    sign-in or connection that replaced the kept user token also gives 204.
  - 401 `turn_token_invalid` for an unknown, revoked, ended or expired turn.
  - 403 `login_unavailable` when Mokly makes no token or answers no token.
- The Mokly credits of the turn do not change these answers. Decision: a
  turn whose Mokly credits are spent gets the answers of any running turn,
  rather than the gateway's 403 `request_refused`, because a GitHub token
  spends no Mokly credits. The turn's next model request stops the turn, as
  [Model gateway: Metering](./model-gateway.md#metering) says, and the work
  that the credits paid for can still reach GitHub.
- Mokly makes the token at the turn's first Git request, and it answers the
  same token to the later requests of the turn.
- A later request gets a new token when the kept token can stop working:
  after a refresh of the starter's user token, or shortly before the kept
  token's expiry. Mokly revokes the token that the new token replaces.
- When Mokly can no longer open the turn's kept token, a later Git request
  gets a new token. The old token then works until an API replica that holds
  its key revokes it, or until its own expiry at GitHub.
- Mokly makes each token of a turn from the user token that it kept for the
  starter when the turn started, or from a refresh of that user token.
- When a new sign-in or connection of the starter replaces the kept user
  token during the turn, the turn's later Git requests get no token. The next
  turn uses the new user token.
- A turn whose starter has no user token that Mokly can use gets no GitHub
  token. So `git` and `gh` get no GitHub access in that turn.
- When the project fails the
  [repository access rule](./github-app.md#repository-access), the turn's Git
  request gets no token, and Mokly revokes the token that the turn kept. When
  GitHub refuses to make the token, the request also gets no token. Mokly
  never answers the user token instead.
- Work outside the repository of the branch, such as a private Git
  dependency from another repository, gets no access through the token of
  the turn.
- GitHub cannot scope a token to one branch. So during the turn, a copy of
  the token can push to each branch of the repository that the member can
  push to. Branch protection of the default branch is the guard against a
  push to it.
- When the turn ends, Mokly revokes each GitHub token of the turn. A turn
  ends by the runner's revoke of its turn token, by the end of the turn, or
  by the expiry of its turn token.
- Mokly also revokes each GitHub token of a turn whose project or workspace
  is deleted. The deletion does not wait for the revoke.
- Mokly retries a failed revoke and logs each failure. A token whose revoke
  keeps failing then works until its own expiry at GitHub.
- [GitHub sign-in](./github-sign-in.md#web-flow) says which flows keep a
  member's user token.
- The agent-runner
  [accepted risks](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/credential-sidecar.md#accepted-risks)
  apply in this form: each process of the agent user in the sandbox can get
  the GitHub token of a running turn. A copy works in the repository of the
  branch until the turn ends, or until GitHub expires it after a failed
  revoke. The sessions of a branch share its sandbox, as
  [Branch sandboxes](./agent-sessions-sandbox.md#what-the-sandbox-runs) says.
- Decision: a token for each turn, scoped to the repository of the branch,
  rather than the member's user token with its 8-hour life, a refresh of the
  user token at turn end, or a proxy that keeps every GitHub token out of the
  sandbox. Reason: a copy then works
  only in the repository of the branch and only until its turn ends, and the
  member's other turns keep their own tokens.

### Open Pull Request

- **Open pull request** opens a pull request from the agent branch into its
  base, with the GitHub App user token of the member who presses it.
  [Agent sessions: the pull request route](./agent-sessions-pull-request-route.md)
  gives its route, its answers and its refusals.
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
  [GitHub credentials](https://github.com/Firna-AI/agent-runner/blob/ee58a2d042b150a5a563afc177205a4cb9d68d62/docs/credential-sidecar.md#github-credentials)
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
