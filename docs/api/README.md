# Product API Contract

Status: The comment routes still answer 503 `operation-unavailable`, until
Milestone 6
(`plans/screen-comments.md#milestone-6-comment-service-routes-and-notices`) of
the screen comments plan.

The public Rust crate `mkc-api-contract` defines the product-facing REST
boundary for accounts, workspaces and projects, API keys, GitHub
integration, publication uploads and viewing, catalogue access and billing.
`utoipa` derives the [OpenAPI 3.1 document](./openapi.json), and the crate
writes it.
The document carries the license of the contract crate. The private `mkc-api`
implements the contract. The app generates its TypeScript client types from
that document.
The approval paths are deferred contracts whose registered routes return
typed 503. [Screen comments: routes](../protocol/cloud/screen-comments-routes.md)
gives the comment routes. Cloud builds have five
REST operations, member-only logs and project/reference capabilities. See
[Cloud build API](../protocol/cloud/cloud-build-api.md).
`openLiveChannel` defines the project WebSocket upgrade and its message
schemas. [Live channel](../protocol/cloud/live-channel.md)

The [REST API](../protocol/cloud/rest-api.md) protocol defines the running
boundary and owns the error reason catalogue.

`GET /v1/account/projects` pages through projects the user can open by
workspace membership or direct grant.
[REST API surface](../protocol/cloud/rest-api-surface.md#implemented-surface)

## Conventions

- All paths begin `/v1`. Nonempty responses use JSON. IDs are UUID strings.
  Timestamps use RFC 3339 UTC. Finite statuses use enums.
- Common cursor-paged lists return `items` and an opaque nullable `nextCursor`.
  The default page size is 50. The maximum is 100. Build log windows use a
  sequence continuation and default to 100 chunks. Read each operation's
  response schema in the [OpenAPI document](./openapi.json).
- Session authentication uses a secure HttpOnly `mkc_session` cookie. Browser
  mutations also require `X-CSRF-Token`, checked against the session and
  Origin. Callback, issuance, expiry and rotation follow
  [Authentication](../protocol/cloud/auth-sessions.md); catalogue grants follow
  Hosting (`docs/protocol/cloud/catalogue-hosting.md`).
- All responses that set or clear `mkc_session` reference the shared
  `components.headers.SessionCookie` header. Exchanges, rotation and
  sign-out all use `SameSite=Lax`.
- Resource access is checked before returning metadata. The status of each
  outcome, the request-ID echo and the `rpc-error` envelope (`code`,
  `reason`, `message`, `request_id` and optional typed `data`) are defined in
  [REST API](../protocol/cloud/rest-api.md) and
  [REST transport](../protocol/cloud/rest-transport.md).
- Mutations that create comments or approvals accept an `Idempotency-Key`
  UUID; edit commands carry `version`, and approval commands also carry
  `expectedHeadSha`. [Screen comments](../protocol/cloud/screen-comments.md) and
  [Approvals](../protocol/cloud/approvals.md) own their semantics.
- Send an API key in `Authorization: Bearer` on operations that declare the
  `apiKey` scheme. A bearer supplies its own scopes and needs no CSRF token
  or Origin. After the availability check, a request with both a session
  cookie and a bearer receives 400 `validation-failed`. The upload exchange
  accepts a publishing key or a build upload grant. [Scopes](../protocol/cloud/scopes.md)
- Resource responses omit key digests, session credentials and provider
  tokens. An API key secret appears once in the creation response.

## API Keys

Use `/v1/account/api-keys` for the signed-in user's keys. Use
`/v1/projects/{projectId}/api-keys` for a project's keys. The route lists
metadata, creates a key with 201, or revokes a key by ID with 204. A personal
key uses the current permissions of its user. A project key serves one
project under its own scopes. [API keys](../protocol/cloud/api-keys.md)

Send `name`, `scopes` and optionally `expiresIn` on creation. The choices
are `30-days`, `90-days`, `365-days` and `never`. The API defaults to
`90-days`. A personal key can also specify `projectIds`. Save the returned
`secret` when the API creates the key. The accompanying `key` contains the
public prefix and metadata.

An access grant for a catalogue accepts a personal key with
`publications:read` and binds the grant to the key's user.
[Private access](../protocol/cloud/catalogue-access.md#private-access)

`GET /v1/publish-targets` needs `publish` and takes `repository` and
`configPath`. It returns the workspace slug, project slug and plan URL of
each matching project that the credential can publish to.
[Publish-target lookup](../protocol/mokly-login.md#publish-target-lookup)

## Generation

The pinned generators are `utoipa` 6.0.0 and `openapi-typescript` 7.13.0.
The app uses `openapi-fetch` 0.17.0 with the generated types. Run these commands
from the repository root:

```sh
cargo xtask openapi
cargo xtask openapi --check
cargo xtask openapi-lint
```

`cargo run -p mkc-api-contract` prints the document. `cargo xtask openapi`
runs it, writes the output to `docs/api/openapi.json`, and regenerates
`packages/app/src/api/generated/schema.ts`. Commit both files. Never hand-edit either output or hand-write frontend types
for backend data. The `--check` mode regenerates both without rewriting them
and reports the first differing line in either file. The `cloud-openapi`
suite runs that check.

The router registers the operations in the generated document. Root security
applies unless an operation explicitly sets
`security: []`. Schema examples are documentation only, not app fixtures.
The document marks deferred operations with `x-deferred: true`. A modifier
derives the marker from `Operation::implemented()` after merging the area
contracts. Implemented operations have no marker.

The `cloud-openapi-lint` suite runs `cargo xtask openapi-lint`. It reads the
JSON document and checks the error reason rules below, using `x-deferred` for
availability. Rust tests check operation coverage, security markers,
required fields, reason catalogues and serialized responses against their
schemas. Validate structural OpenAPI changes with
`npx @redocly/cli lint --extends minimal docs/api/openapi.json` too.

Related contracts: [Navigation](../protocol/cloud/product-navigation.md),
[Viewer](../protocol/cloud/viewer.md),
[Viewer read model](../protocol/cloud/viewer-read-model.md),
[Comments](../protocol/cloud/screen-comments.md) and
[Approvals](../protocol/cloud/approvals.md).

## Error reason inventory

Rust operation contracts declare the `x-reasons` arrays. The generated `Error`
schema lists the complete supported and reserved inventory from `rpc-error`;
every implemented operation must declare its exact `x-reasons` subset. Every
value must exist in the Reason Catalogue table in `docs/protocol/cloud/rest-api.md`.
A reason whose catalogue row begins `Reserved:` or `Deferred:` appears only in
the inventory and on deferred operations, never on an implemented one, until
the change that emits it rewrites its row. Descriptions that mention a reason
must quote it with backticks and include it in the inventory. The lint rejects
unknown values, malformed or empty inventories, uncatalogued backtick
identifiers in error reason descriptions, and reserved or deferred reasons
declared by an implemented route.

Protocol prose marks backticked error names with `reason`, `reasons`, `return`,
`returns` or `returned` immediately before the name. `cargo xtask openapi-lint`
checks these mentions against the REST catalogue on each page of
`docs/protocol/cloud/` that `scripts/split/public-paths.txt` names. On those
pages the lint also rejects known reason names misspelled with underscores.
`cargo mkc-xtask protocol-lint` checks the other cloud pages. See the
private task runner guide (`crates/mkc-xtask/README.md#policies`).
Other code spans can identify crate names, fields and mockup IDs. The REST table's
code column contains standard `rpc-error` codes.

The anonymous-read capability of each operation must agree with the GET
operations' optional or empty security requirements in the document; Rust
tests check it. [Viewer read model](../protocol/cloud/viewer-read-model.md) owns the
visibility boundary of the viewer reads, and the GitHub and Stripe webhook
operations declare `security: []` without being anonymous reads.

## Error data

The `Error` schema's `error` object is a `oneOf` keyed by `reason`. Each
reason that carries `data` has a closed variant that requires it, typed by a
named Rust schema. Read the variants and their data schemas in the `Error`
schema of the [OpenAPI document](./openapi.json). `reason_data.rs`, under
[Key Code](#key-code), pairs each data type with its reasons. The last variant
lists every other reason and has no `data`.
Endpoint validation checks the `data` of each error body against its reason. A Rust
contract test checks that every `ApiError` variant with data has its type in
the document. The generated client types `data` by reason, so the app narrows
it by `reason` and never hand-writes it. The
[REST catalogue](../protocol/cloud/rest-api.md#reason-catalogue) records the data of
each reason.

## Workspace Plan And Installation Context

The document defines `Workspace`, with its `plan` and
`githubInstallationState` fields, and `Project`, with `publishingAllowed` and
`agentMinutesSpent`. It also defines `Billing`, `AgentPool`,
`SetAgentOverageLimit`, `CheckoutSession` and `PortalSession`. The billing
operations cover the read, overage limit,
Checkout, Portal and webhook. Read their shapes in the
[OpenAPI document](./openapi.json). Their semantics are in
[Platform model](../protocol/cloud/platform-model.md),
[GitHub App](../protocol/cloud/github-app.md) and [Billing](../protocol/cloud/billing.md).

## Viewer Client Contract

Field shapes, nullability, enums and the shared `EntryPath` schema are read
from the [OpenAPI document](./openapi.json), not restated here.

Keep the typed client reason list in `packages/app/src/api/reasons.ts` aligned with
the generated `Error` inventory. The app logic tests compare these inventories
and check each reason against the REST catalogue. They also compare the
reasons that `packages/app/src/api/error-data.ts` parses `data` for with the
variants that carry it.

### Key Code

- [`src/openapi/`](../../crates/mkc-api-contract/src/openapi/) in
  `mkc-api-contract` holds one `#[utoipa::path]` stub per operation, grouped
  by area.
  [`src/openapi/document.rs`](../../crates/mkc-api-contract/src/openapi/document.rs)
  holds the root `ApiDoc` that combines their documents.
- [`src/openapi/reason_data.rs`](../../crates/mkc-api-contract/src/openapi/reason_data.rs)
  pairs each error data type with the reasons that carry it.
  [`src/openapi/error.rs`](../../crates/mkc-api-contract/src/openapi/error.rs)
  builds the `Error` variants from that table.
- [`src/main.rs`](../../crates/mkc-api-contract/src/main.rs) is the binary that
  prints the document.
- The Rust views and input types derive `ToSchema`. The
  [contract crate guide](../../crates/mkc-api-contract/README.md#key-code)
  names their entry points.
- The [xtask generator](../../xtask/README.md#quick-start) writes the contract
  crate's OpenAPI document and regenerates the app client.
- [`packages/app/src/api/generated/schema.ts`](../../packages/app/src/api/generated/schema.ts)
  provides the generated paths and components consumed by the
  [app client](../../packages/app/README.md#key-code).
- [`packages/app/src/api/error-data.ts`](../../packages/app/src/api/error-data.ts)
  derives the app's `ApiErrorData` from the generated `Error` variants and
  parses the `data` of each reason.
