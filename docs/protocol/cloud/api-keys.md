# API Keys

Status: The upload routes do not resolve OAuth access tokens yet, and the settings dialog still has the `tokens` pane and no Personal API keys pane. [Milestone 5 of the OAuth login plan](../../../plans/oauth-login.md#milestone-5-oauth-server) adds the OAuth access tokens, and [Milestone 7](../../../plans/oauth-login.md#milestone-7-cloud-screens) builds the key panes.

An API key is a lasting bearer credential for scripts and CI. One key system
has two owners. A personal key acts as its user. A project key acts for one
project. Both pass the check point of [Scopes](./scopes.md#the-check-point)
with the scopes that the key holds.

Decision: one key system with two owners, and each project token becomes a
project key with `publish`. Rejected: scoped project tokens only, and personal
keys only, because CI then breaks when a person leaves.

## Owners

Any signed-in user creates personal keys for themselves. A personal key holds
the scopes chosen at its creation, never `keys:write`. It can also hold a list
of projects, and it then reaches only those projects. A key without a list
reaches every project of its user. The role checks of its user apply to each
request, so a lost membership takes effect at once.

Effective project admins create and revoke the project keys of their project.
A project key holds at most `publish`, `publications:read`, `projects:read`,
`builds:read` and `builds:write`, and it reaches only its own project. It
passes no role check: its scopes alone decide what it may do in its project.

Creating or revoking a key of either kind needs `keys:write`, and listing keys
needs `keys:read`. No key holds `keys:write`, so only a browser session or the
desktop app creates a key.

## Format

A key secret is `mkc_` plus 64 random lowercase hex digits. Its visible prefix
is `mkc_` plus the first eight hex digits. The API stores only the SHA-256
digest of the secret. Creation returns the secret once, with 201. No read
returns it again, and no list or read returns its digest.

A key has a name, an owner that is a user or a project, its scopes, the
optional list of projects of a personal key, an optional end, a creation
time, a last-use time and a revoke time. On the upload routes, a key's
last use changes only on a ready commit or a plan replay. On every other
route, a key records its use at most once every five minutes, as session
activity does.

## End And Revocation

The creator chooses the end of a key: 30, 90 or 365 days, or none. The default
is 90 days. A key past its end is refused like a revoked key. Revocation is
idempotent and keeps the key's metadata.

## Routes

| Method and path                                    | Purpose                  |
| -------------------------------------------------- | ------------------------ |
| `GET /v1/account/api-keys`                         | List the user's own keys |
| `POST /v1/account/api-keys`                        | Create a personal key    |
| `DELETE /v1/account/api-keys/{keyId}`              | Revoke a personal key    |
| `GET /v1/projects/{projectId}/api-keys`            | List the project's keys  |
| `POST /v1/projects/{projectId}/api-keys`           | Create a project key     |
| `DELETE /v1/projects/{projectId}/api-keys/{keyId}` | Revoke a project key     |

The project key routes replace `/v1/projects/{projectId}/tokens`.
[Route scopes](./scope-routes.md#account-api-keys-and-logins) gives the scope of each
route.

## Uploads

The upload routes resolve `mkc_` keys through the check point, as they
resolve OAuth access tokens. A key publishes only with `publish`, and only to
a project that it may publish to, as
[publication ingest](./publication-ingest.md#http-boundary) defines. Build upload grants keep their own table and scope, because a build
sandbox is not a user.

`GET /v1/publish-targets` answers the
[publish-target lookup](../mokly-login.md#publish-target-lookup) of the CLI.
It lists the projects that the credential may publish to, for the repository
identity and the config path of the request.

## Migration

The migration moves each project token in place, as a project key with the
scope `publish` and no end. The key keeps the token's secret digest, prefix,
name and times, so existing CI keeps working with its `mkc_` secret.

## Panes

The [settings dialog](./settings-dialog.md#sections-and-panes) shows personal
keys in the **Personal API keys** pane of the You section, and project keys in
the **Project API keys** pane of the Project section. A list row shows the
name, the prefix, what the key may do in the
[words on screens](./scopes.md#words-on-screens), the projects that limit a
personal key, the end and the last use. It never shows the secret. A created
secret shows once, in the modal that made it. A revoke asks for confirmation,
and it says that anything that uses the key stops working.
