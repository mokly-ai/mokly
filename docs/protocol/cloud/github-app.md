# GitHub App

Status: Config path detection does not read the repository tree yet. The [GitHub tree read milestone](../../../plans/config-path-detection.md#milestone-3-github-tree-read) builds it.

The GitHub App gives Mokly Cloud sign-in identity, installation linking,
repository state, webhooks and check runs. The [architecture](../../architecture/cloud.md)
places the provider and delivery components. [Changes check](./changes-check.md)
consumes the check-run and repository-state contracts below.

## Registration And Permissions

Register one App per deployment. Repository permissions are Checks **write**,
Contents **read**, Metadata **read**, and Pull requests **write**. Organization
Members **read** verifies that the connecting user administers the GitHub
organization. Account Email addresses **read** supplies verified primary email
for [sign-in](./github-sign-in.md). Subscribe to `installation`,
`installation_repositories`, `repository`, `pull_request`, `push`, `check_suite`,
`check_run`. Repository events use the existing Metadata read permission.
Reviews and review comments are provider operations only; no product feature
uses them.

Set the user callback to `<app-origin>/auth/github/callback`, setup URL to
`<app-origin>/auth/github/install`, and webhook URL to
`<api-origin>/v1/github/webhooks`. `/install` is the signed-in screen that
starts installation; it is not a provider return. The landing behavior is
defined in [Authentication callbacks](./auth-callbacks.md).
Enable Redirect on update in the App registration. Configure on GitHub then
returns the reader to the setup URL.
Use a strong independent webhook secret, a generated RSA private key, and the
App's client ID, client secret, numeric App ID and slug. User-token expiry is
enabled. Disable authorization during installation: setup completes with an
explicit authorization step so installation state and PKCE stay bound.

Configuration uses `MKC_GITHUB_APP_ID`, `MKC_GITHUB_CLIENT_ID`,
`MKC_GITHUB_CLIENT_SECRET`, `MKC_GITHUB_APP_SLUG`, `MKC_GITHUB_PRIVATE_KEY`
(PEM text) and `MKC_GITHUB_WEBHOOK_SECRET`. Either all are supplied or none;
partial configuration fails startup. Without them GitHub operations return
`operation-unavailable`. Credentials are never logged or serialized as resource
DTOs. HTTP base URLs are fixed to GitHub in production. Under
`MKC_ENV=development` only, `MKC_GITHUB_API_ORIGIN` and `MKC_GITHUB_WEB_ORIGIN`
point the API and OAuth transports and the authorize and install URLs at a
loopback origin. Both must be set together, and any other environment refuses
them at startup. Deployment's `github.enabled` switch supplies all six settings
or none; the [environment inventory](../../ops/environment.md) records
each environment's state.

## Installation And Authorization

1. A signed-in workspace owner/admin visits `/install` and sends
   `POST /v1/github/installations` with `workspaceId`, optional `returnTo` and
   optional positive `installationId`.
   Origin and session CSRF are required. Store a ten-minute, one-use flow bound
   to the user and session. Without `installationId`, return the App installation
   URL, state and PKCE verifier. With `installationId`, record the candidate at
   flow start and return the OAuth authorization URL, state and verifier. The
   browser stores the first path as `install-setup` and the candidate path as
   `install-authorize`. Admission, owner/admin access, session binding and expiry
   apply to both paths. A suspended binding does not prevent flow start.
2. A normal GitHub setup redirects to `/auth/github/install` with
   `installation_id`, `state` and advisory `setup_action`. The app sends the
   first two and its verifier to `POST /v1/github/installations/callback` using
   the same session and CSRF. The response supplies the OAuth authorization URL
   and the landing follows it in the same window. A stateless arrival has
   `installation_id` without `state` and without `setup_action=request`; it replaces its address with
   `/install?installationId=<id>` without adding a history entry. It comes from
   Redirect on update or from an installation started on GitHub. An arrival with
   `setup_action=request` draws **Installation requested**, the line "An owner
   of the GitHub organization approves it on GitHub.", and **Back to install**.
   Callback query parameters grant no authority.
3. The OAuth callback verifies the GitHub user, checks the selected installation
   belongs to this App, and proves account administration with the user token:
   personal account IDs must match; GitHub organization membership must be `active`
   with role `admin`. Decode GitHub `Enterprise` owners, but reject them and `Bot`
   owners with `permission-denied`; Mokly binds personal accounts and GitHub organizations.
   The installation must also appear in `/user/installations`.
   Fetch the installation's current repositories using its installation token.
4. In one transaction, recheck local owner/admin permission and the flow's
   original session. Bind an unbound installation to the flow's workspace, or
   refresh an installation already bound to that workspace. Synchronize its
   current repositories in either case. An installation bound to another
   workspace returns `github-installation-conflict`. Its description is
   "Installation already belongs to another workspace". A workspace may hold
   several installations, but an installation belongs to at most one workspace.
   The organization-kind `integrations` row is no longer written or read. The
   user-kind row written by GitHub sign-in is unchanged. Provider tokens are
   discarded after use.

Workspace reads expose the installation summary defined in
[Platform model](./platform-model.md#entities). Reads require a session and
active workspace membership. Nonmember workspace lookups return `not-found`.
Direct project grants and public visibility do not grant this access. These
reads use stored observations even without GitHub runtime configuration.

`GET /v1/github/installations` lists connected installations bound to workspaces
where the caller has active membership, including suspended installations.
Rows carry `workspaceId` and `accountKind` as `user` or `organization`.
Their `state` is `connected` when active and `suspended` when inactive.
Each row includes its account name and provider manage URL. An optional
`workspaceId` filters to one workspace the caller belongs to.
An unknown or inaccessible workspace returns `not-found`. Without the filter,
the list spans the caller's workspaces.

Repository listing returns active repositories of active, connected
installations within the same membership scope. Both lists use UUID cursors.
Mokly's installation and repository IDs are UUID v7. GitHub's positive integer
IDs identify provider installations. Guessed UUIDs never disclose private
installations.

Config path detection reads the head commit of a repository's default branch,
then the recursive Git tree of that commit, with the installation token. The
existing Contents read permission covers these reads, so detection needs no
new permission. One tree read covers the whole repository. Code search was
rejected, because its index can lag and it skips some repositories.
[REST API](./rest-api.md#config-paths) defines the result of detection.

Project creation with `repositoryId` checks the installation's workspace and
active access, then stores the provider's canonical name and a repository link.
[Platform model](./platform-model.md#projects-and-visibility) defines creation
without a repository link. Repository selection and installation callbacks
never grant Mokly workspace membership.

`DELETE /v1/github/installations/{installationId}` requires local owner/admin
and CSRF. It disconnects locally and invalidates cached tokens; projects and
publication history remain. It does not remove the App on GitHub. Reconnecting
requires the full administration proof.
GitHub uninstall/suspension disables repository access and invalidates tokens.
Webhook reconciliation cannot undo a local disconnect. A callback snapshot
older than a recorded suspension or disconnect is rejected as unavailable; the
user restarts authorization. Workspace deletion detaches all installations
bound to the workspace before cascading local resources, preserving projects
in workspaces that previously disconnected from the same installation.
Repository removal disables new provider-backed operations without deleting
project history.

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
GitHub adds Metadata read implicitly. No other repository permission is requested.

Primary exhaustion uses `X-RateLimit-Remaining: 0` and `X-RateLimit-Reset`.
Secondary 403/429 uses `Retry-After`; absent that header, wait at least 60
seconds. Permission 403 responses are distinguished from rate limits by the
documented response fields/headers, never string matching arbitrary errors.
Honor the later of reset and retry deadlines. Retry one explicit rate-limit
rejection when the delay is at most 60 seconds; otherwise return the typed
delay. Do not retry uncertain transport failures for create operations.
Durable handlers schedule their own bounded retries.

## Webhooks

[GitHub App webhooks](./github-app-webhooks.md) defines delivery acceptance,
recovery and the durable effect of each event.

## Sources

Automated tests never contact a real App; the
[manual smoke](../../ops/github-app-smoke.md) covers registration and a live test
repository.

Provider references: [JWTs](https://docs.github.com/en/apps/creating-github-apps/authenticating-with-a-github-app/generating-a-json-web-token-jwt-for-a-github-app),
[rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api),
[webhook validation](https://docs.github.com/en/webhooks/using-webhooks/validating-webhook-deliveries),
[repository events](https://docs.github.com/en/webhooks/webhook-events-and-payloads#repository),
[GitHub organization membership](https://docs.github.com/en/rest/orgs/members#get-an-organization-membership-for-the-authenticated-user).
