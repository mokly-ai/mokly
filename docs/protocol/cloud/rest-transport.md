# REST Requests And Responses

This is the transport sub-contract of [REST API](./rest-api.md).

JSON objects reject unknown fields. Invalid JSON, path IDs, cursors, body
limits and validation failures return the typed envelope, never Axum's plain
text rejection. JSON command bodies are limited to 16 KiB, except signed GitHub
and Stripe deliveries (2 MiB) and [feedback](./feedback.md#the-route) (10,000,000 bytes); streaming publication uploads use the separate limits in
[Publication upload exchange](./publication-upload-exchange.md). The
[attachment upload](./agent-sessions-attachments.md#the-upload-route) takes
the raw bytes of one file as `application/octet-stream`, up to 64,000,000
bytes. Publication
ingest (`docs/protocol/cloud/publication-ingest.md#request-admission`) gives the
server's admission limits. `Content-Type` must be
`application/json` for body-bearing commands other than the publication and attachment uploads. The OAuth token and revoke
routes take `application/x-www-form-urlencoded` instead, and answer their
request errors with the error shape of RFC 6749, as
[OAuth server](./oauth-server.md#tokens) defines. UUID path inputs are parsed
before store access. Entity generation uses UUID v7. The
[API surface](./rest-api-surface.md#implemented-surface) gives the order of the
credential and body checks of agent logins, agent branch and session starts and
agent session messages, and [Refusals](./screen-comments-routes.md#refusals)
that of the comment routes.

Lists return `items` and nullable `nextCursor`. List order defaults to
ascending record ID, with the last returned UUID as an opaque cursor. The
[viewer lists](./viewer-read-model.md) and
[Signed-in apps](./oauth-server.md#logins) use compound ordering keys and
scoped opaque cursors. All lists default to 50 items,
with minimum 1 and maximum 100; unknown/malformed parameters return 400.
Permission filtering happens before pagination. Nested IDs are always
scoped to their parent; an ID from another workspace/project cannot mutate
a sibling.

Versions use optimistic concurrency. A mismatch returns `version-conflict`
and `data.currentVersion`. Every write checks access again; no
caller-supplied role, inherited flag or owner ID is trusted. List and read
DTOs never carry stored credential hashes. API keys return their raw secret
once with 201; listing and revocation cannot recover it.

All responses include `Cache-Control: no-store` and `X-Request-ID`. The public
`rpc-error` crate owns error serialization and standard code/status mapping.
Internal causes never reach clients.

```json
{
  "error": {
    "code": "failed-precondition",
    "reason": "version-conflict",
    "message": "Refresh to see the latest changes.",
    "request_id": "01994f10-0000-7000-8000-000000000001",
    "data": { "currentVersion": 2 }
  }
}
```

The request ID is taken from `x-request-id` when present, otherwise generated
as a UUID; it is always echoed in the response header and every error body.
Callers should supply a UUID. Empty or non-text headers are treated as absent. Nonempty incoming text is preserved by the
upstream request-ID middleware, so clients treat correlation IDs as opaque.
The generated correlation UUID is independent of UUID v7 entity IDs. Request
IDs carry no authority and must never be used for authentication or deduplication.
CORS exposes `X-Request-ID` and `Retry-After` to the configured app origin
and, when the deployment admits the desktop client, to
`mokly-app://desktop`. The API echoes only an admitted origin and sends
`Vary: Origin`. It permits credentials for the app origin only, as
[CSRF, origins and redirects](./auth-sessions.md#csrf-origins-and-redirects) defines.

## Health

The public [health response](./rest-api-surface.md#implemented-surface)
remains provider-independent. It does not claim E2B readiness.
