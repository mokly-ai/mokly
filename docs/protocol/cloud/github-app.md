# GitHub App

Status: The deployed App registrations may still request only Contents read. An operator changes each registration to Contents write before the first push of an agent branch in its deployment: the [live proof milestone](../../../plans/agents-panel.md#milestone-17-live-proof) for the deployment that it uses, and the [post-merge follow-up](../../../plans/agents-panel.md#post-merge-follow-up-non-blocking) for production.

The GitHub App gives Mokly Cloud sign-in identity, installation linking,
repository state, webhooks, check runs, and the GitHub access of agent
branches. The [architecture](../../architecture/cloud.md)
places the provider and delivery components. [Changes check](./changes-check.md)
consumes the check-run and repository-state contracts below.
[GitHub App requests](./github-app-requests.md) owns the provider requests,
the token cache, and the GitHub access of agent branches.

## Registration And Permissions

Register one App per deployment. Repository permissions are Checks **write**,
Contents **write**, Metadata **read**, and Pull requests **write**. Contents
write and Pull requests write let the GitHub token of a turn push an
[agent branch](./agent-sessions.md#agent-branches), and the member's user
token open its pull request. Each token can write only where both the App
and the member can write. Organization Members **read** verifies that the
connecting user administers the GitHub organization. Account Email addresses **read** supplies verified primary email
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
   user-kind row written by GitHub sign-in is unchanged. The installation flow
   discards its provider tokens after use.
   [GitHub sign-in](./github-sign-in.md#web-flow) says which flows keep a user
   token.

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
registered Contents permission covers these reads, so detection needs no
new permission. One tree read covers the whole repository. Code search was
rejected, because its index can lag and it skips some repositories.
[REST config paths](./rest-api-config-paths.md#config-paths) defines the result of detection.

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

## Repository Access

The repository access rule says whether Mokly can use a project's repository.
The rule holds for a linked repository that an installation still selects.
That installation is connected, not suspended and bound to the project's
workspace. The project read's `repositoryConnected` reports the rule.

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
