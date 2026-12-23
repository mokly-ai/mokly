# REST API

Status: No route uploads an attachment yet, so no attachment upload returns `plan-required`, `upload-unavailable` or `upload-timeout`. The private plan Message attachments (`plans/message-attachments.md` of `mokly-ai/mokly-cloud`) adds the upload in Milestone 9 (`plans/message-attachments.md#milestone-9-attachment-storage-and-routes`).

The REST API serves the [OpenAPI 3.1 operations](../../api/openapi.json) under `/v1`,
and the OAuth discovery document of [OAuth server](./oauth-server.md#discovery).
The application and published catalogues are served by other origins; this
API never serves publication HTML.

## Contract Source

Rust owns every API boundary type and each operation's contract. `utoipa`
derives the OpenAPI document from those declarations. Hand-written YAML
checked against serialized views is rejected because two contract sources can
drift.

The generated document is JSON at `docs/api/openapi.json`. JSON is chosen over
YAML because `utoipa` emits it without another dependency, and both the client
generator and OpenAPI validator accept it.

The running router serves exactly the document's methods, paths and operation
IDs, including deferred operations. The document is the route registry;
a separate registry is rejected because it can disagree with the contract.
Anonymous-read capabilities agree with the document's security requirements.
Nothing under `/gateway` is part of the REST API, so the document lists no
route there. Agent-runner defines the request and answer forms of the gateway
routes, as Model gateway (`docs/protocol/cloud/model-gateway.md`) says.

Schema names, wire shapes, required fields, nullability and finite values
match the API's serialized data. A field that is always present stays required
even when its value can be null. IDs use UUID strings, timestamps use RFC 3339
UTC strings, and 64-bit integers use JSON numbers below 2^53.

## Implemented Surface

[REST API surface](./rest-api-surface.md) defines operation availability and
resource response requirements.
[Agent sessions: routes](./agent-sessions-routes.md) defines the routes of
agent branches, their sessions and their start branches,
[Agent sessions: the pull request route](./agent-sessions-pull-request-route.md)
the route of Open pull request,
[Agent sessions: names and tabs](./agent-sessions-names-and-tabs.md#routes)
the routes of branch names and session tabs, and
[Agent logins](./agent-logins.md#routes) the routes of agent logins.

## Requests And Responses

[REST transport](./rest-transport.md) defines JSON/body limits, validation,
cursors, optimistic versions, error envelopes, cache headers and request IDs.

Submitted slugs are preserved exactly: the API does not trim or lowercase
them. Values outside the documented grammar or length, including UUID-shaped
values, return `validation-failed`. Workspace reserved words return
`slug-reserved`; a claim held by another live subject returns `slug-taken`.
Project slugs have no reserved-word outcome. Both slug refusals carry
`{field: "slug", suggestedSlug: string}` without identifying the conflicting
subject. A subject may reclaim its own retired claim; rename keeps the old
claim so existing addresses continue to resolve.

A submitted config path must be a repository-relative path that ends in
`.json`. Project creation and the project slug suggestion
return `validation-failed` for any other config path, including a path that
ends in `.ts`.
[Platform model](./platform-model.md#projects-and-visibility) defines the
config path grammar.

## Config Paths

[REST config paths](./rest-api-config-paths.md) defines the config path
read of an installed repository.

## Connect Routes

The connect routes serve the public [connect link](../mokly-connect-link.md)
for connected machines (`docs/protocol/cloud/connected-machines.md`). Both routes live under the
`/v1/connect/` prefix of the API origin.

| Method and path             | Operation             | Credential                        | Success                 |
| --------------------------- | --------------------- | --------------------------------- | ----------------------- |
| POST `/v1/connect/exchange` | `exchangeConnectCode` | The connect code in the JSON body | 200 link grant          |
| GET `/v1/connect/link`      | `openConnectLink`     | The link token as a bearer        | 101 Switching Protocols |

Neither route reads the session cookie or needs a CSRF token, because the
caller is a command-line program, not a browser. The exchange returns
`validation-failed`, `payload-too-large`, `rate-limited`,
`connect-unsupported-version`, `connect-code-invalid`, `permission-denied`
and `internal-error`. The link upgrade returns `validation-failed`,
`connect-token-invalid`, `unavailable` and `internal-error`.
[Connected machines](./connected-machines-routes.md#exchange) gives the order of the
checks.

A refused connect code, an unaccepted link version and a refused link token
each have their own reason, so that each reason keeps one meaning. Reuse of
`not-found`, `upload-unsupported-version` and `unauthenticated` for these
refusals was rejected, because each reused reason then has two meanings.

## Live Channel

`GET /v1/live/projects/{projectId}`, operation `openLiveChannel`, upgrades the
request to the WebSocket of one project and answers 101. It is an operation of
the document, like every route. A refused upgrade answers with the
`rpc-error` envelope and a reason of the catalogue below.
[Live channel](./live-channel.md) defines its authentication, its messages,
its limits and its close codes.

## Reason Catalogue

This table is the authoritative machine-readable catalogue. Each data shape
is an object; `—` means `data` is omitted. `Plan` is `"free"` or `"team"`, and
`IneligibleCause` is `"closed-pull-request"` or `"fork-pull-request"`.
`BusyAgentBranch` is `{branch: AgentBranch, session: BusyAgentSession}`.
`AgentBranch` is the branch read of the
[session routes](./agent-sessions-routes.md). `BusyAgentSession` is the
session read of those routes with `credits` always null, as
[The Credit Facts](./agent-usage-notices.md#the-credit-facts) says.
Reasons marked deferred are reserved for future handlers and are not emitted
by any implemented operation.

| Reason                         | Code                  | HTTP | When returned                                                                                                                                                                                  | Data                                                            |
| ------------------------------ | --------------------- | ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| `validation-failed`            | `bad-request`         | 400  | Invalid JSON, content type, field, ID or cursor                                                                                                                                                | —                                                               |
| `unauthenticated`              | `unauthenticated`     | 401  | Missing, unknown or revoked session, API key or OAuth access token, or an ended key or login                                                                                                   | —                                                               |
| `permission-denied`            | `permission-denied`   | 403  | Authenticated action lacks permission                                                                                                                                                          | —                                                               |
| `not-found`                    | `not-found`           | 404  | Unknown route, absent or inaccessible resource                                                                                                                                                 | —                                                               |
| `version-conflict`             | `failed-precondition` | 400  | Supplied resource version is stale                                                                                                                                                             | `{currentVersion: integer}`                                     |
| `head-changed`                 | `failed-precondition` | 400  | Deferred: publication head changed                                                                                                                                                             | —                                                               |
| `rate-limited`                 | `resource-exhausted`  | 429  | Email, preview, connect, OAuth, Google sign-in or [feedback](./feedback.md#daily-limit) admission, or a GitHub or Stripe rate limit; positive Retry-After seconds                              | —                                                               |
| `unavailable`                  | `unavailable`         | 503  | Explicitly retryable dependency outage, full preview password queue, or full or stopping link replica                                                                                          | —                                                               |
| `duplicate-project`            | `already-exists`      | 409  | Repository/config already belongs to a project                                                                                                                                                 | `{existingProjectId: UUID}`                                     |
| `slug-taken`                   | `already-exists`      | 409  | Submitted workspace or project slug is claimed by another live subject                                                                                                                         | `{field: "slug", suggestedSlug: string}`                        |
| `slug-reserved`                | `bad-request`         | 400  | Submitted workspace slug is reserved                                                                                                                                                           | `{field: "slug", suggestedSlug: string}`                        |
| `last-owner`                   | `failed-precondition` | 400  | Mutation would remove the last workspace owner                                                                                                                                                 | —                                                               |
| `csrf-rejected`                | `permission-denied`   | 403  | Missing or mismatched Origin or CSRF token                                                                                                                                                     | —                                                               |
| `scope-missing`                | `permission-denied`   | 403  | The credential does not hold the scope that the route names                                                                                                                                    | —                                                               |
| `magic-link-invalid`           | `bad-request`         | 400  | Malformed or unknown magic link, or a preview password that the preview's verifier does not accept                                                                                             | —                                                               |
| `magic-link-expired`           | `failed-precondition` | 400  | Unused link reached its expiry deadline                                                                                                                                                        | —                                                               |
| `magic-link-used`              | `failed-precondition` | 400  | Previously consumed magic link, including a concurrent loser                                                                                                                                   | —                                                               |
| `sign-ups-closed`              | `failed-precondition` | 400  | Email link exchange or GitHub or Google sign-in callback that would make a new account while the operator closed new accounts                                                                  | —                                                               |
| `session-expired`              | `unauthenticated`     | 401  | Stored session reached its absolute or idle deadline                                                                                                                                           | —                                                               |
| `token-revoked`                | `unauthenticated`     | 401  | Deferred: publishing bearer credential was revoked                                                                                                                                             | —                                                               |
| `invitation-expired`           | `failed-precondition` | 400  | Invitation reached its acceptance deadline                                                                                                                                                     | —                                                               |
| `already-member`               | `already-exists`      | 409  | Active membership, pending invitation or direct grant already exists                                                                                                                           | —                                                               |
| `operation-unavailable`        | `unavailable`         | 503  | Deferred, no catalogue metadata, agent login key, branch sandbox, GitHub, Google, preview sign-in or billing setup, or relay awaits first subscription                                         | —                                                               |
| `migrations-pending`           | `unavailable`         | 503  | Database has unapplied migrations embedded in the running API                                                                                                                                  | —                                                               |
| `method-not-allowed`           | `bad-request`         | 400  | HTTP method unsupported on a registered path                                                                                                                                                   | —                                                               |
| `payload-too-large`            | `payload-too-large`   | 413  | Request body exceeds its operation limit                                                                                                                                                       | —                                                               |
| `internal-error`               | `internal`            | 500  | Unhandled dependency, storage or runtime failure                                                                                                                                               | —                                                               |
| `invalid-anchor`               | `bad-request`         | 400  | Comment anchor meets the schema but fails the anchor check                                                                                                                                     | —                                                               |
| `review-closed`                | `failed-precondition` | 400  | Thread or new thread is on a pull request whose stored state is closed or merged                                                                                                               | —                                                               |
| `github-auth-invalid`          | `bad-request`         | 400  | GitHub OAuth state, verifier or code is invalid, expired or consumed                                                                                                                           | —                                                               |
| `github-email-unverified`      | `permission-denied`   | 403  | GitHub supplies no verified primary email                                                                                                                                                      | —                                                               |
| `github-identity-conflict`     | `already-exists`      | 409  | GitHub identity or verified email conflicts with an existing account link                                                                                                                      | —                                                               |
| `google-auth-invalid`          | `bad-request`         | 400  | Google OAuth state, verifier, code or ID token is invalid, expired or consumed                                                                                                                 | —                                                               |
| `google-email-unverified`      | `permission-denied`   | 403  | Google marks no verified address in the ID token                                                                                                                                               | —                                                               |
| `google-identity-conflict`     | `already-exists`      | 409  | The account of the verified address already links another Google account                                                                                                                       | —                                                               |
| `github-installation-conflict` | `already-exists`      | 409  | Installation already belongs to another workspace                                                                                                                                              | —                                                               |
| `webhook-signature-invalid`    | `unauthenticated`     | 401  | Returned when a GitHub or Stripe delivery signature is malformed, stale or does not verify                                                                                                     | —                                                               |
| `plan-required`                | `failed-precondition` | 400  | Private project creation, private visibility change, `requestBuild`, an agent branch, session or view sandbox start, a session message, or an attachment upload, for a private project on Free | `{requiredPlan: Plan, feature: string}`                         |
| `agent-login-required`         | `failed-precondition` | 400  | Agent branch or session start, or session message, when no Claude login can run                                                                                                                | `{plan: Plan, creditsSpent: boolean, resetsAt: string or null}` |
| `agent-minutes-spent`          | `failed-precondition` | 400  | Agent branch, session or view sandbox start, or session message, when the workspace has used its session minutes and has no overage room                                                       | `{plan: Plan, resetsAt: string, minutes: integer}`              |
| `agent-sandbox-limit`          | `failed-precondition` | 400  | Agent branch or session start, or session message, while two other branches of the workspace each have a busy sandbox                                                                          | `{branches: BusyAgentBranch[]}`                                 |
| `agent-messages-paused`        | `failed-precondition` | 400  | Agent branch or session start, or session message, while the operator paused agent messages                                                                                                    | —                                                               |
| `github-sign-in-required`      | `failed-precondition` | 400  | Open pull request when Mokly holds no GitHub token of the reader that it can use, or GitHub refuses that token                                                                                 | —                                                               |
| `pull-request-no-commits`      | `failed-precondition` | 400  | Open pull request when GitHub does not have the agent branch, or the branch has no commit that its base lacks                                                                                  | —                                                               |
| `start-branch-missing`         | `failed-precondition` | 400  | Open pull request when GitHub no longer has the start branch and no merged pull request of it gives a base                                                                                     | —                                                               |
| `agent-sandbox-paused`         | `failed-precondition` | 400  | The diff read while the sandbox that ran the turn is paused                                                                                                                                    | —                                                               |
| `agent-sandbox-lost`           | `failed-precondition` | 400  | The diff read when the sandbox that ran the turn has ended                                                                                                                                     | —                                                               |
| `agent-runner-unavailable`     | `unavailable`         | 503  | The diff read when the turn's runner is offline or does not answer within 10 seconds                                                                                                           | —                                                               |
| `subscription-active`          | `failed-precondition` | 400  | Returned by Checkout while the workspace's subscription is live                                                                                                                                | —                                                               |
| `upload-unsupported-version`   | `failed-precondition` | 426  | Unsupported upload envelope, ownership marker or catalogue index version                                                                                                                       | —                                                               |
| `upload-invalid-bundle`        | `bad-request`         | 400  | Invalid upload framing, artifacts, type or request metadata                                                                                                                                    | —                                                               |
| `upload-unauthorized`          | `unauthenticated`     | 401  | Missing, unknown, malformed or revoked publishing bearer                                                                                                                                       | —                                                               |
| `upload-forbidden`             | `permission-denied`   | 403  | Bearer or uploaded repository/config belongs elsewhere                                                                                                                                         | —                                                               |
| `builds-unavailable`           | `failed-precondition` | 400  | Build request or enabling Automatic builds without configured builds and installation access                                                                                                   | —                                                               |
| `build-ineligible`             | `failed-precondition` | 400  | Requested pull request is closed or comes from a fork                                                                                                                                          | `{cause: IneligibleCause}`                                      |
| `view-sandbox-ineligible`      | `failed-precondition` | 400  | View sandbox start for a pull request that is closed or comes from a fork                                                                                                                      | `{cause: IneligibleCause}`                                      |
| `build-already-active`         | `already-exists`      | 409  | Active build exists for the requested head                                                                                                                                                     | `{buildId: UUID}`                                               |
| `build-already-published`      | `already-exists`      | 409  | Ready publication exists for the requested head and config                                                                                                                                     | `{publicationId: UUID}`                                         |
| `upload-plan-required`         | `permission-denied`   | 403  | Upload to a private project whose workspace is on the free plan                                                                                                                                | —                                                               |
| `upload-too-large`             | `payload-too-large`   | 413  | Any publication upload ceiling exceeded                                                                                                                                                        | —                                                               |
| `upload-unavailable`           | `unavailable`         | 503  | Publication or attachment upload admission exhausted, or content being collected                                                                                                               | —                                                               |
| `upload-timeout`               | `deadline-exceeded`   | 408  | Plan, blob or attachment body reception timed out                                                                                                                                              | —                                                               |
| `upload-blob-mismatch`         | `bad-request`         | 400  | Blob body digest or declared length differs from its reservation                                                                                                                               | —                                                               |
| `upload-unknown-blob`          | `not-found`           | 404  | Blob hash not reserved by the owned upload attempt                                                                                                                                             | —                                                               |
| `upload-incomplete`            | `aborted`             | 409  | Upload completion while reserved files are not yet stored                                                                                                                                      | —                                                               |
| `upload-expired`               | `failed-precondition` | 410  | Upload attempt expired, failed or superseded without a ready publication                                                                                                                       | —                                                               |
| `upload-failed`                | `internal`            | 500  | Unhandled ingest or file-store failure                                                                                                                                                         | —                                                               |
| `connect-code-invalid`         | `bad-request`         | 400  | Connect code is unknown, used or expired, or its sandbox ended                                                                                                                                 | —                                                               |
| `connect-unsupported-version`  | `failed-precondition` | 426  | Connect exchange names a link version that the API does not accept                                                                                                                             | —                                                               |
| `connect-token-invalid`        | `unauthenticated`     | 401  | Link token is unknown, or its link was replaced or ended                                                                                                                                       | —                                                               |

Standard codes fix statuses: in particular, `failed-precondition` is 400, not
409, and there are no standard 405/501 codes. Deferred handlers therefore use
503 `operation-unavailable`; unsupported methods use 400 `method-not-allowed`.
Approvals are registered, documented and unavailable.
The document marks every deferred operation with `x-deferred: true` and omits
the marker on implemented operations.
Inaccessible reads return 404 even when the ID exists. Authentication precedes
private store access. A bearer authenticates every route that names a scope,
as [Scopes](./scopes.md#the-check-point) defines, except `POST /v1/github/connection`,
`POST /v1/github/installations` and `POST /v1/github/installations/callback`, which
take only a session, because their flow sends the browser to GitHub and back. A bearer
there gets 403 `permission-denied`. The OAuth token and revoke routes answer request
errors with the error shape of RFC 6749, not this envelope, as
[OAuth server](./oauth-server.md#tokens) defines. Some reasons carry their own HTTP
status in place of the status of their code, as the HTTP column of the catalogue gives.
Every other reason uses the standard status of its code. The envelope is the `rpc-error`
envelope that [REST transport](./rest-transport.md) defines.

Each operation declares its reasons in Rust, which generates its OpenAPI
`x-reasons` sequence. Explicit per-operation declarations are retained instead
of inferred reasons because the types alone cannot identify every possible
failure. Each implemented operation supplies its exact list, including shared
transport and authentication failures.

Every declared reason agrees with the `rpc-error` reason catalogue and this
REST catalogue. The generated error schema enumerates the `rpc-error` reason
catalogue. Reason uniqueness and catalogue agreement are checked. Prose refers
to this inventory instead of introducing reasons. `cargo xtask openapi-lint`
checks the document against this table and rejects uncatalogued reason
mentions in descriptions and in the public protocol pages. The private task
runner checks the private protocol pages with the same rule.

The generated error schema gives each reason the data type of this table: one
closed variant for each data type, keyed by `reason`, and one variant without
`data` for every other reason. One open `data` object for every reason was
rejected, because a client could not narrow `data` by `reason`, and a renamed
data field would pass every check.

Related: [Auth](./auth-sessions.md), Persistence (`docs/protocol/cloud/persistence-boundaries.md`).
