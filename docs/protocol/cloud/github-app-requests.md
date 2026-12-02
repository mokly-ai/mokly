# GitHub App Requests

Status: The App mints no Contents write token, and Publish makes no commit and opens no pull request yet. The [Publish to the branch milestone](../../../plans/agents-panel.md#milestone-14-publish-to-the-branch) adds them.

This is the provider request sub-contract of [GitHub App](./github-app.md): the
requests to GitHub, the installation token cache, and the commits and pull
requests of Publish. [Agent sessions](./agent-sessions.md#publish) owns Publish
in the agents panel.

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
repository permission. The clone of an agent session uses a token of the same
form.

Primary exhaustion uses `X-RateLimit-Remaining: 0` and `X-RateLimit-Reset`.
Secondary 403/429 uses `Retry-After`; absent that header, wait at least 60
seconds. Permission 403 responses are distinguished from rate limits by the
documented response fields/headers, never string matching arbitrary errors.
Honor the later of reset and retry deadlines. Retry one explicit rate-limit
rejection when the delay is at most 60 seconds; otherwise return the typed
delay. Do not retry uncertain transport failures for create operations.
Durable handlers schedule their own bounded retries.

## Commits And Pull Requests

Publish sends the change of an [agent session](./agent-sessions.md) to its
branch through the GitHub API.

- Publish writes with a new installation token for the session's repository
  alone. No write token enters a sandbox.
- A commit names the App's bot as its author and names the member who
  published it.
- A commit never forces. Publish moves a branch only while its head is the
  commit that the session's change builds on. When the branch has moved,
  Publish refuses and changes nothing, and the panel offers to update the
  session.
- Before it writes, Publish reads the branch's rules. On the default branch,
  and on each branch that GitHub reports as protected, Publish opens a pull
  request from a new branch into that branch. On every other branch, it
  commits.
- When GitHub refuses a commit that the rules allowed, the panel offers a pull
  request in its place.
- After Publish opens a pull request, the session moves to the pull request's
  branch. A later Publish commits there and opens no second pull request.
- When the installation cannot write to the repository, Publish refuses and
  changes nothing. The panel links the installation's page on GitHub, where an
  owner of the account reviews the permission.

Decision: the App commits through the GitHub API, and no write token enters a
sandbox, so that the agent and its tools can never push. A pull request for
every change and a patch to download were not chosen.

Decision: Publish opens a pull request on the default branch and on each
protected branch, and commits on every other branch. It keeps the pull request
on the default branch that the [site](./site.md) promises, and it also works
when a protected branch has another name. A pull request on the default branch
alone, a commit on every branch, no sessions on the default branch, and a
choice at each Publish were not chosen.
