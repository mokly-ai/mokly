# Route Scopes

This is the route table of [Scopes](./scopes.md). It holds each operation of
the [OpenAPI document](../../api/openapi.json) and the scope that the
operation names. A credential-only route takes its own credential and names
no scope. An anonymous route takes no credential. A route that also serves
anonymous reads of public projects names its scope for a request with a
credential.

A † marks a workspace-wide change. A personal key with a project list
gets 403 `permission-denied` on these routes when it holds the required scope.

## Credential-Only And Anonymous Routes

| Method and path                                 | Credential                                      |
| ----------------------------------------------- | ----------------------------------------------- |
| `GET /v1/health`                                | Anonymous                                       |
| `GET /v1/configuration`                         | Anonymous                                       |
| `GET /.well-known/oauth-authorization-server`   | Anonymous                                       |
| `GET /.well-known/oauth-protected-resource/mcp` | Anonymous                                       |
| `POST /v1/oauth/register`                       | Anonymous                                       |
| `GET /v1/oauth/client`                          | Credential-only; the session only               |
| `POST /v1/oauth/token`                          | Anonymous; a public client with PKCE            |
| `POST /v1/oauth/revoke`                         | Anonymous; the token in the body                |
| `POST /v1/oauth/authorizations`                 | Credential-only; the session and its CSRF token |
| `POST /v1/session`                              | Credential-only; the session only               |
| `DELETE /v1/session`                            | Credential-only; the session only               |
| `POST /v1/auth/magic-links`                     | Anonymous                                       |
| `POST /v1/auth/callback`                        | Anonymous; the magic link in the body           |
| `POST /v1/auth/preview`                         | Anonymous; the preview password in the body     |
| `POST /v1/auth/github`                          | Anonymous                                       |
| `POST /v1/auth/github/callback`                 | Anonymous; the GitHub flow in the body          |
| `POST /v1/connect/exchange`                     | Anonymous; the connect code in the body         |
| `GET /v1/connect/link`                          | Credential-only; the link token                 |
| `POST /v1/github/webhooks`                      | Anonymous; the signature of the delivery        |
| `POST /v1/billing/webhooks`                     | Anonymous; the signature of the delivery        |

## Account, API Keys And Logins

| Method and path                                    | Scope           |
| -------------------------------------------------- | --------------- |
| `GET /v1/session`                                  | `account:read`  |
| `PATCH /v1/account`                                | `account:write` |
| `POST /v1/feedback`                                | `account:write` |
| `GET /v1/account/api-keys`                         | `keys:read`     |
| `POST /v1/account/api-keys`                        | `keys:write`    |
| `DELETE /v1/account/api-keys/{keyId}`              | `keys:write`    |
| `GET /v1/account/logins`                           | `keys:read`     |
| `DELETE /v1/account/logins/{loginId}`              | `keys:write`    |
| `GET /v1/projects/{projectId}/api-keys`            | `keys:read`     |
| `POST /v1/projects/{projectId}/api-keys`           | `keys:write`    |
| `DELETE /v1/projects/{projectId}/api-keys/{keyId}` | `keys:write`    |

## Workspaces And Members

| Method and path                                                   | Scope                |
| ----------------------------------------------------------------- | -------------------- |
| `GET /v1/workspaces`                                              | `workspaces:read`    |
| `POST /v1/workspaces`                                             | `workspaces:write` † |
| `GET /v1/workspaces/slug-suggestion`                              | `workspaces:read`    |
| `GET /v1/workspaces/by-slug/{workspaceSlug}`                      | `workspaces:read`    |
| `GET /v1/workspaces/{workspaceId}`                                | `workspaces:read`    |
| `PATCH /v1/workspaces/{workspaceId}`                              | `workspaces:write` † |
| `DELETE /v1/workspaces/{workspaceId}`                             | `workspaces:write` † |
| `GET /v1/workspaces/{workspaceId}/members`                        | `members:read`       |
| `POST /v1/workspaces/{workspaceId}/members`                       | `members:write` †    |
| `PATCH /v1/workspaces/{workspaceId}/members/{memberId}`           | `members:write` †    |
| `DELETE /v1/workspaces/{workspaceId}/members/{memberId}`          | `members:write` †    |
| `POST /v1/workspaces/{workspaceId}/invitations/{memberId}/accept` | `members:write` †    |
| `GET /v1/projects/{projectId}/members`                            | `members:read`       |
| `POST /v1/projects/{projectId}/members`                           | `members:write`      |
| `PATCH /v1/projects/{projectId}/members/{grantId}`                | `members:write`      |
| `DELETE /v1/projects/{projectId}/members/{grantId}`               | `members:write`      |

## Projects

| Method and path                                                     | Scope              |
| ------------------------------------------------------------------- | ------------------ |
| `GET /v1/account/projects`                                          | `projects:read`    |
| `GET /v1/workspaces/{workspaceId}/projects`                         | `projects:read`    |
| `POST /v1/workspaces/{workspaceId}/projects`                        | `projects:write` † |
| `GET /v1/workspaces/{workspaceId}/projects/slug-suggestion`         | `projects:read`    |
| `GET /v1/workspaces/by-slug/{workspaceSlug}/projects/{projectSlug}` | `projects:read`    |
| `GET /v1/projects/{projectId}`                                      | `projects:read`    |
| `PATCH /v1/projects/{projectId}`                                    | `projects:write`   |
| `DELETE /v1/projects/{projectId}`                                   | `projects:write`   |
| `GET /v1/live/projects/{projectId}`                                 | `projects:read`    |

`projects:read` opens the [live channel](./live-channel.md). The
[notice rules](./live-channel.md#notices) give the scope for each kind.

## Publications

| Method and path                                                                   | Scope               |
| --------------------------------------------------------------------------------- | ------------------- |
| `GET /v1/projects/{projectId}/history`                                            | `publications:read` |
| `GET /v1/projects/{projectId}/branches`                                           | `publications:read` |
| `GET /v1/projects/{projectId}/pull-requests`                                      | `publications:read` |
| `GET /v1/projects/{projectId}/publications`                                       | `publications:read` |
| `GET /v1/projects/{projectId}/publications/{publicationId}`                       | `publications:read` |
| `GET /v1/projects/{projectId}/publications/{publicationId}/screens`               | `publications:read` |
| `GET /v1/projects/{projectId}/publications/{publicationId}/share`                 | `publications:read` |
| `POST /v1/projects/{projectId}/publications/{publicationId}/access-grants`        | `publications:read` |
| `GET /v1/publish-targets`                                                         | `publish`           |
| `POST /v1/projects/{projectId}/publications`                                      | `publish`           |
| `PUT /v1/projects/{projectId}/publication-uploads/{publicationId}/blobs/{sha256}` | `publish`           |
| `POST /v1/projects/{projectId}/publication-uploads/{publicationId}/complete`      | `publish`           |

A catalogue grant opens a catalogue for reading, so it names
`publications:read`. The publish-target lookup names `publish`, because a
project key that came from a project token holds `publish` alone.

History, branch and pull request reads also apply the
[build read rules](./cloud-build-api.md#access) to the build data in their
results.

## Builds

| Method and path                                         | Scope          |
| ------------------------------------------------------- | -------------- |
| `POST /v1/projects/{projectId}/builds`                  | `builds:write` |
| `GET /v1/projects/{projectId}/builds/{buildId}`         | `builds:read`  |
| `GET /v1/projects/{projectId}/builds/{buildId}/log`     | `builds:read`  |
| `POST /v1/projects/{projectId}/builds/{buildId}/cancel` | `builds:write` |

## Reviews

| Method and path                                        | Scope           |
| ------------------------------------------------------ | --------------- |
| `GET /v1/projects/{projectId}/comment-threads`         | `reviews:read`  |
| `POST /v1/projects/{projectId}/comment-threads`        | `reviews:write` |
| `GET /v1/comment-threads/{threadId}`                   | `reviews:read`  |
| `PATCH /v1/comment-threads/{threadId}`                 | `reviews:write` |
| `POST /v1/comment-threads/{threadId}/comments`         | `reviews:write` |
| `PATCH /v1/comments/{commentId}`                       | `reviews:write` |
| `DELETE /v1/comments/{commentId}`                      | `reviews:write` |
| `GET /v1/reviews/{reviewId}`                           | `reviews:read`  |
| `POST /v1/reviews/{reviewId}/approvals`                | `reviews:write` |
| `DELETE /v1/reviews/{reviewId}/approvals/{approvalId}` | `reviews:write` |
| `GET /v1/reviews/{reviewId}/audit`                     | `reviews:read`  |

## GitHub

| Method and path                                              | Scope            |
| ------------------------------------------------------------ | ---------------- |
| `POST /v1/github/connection`                                 | `github:write`   |
| `DELETE /v1/github/connection`                               | `github:write`   |
| `GET /v1/github/installations`                               | `github:read`    |
| `POST /v1/github/installations`                              | `github:write` † |
| `POST /v1/github/installations/callback`                     | `github:write` † |
| `DELETE /v1/github/installations/{installationId}`           | `github:write` † |
| `GET /v1/github/installations/{installationId}/repositories` | `github:read`    |
| `GET /v1/github/repositories/{repositoryId}/config-paths`    | `github:read`    |

`POST /v1/github/connection`, `POST /v1/github/installations` and
`POST /v1/github/installations/callback` take only a session, because their
flow sends the browser to GitHub and back. A bearer gets 403
`permission-denied`. Decision: `permission-denied` answers a valid credential
that a route does not accept. Rejected: 401 `unauthenticated`, because it
means a missing or ended credential.

## Billing

| Method and path                                                | Scope             |
| -------------------------------------------------------------- | ----------------- |
| `GET /v1/workspaces/{workspaceId}/billing`                     | `billing:read`    |
| `POST /v1/workspaces/{workspaceId}/billing/checkout`           | `billing:write` † |
| `POST /v1/workspaces/{workspaceId}/billing/portal`             | `billing:write` † |
| `PUT /v1/workspaces/{workspaceId}/billing/agent-overage-limit` | `billing:write` † |

## Agents

| Method and path                                                                             | Scope               |
| ------------------------------------------------------------------------------------------- | ------------------- |
| `GET /v1/account/agent-logins`                                                              | `agents:read`       |
| `DELETE /v1/account/agent-logins/{agent}`                                                   | `agents:write`      |
| `PUT /v1/account/agent-logins/{agent}`                                                      | `agents:write`      |
| `POST /v1/projects/{projectId}/agent-attachments`                                           | `agents:write`      |
| `GET /v1/projects/{projectId}/agent-branches`                                               | `agents:read`       |
| `POST /v1/projects/{projectId}/agent-branches`                                              | `agents:write`      |
| `GET /v1/projects/{projectId}/agent-branches/{branchId}`                                    | `agents:read`       |
| `POST /v1/projects/{projectId}/agent-branches/{branchId}/pull-request`                      | `agents:write`      |
| `POST /v1/projects/{projectId}/agent-branches/{branchId}/reader`                            | `agents:write`      |
| `POST /v1/projects/{projectId}/agent-branches/{branchId}/screen-grants`                     | `agents:write`      |
| `POST /v1/projects/{projectId}/agent-branches/{branchId}/sessions`                          | `agents:write`      |
| `GET /v1/projects/{projectId}/agent-sessions`                                               | `agents:read`       |
| `GET /v1/projects/{projectId}/agent-sessions/{sessionId}`                                   | `agents:read`       |
| `GET /v1/projects/{projectId}/agent-sessions/{sessionId}/attachments/{attachmentId}`        | `agents:read`       |
| `GET /v1/projects/{projectId}/agent-sessions/{sessionId}/events`                            | `agents:read`       |
| `DELETE /v1/projects/{projectId}/agent-sessions/{sessionId}/hidden`                         | `agents:write`      |
| `PUT /v1/projects/{projectId}/agent-sessions/{sessionId}/hidden`                            | `agents:write`      |
| `POST /v1/projects/{projectId}/agent-sessions/{sessionId}/messages`                         | `agents:write`      |
| `POST /v1/projects/{projectId}/agent-sessions/{sessionId}/stop`                             | `agents:write`      |
| `GET /v1/projects/{projectId}/agent-sessions/{sessionId}/turns/{turnId}/files/{index}/diff` | `agents:read`       |
| `GET /v1/projects/{projectId}/start-branches`                                               | `agents:read`       |
| `POST /v1/projects/{projectId}/view-sandboxes`                                              | `publications:read` |
| `GET /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}`                               | `publications:read` |
| `POST /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/reader`                       | `publications:read` |
| `POST /v1/projects/{projectId}/view-sandboxes/{viewSandboxId}/screen-grants`                | `publications:read` |
| `GET /v1/workspaces/{workspaceId}/agent-logins`                                             | `agents:read`       |
| `DELETE /v1/workspaces/{workspaceId}/agent-logins/{agent}`                                  | `agents:write` †    |
| `PUT /v1/workspaces/{workspaceId}/agent-logins/{agent}`                                     | `agents:write` †    |

## Threads

| Method and path                                      | Scope           |
| ---------------------------------------------------- | --------------- |
| `GET /v1/projects/{projectId}/threads`               | `threads:read`  |
| `POST /v1/projects/{projectId}/threads`              | `threads:write` |
| `POST /v1/projects/{projectId}/threads/open`         | `threads:write` |
| `GET /v1/projects/{projectId}/threads/{threadRef}`   | `threads:read`  |
| `PATCH /v1/projects/{projectId}/threads/{threadRef}` | `threads:write` |

`POST /v1/projects/{projectId}/threads` with a message also needs `agents:write`.
