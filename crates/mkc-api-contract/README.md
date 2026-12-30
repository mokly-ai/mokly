# mkc-api-contract

The public HTTP contract of the Mokly Cloud API. The crate holds Rust request
and response types, OpenAPI parameter declarations, error reasons and the
typed `/v1` operation inventory. It writes the
[OpenAPI document](../../docs/api/openapi.json). The private `mkc-api`
(`crates/mkc-api/README.md`) serves the routes of this contract, and the app generates its client types
from the document that this crate writes. Depend on it to read or produce the
wire types of the API. It holds no server logic, and of the Mokly Cloud crates
it uses only `mkc-domain`, `mkc-live-interface` and `mkc-mokly-contract`. Its
licence is MIT.

## Responsibilities

- Document the parameters, request bodies and responses of each operation.
  Provide Rust wire types for the structured bodies and responses.
- Own `ApiError`, the reason catalogue: each reason with its `rpc-error` code,
  log severity, client message and typed `data`.
- Own `Operation`, the typed operation IDs, with the classification that the
  document and the server share.
- Write the OpenAPI document, so that the document and the app client need no
  server crate.

## What This Crate Does

`openapi::document::ApiDoc` merges the operation contracts of each area in a
stable order. Then it closes the tagged schemas, marks each operation that
`Operation::implemented()` refuses as `x-deferred`, adds the security schemes
and the licence, and points every `Set-Cookie` answer header at one shared
header component.

`utoipa` does not close the variants of a tagged enum that says
`deny_unknown_fields`. So `ApiDoc` closes each object variant of every `oneOf`
in the component schemas that has no rule of its own for other fields. The
variants of `ServerSignal`, `PresenceSignal` and `PresenceEvent` stay open,
because the readers of the
[live channel](../../docs/protocol/cloud/live-channel.md) accept unknown fields
during a rollout. A variant that wraps another schema also stays open, because
`utoipa` writes it as an `allOf`.

`openapi::writer::write` writes the document as pretty JSON with one final
newline. The `mkc-api-contract` binary and the `openapi` command of `mkc-api`
both call it, so both print the same bytes. `openapi::operations::operations`
visits every operation of a path item; the route contract of `mkc-api` uses it
to check the routes against the document before it registers them.

`error::ApiError` holds the generic reasons and delegates six areas to
`AgentSessionError`, `BuildError`, `ConnectError`, `GitHubError`,
`SignInError` and `UploadError`. `error_data` holds the typed `data` of the
conflict and precondition reasons. A refused domain value converts into the
validation reason. Each other translation of a server error into `ApiError`,
and the HTTP status of each reason, belong to `mkc-api`.

`Operation` parses an operation ID of the document. Its methods classify the
inventory: the implemented operations, the reads that need no session, the
optional configuration that an operation needs, the WebSocket, upload and
OAuth operations outside JSON dispatch, the body limit and the headers that a
webhook needs once. The route scope map gives each operation the scope of
[`mkc_domain::scopes`](../mkc-domain/README.md) that it requires, and says
whether an API key or an OAuth access token can call it. The document and the
authorization check of `mkc-api` both read it.

The answer types live beside the area that they describe: `views` for the
account, workspace, project, grant, API key, OAuth and publish-target
resources, and the `builds`, `viewer`, `comments`, `agent_sessions`,
`agent_logins`, `billing`, `github` and `connect` modules for their areas. `input` and
`project_input` hold the account, workspace and project inputs.
`payload::Page` is the envelope for common cursor-paged lists.
Read the query parameters and response schema for each operation in the
[OpenAPI document](../../docs/api/openapi.json) or through `ApiDoc::openapi()`.
`mkc-api` maps stored rows into response types.

The document bytes depend on the key order of the schemas that `serde_json`
builds, so the crate turns on the `preserve_order` feature of `serde_json`
itself. Then a build of this crate alone writes the same document as a build
of the whole workspace.

The `test-support` feature exposes the test helpers that the tests of this
crate and of `mkc-api` share: the response validator, one error of every
reason, the read of an operation's security requirement and the list of the
response fields that serde leaves out.

## Quick Start

```sh
cargo run -p mkc-api-contract > /tmp/openapi.json
cargo xtask openapi          # writes docs/api/openapi.json and the app client
cargo xtask openapi --check  # compares both without writing
```

```rust
use mkc_api_contract::openapi::document::ApiDoc;
use mkc_api_contract::operation::Operation;
use utoipa::OpenApi;

let document = ApiDoc::openapi();
assert!(document.paths.paths.contains_key("/v1/health"));
assert!(Operation::parse("getHealth").is_ok_and(Operation::anonymous_read));
```

## Development

```sh
cargo nextest run -p mkc-api-contract
cargo clippy -p mkc-api-contract --all-targets --all-features -- -D warnings
cargo xtask openapi --check
cargo xtask openapi-lint
```

`utoipa` turns the doc comment of a schema type, field or variant, and of an
operation contract, into a description in the document. A doc comment change
there is a document change: run `cargo xtask openapi` and commit the document
and the app client with it. A schema type whose items have no doc comment
carries `#[expect(missing_docs, ...)]` in place of one. The order of the paths
and schemas follows the registration order, so keep the merge order of
`ApiDoc` and of each area's `Doc`, and give each operation contract its tag.

The contract tests check the operation inventory, the deferred markers, the
security of the anonymous reads, the declared reasons, the closed error
variants and their `data`, the required and nullable fields, and the
validator itself. `mkc-api` keeps the tests that need its routes, its
response rendering or its server values.

### Key Code

- [lib.rs](./src/lib.rs) — the module root.
- [main.rs](./src/main.rs) — the binary that prints the document, which `cargo xtask openapi` runs.
- [openapi/document.rs](./src/openapi/document.rs) — `ApiDoc`, which merges the area contracts, schema adapters, security schemes and deferred types.
- [openapi/writer.rs](./src/openapi/writer.rs) — `write`, the one writer of the document's bytes.
- [openapi/metadata.rs](./src/openapi/metadata.rs) — the licence and the security schemes, and the deferred operation markers from `Operation::implemented()` after the area merges.
- [openapi/operations.rs](./src/openapi/operations.rs) — `operations`, the traversal of every operation of a path item, additional methods included.
- [openapi/parameters.rs](./src/openapi/parameters.rs) — shared header and pagination parameters for the operation contracts.
- [openapi/responses.rs](./src/openapi/responses.rs) — the shared `ErrorResponse` component for standard operation failures.
- [openapi/session_cookie.rs](./src/openapi/session_cookie.rs) — `SessionCookie`, which points every declared `Set-Cookie` answer header at one shared component for the cookie attributes.
- [openapi/tagged.rs](./src/openapi/tagged.rs) — `ClosedTaggedVariants`, which closes each object variant without a rule for other fields, and names the live messages that stay open.
- [openapi/account.rs](./src/openapi/account.rs) — the browser session, sign-in and account contracts.
- [openapi/api_keys.rs](./src/openapi/api_keys.rs) and [openapi/publish_targets.rs](./src/openapi/publish_targets.rs) — key creation, listing, revocation and publish-target lookup.
- [openapi/oauth.rs](./src/openapi/oauth.rs) — OAuth discovery, MCP resource metadata, outside app registration and lookup, browser approval, token exchange, and Signed-in apps.
- [openapi/builds.rs](./src/openapi/builds.rs) — the five cloud build contracts, including member-only reads with anonymous `not-found` transport.
- [openapi/comments.rs](./src/openapi/comments.rs) — the seven screen comment operations and their declared reasons.
- [openapi/live.rs](./src/openapi/live.rs) — the project WebSocket operation and message components.
- [openapi/configuration.rs](./src/openapi/configuration.rs) — the contract of the public configuration answer.
- [openapi/connect_request.rs](./src/openapi/connect_request.rs), [connect/views.rs](./src/connect/views.rs) and [openapi/connect.rs](./src/openapi/connect.rs) — `ExchangeRequest`, the schema of a version 1 exchange body, whose `linkVersion` can be any positive integer, `LinkGrant`, its answer, whose `Debug` output shows no field, and the `exchangeConnectCode` and `openConnectLink` contracts with their declared reasons.
- [openapi/agent_sessions.rs](./src/openapi/agent_sessions.rs), [openapi/agent_session_tabs.rs](./src/openapi/agent_session_tabs.rs), [openapi/agent_branch_readers.rs](./src/openapi/agent_branch_readers.rs), [openapi/agent_branch_list.rs](./src/openapi/agent_branch_list.rs), [openapi/agent_pull_requests.rs](./src/openapi/agent_pull_requests.rs), [openapi/agent_file_diffs.rs](./src/openapi/agent_file_diffs.rs) and [openapi/screen_grants.rs](./src/openapi/screen_grants.rs) — the agent branch and session contracts with their reasons.
- [openapi/agent_attachments.rs](./src/openapi/agent_attachments.rs) defines the attachment upload and read contracts. [agent_sessions/attachments.rs](./src/agent_sessions/attachments.rs) defines the metadata that the upload response and message events share.
- [agent_sessions/context.rs](./src/agent_sessions/context.rs) defines `AgentMessageContext`, the context that the message bodies take and that message events give, and its checks, which refuse a broken context with `validation-failed`.
- `Operation::rpc_error()` gives an error its operation's client message. The attachment upload and feedback use this conversion for their own wording. [attachment_upload_error.rs](./src/attachment_upload_error.rs), [feedback_error.rs](./src/feedback_error.rs)
- `SendFeedback` is the request of [feedback](../../docs/protocol/cloud/feedback.md), with the limits that the server enforces and a `Debug` that prints no words and no file. [feedback.rs](./src/feedback.rs)
- [openapi/deferred/](./src/openapi/deferred/) — request and answer types for deferred approval operations.
- [openapi/error.rs](./src/openapi/error.rs), [openapi/reason_data.rs](./src/openapi/reason_data.rs) and [openapi/reasons.rs](./src/openapi/reasons.rs) — the error envelope as one closed variant per data type, keyed by `reason`, the pairs of each data type with its reasons, and the reason spellings of the operation contracts.
- [operation.rs](./src/operation.rs) and [operation_policy.rs](./src/operation_policy.rs) — `Operation`, the typed operation IDs, and their classification; `anonymous_read()` names the reads that need no session.
- [optional_configuration.rs](./src/optional_configuration.rs) — `OptionalConfiguration`, the runtime configurations that groups of operations need.
- [route_scope.rs](./src/route_scope.rs) — `Operation::require_scope` applies the exhaustive route scope mapping to a verified credential; `accepts_api_key` and `accepts_oauth_access` give the bearer credentials of each operation.
- [error.rs](./src/error.rs) — `ApiError` and `Result`, with the delegated [agent_session_error.rs](./src/agent_session_error.rs), [build_error.rs](./src/build_error.rs), [connect_error.rs](./src/connect_error.rs), [github_error.rs](./src/github_error.rs), [sign_in_error.rs](./src/sign_in_error.rs), [thread_error.rs](./src/thread_error.rs) and [upload_error.rs](./src/upload_error.rs) reason catalogues; `UploadError::UnsupportedVersion` carries the fixed 426 message.
- [error_data.rs](./src/error_data.rs) — the typed `data` of the conflict and precondition reasons.
- [value_error.rs](./src/value_error.rs) — a refused domain value as the `validation-failed` reason.
- [payload.rs](./src/payload.rs) — `Page`, the envelope for common cursor-paged lists with its required, nullable `nextCursor`.
- [views/](./src/views/) — account, workspace, project, grant, API key, OAuth and publish-target response types. The types define the component names and required nullable fields.
- [builds/](./src/builds/) — the build answers and enums, the `HistoryEntry` row of [Viewer history](../../docs/protocol/cloud/viewer-history.md#listhistory), the build reference and the log window query.
- [viewer/](./src/viewer/) — viewer response types and publication failure codes. Viewer responses use the shared `PublicationState` from `mkc-domain`.
- [comments/](./src/comments/) — screen comment requests, responses and filters. Its validators check the request form before the server checks the anchor against a publication.
- [threads/](./src/threads/) — the [thread](../../docs/protocol/cloud/threads.md) inputs, their checks, the list filter and the answers.
- [agent_sessions/](./src/agent_sessions/) — the agent branch, session, event, credit, screen grant and file diff answers, and the session inputs.
- [agent_logins/](./src/agent_logins/), [billing/](./src/billing/) and [github/](./src/github/) — the login, billing and GitHub inputs and answers.
- [test_support/](./src/test_support/) — the helpers of the `test-support` feature.

### Related Docs

- [API contract guide](../../docs/api/README.md)
- [REST API](../../docs/protocol/cloud/rest-api.md), with the reason catalogue
- [Screen comment routes](../../docs/protocol/cloud/screen-comments-routes.md)
- [Repository layout](../../docs/protocol/repository-layout.md)
- [Architecture: Public Components](../../docs/architecture/cloud-public-components.md#public-crates)
