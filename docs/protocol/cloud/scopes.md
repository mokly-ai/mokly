# Scopes

Every request that carries a credential acts as one identity with scopes. A
browser session, an [OAuth login](./oauth-server.md#logins) and an
[API key](./api-keys.md) pass the same [check point](#the-check-point). The check point
checks the scope of the credential, then the role of the user, so the cloud
has one credential and scope system. [Route scopes](./scope-routes.md) gives
the scope of each route.

Decision: a credential acts as its user, limited by its scopes, and the cloud,
the OAuth logins and the API keys use the same scopes. Rejected: logins for
one project, logins for every project with `publish` only, and account scopes
without one shared system. Decision: the desktop app becomes a known OAuth
client, and the web app keeps its cookie. Rejected: tokens in the web app too,
because page scripts could read them. An outside app holds four scopes at most, for
the [MCP endpoint](./mcp-endpoint.md) alone.

## Scope List

| Area         | Read scope          | Write scope        |
| ------------ | ------------------- | ------------------ |
| Account      | `account:read`      | `account:write`    |
| Workspaces   | `workspaces:read`   | `workspaces:write` |
| Members      | `members:read`      | `members:write`    |
| Projects     | `projects:read`     | `projects:write`   |
| Publications | `publications:read` | `publish`          |
| Builds       | `builds:read`       | `builds:write`     |
| Reviews      | `reviews:read`      | `reviews:write`    |
| GitHub       | `github:read`       | `github:write`     |
| Billing      | `billing:read`      | `billing:write`    |
| API keys     | `keys:read`         | `keys:write`       |
| Agents       | `agents:read`       | `agents:write`     |
| Threads      | `threads:read`      | `threads:write`    |

The scope list is the order of this table, each read scope before its write
scope. `publish` covers the plan, blob and completion routes of the upload and
the publish-target lookup. A write scope does not include its read scope.
Decision: a read and a write scope for each area. Rejected: three broad
scopes, and `publish` and `read` only.

Each Agents scope includes the Threads scope of its kind: `agents:read`
includes `threads:read`, and `agents:write` includes `threads:write`. A
credential made with an Agents scope holds both, and the API lists both. No
other scope includes another. Reason: a message to Claude makes the
[thread](./threads.md) of its branch. Decision: threads have scopes of their
own, so an app can create threads and never start Claude. Rejected:
`agents:write` for an outside app, because it also starts Claude.

## Words On Screens

Screens say what a credential holds area by area, in the area names of the
table. They never name a scope. A credential gets one line for each area that
it reaches:

| Scopes of the area | Line                                                          |
| ------------------ | ------------------------------------------------------------- |
| The read scope     | `{Area}: read`                                                |
| The write scope    | `{Area}: write`, or `Publications: publish`                   |
| Both scopes        | `{Area}: read and write`, or `Publications: read and publish` |

A credential that holds every scope reads `Everything you can do in Mokly`.
A create form offers one choice for each area: `No access`, `Read`, and
`Read and write`, or `Read and publish` for Publications. Publications also
offers `Publish` alone, the one change that a key for CI holds without its
read scope. A form offers only the levels that its kind of key may hold, and no
level below what the choice of another area includes. A
project key names its Projects area `Project`, because it reads one project.

## What Each Credential Holds

| Credential                                               | Acts as                               | Scopes                                                                                    |
| -------------------------------------------------------- | ------------------------------------- | ----------------------------------------------------------------------------------------- |
| Browser session                                          | Its user                              | Every scope                                                                               |
| OAuth login                                              | Its user                              | The scopes that the person approved, within the scopes of its client                      |
| OAuth login of an [outside app](./oauth-outside-apps.md) | Its user, on the MCP endpoint only    | At most `projects:read`, `publications:read`, `reviews:read` and `threads:write`          |
| Personal API key                                         | Its user, within its list of projects | The scopes chosen at creation, never `keys:write`                                         |
| Project API key                                          | Its project                           | At most `publish`, `publications:read`, `projects:read`, `builds:read` and `builds:write` |

Decision: no token creates a token, so a leaked key cannot make itself
permanent. Only a browser session and the desktop app hold `keys:write`.

A project key reaches only its own project. A personal key with a list of
projects reaches only the projects in its list, and a personal key without a
list reaches every project of its user. Every other project is inaccessible
to the key, as to a reader without access: its reads answer `not-found`, and
lists leave it out.

A project key passes no role check. Its scopes alone decide what it may do in
its own project, such as requesting a build with `builds:write` or opening
the live channel with `projects:read`. Decision: no role for a project key,
because five scopes on one project already bound it, as a build upload grant
authorizes with no role. Rejected: the member or the reviewer role for a
project key.

A build upload grant is not an account credential. It reaches only the
upload routes of its own build attempt, as Build uploads
(`docs/protocol/cloud/publication-ingest-lifecycle.md#build-uploads`) define,
because a build sandbox is not a user. Build upload grant storage
(`docs/protocol/cloud/scopes-server.md#build-upload-grants`) defines its table.

Agent routes need an Agents scope, thread routes need a Threads scope, and both
need a verified user. The service still
checks the user's membership, role, or right to act on the session. An
answer that holds agent records of other projects, such as the busy branches
of `agent-sandbox-limit`, holds only those of projects that the credential
reaches, and only when it holds `agents:read`.

## The Check Point

The API takes a credential from the `mkc_session` cookie or from
`Authorization: Bearer`. A bearer is an API key (`mkc_`), an OAuth access
token (`mka_`), or a build upload grant (`mkb_`) on the upload routes. The
operation's [availability check](./rest-api-surface.md#implemented-surface)
precedes the credential check. The check point returns 400 `validation-failed`
for a request with both a session cookie and an authorization header. A
malformed authorization header returns 401 `unauthenticated` on a bearer
route when the request has no session cookie.

Each route names exactly one scope, or is credential-only or anonymous.
[`createThread`](./threads.md#routes) with a message also needs `agents:write`,
and refuses a credential without it with 403 `scope-missing`. The API checks a request with a credential in this order, and the first failed
check refuses it:

| Check                                                                              | Refusal                                                     |
| ---------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| The credential names an existing session, key or login that is not revoked         | 401 `unauthenticated`                                       |
| A session has not reached a deadline, and a key or a login has not ended           | 401 `session-expired` for a session, `unauthenticated` else |
| A mutation with the cookie carries an admitted Origin and the CSRF token           | 403 `csrf-rejected`                                         |
| The credential holds the scope of the route                                        | 403 `scope-missing`                                         |
| A personal key has no project list when the route changes the workspace as a whole | 403 `permission-denied`                                     |
| The role checks of the service pass; a project key skips them                      | The refusal of that service, such as `permission-denied`    |

An access token of the [MCP endpoint](./oauth-outside-apps.md#resource) is an
unknown credential on every route.

The upload routes refuse a missing, unknown or revoked bearer with
`upload-unauthorized`, as the
[publication upload exchange](./publication-upload-exchange.md#http-boundary)
defines. The role checks of the services stay as they are. A bearer needs no
CSRF token and no admitted Origin, because the browser never sends a bearer
by itself. Scope checks on the server
(`docs/protocol/cloud/scopes-server.md#the-check-point`) define where the API
resolves the caller.

Session rotation, sign-out, OAuth authorization, the read of an outside app
and the connect link are credential-only routes. A session read needs `account:read`.
[Sessions](./auth-sessions.md#sessions)

The [MCP endpoint](./mcp-endpoint.md#credentials) uses the same check point for
its own credentials and names the scope of each tool.

Anonymous routes take no credential. An anonymous read of a public project
carries no credential, so no scope applies to it.
