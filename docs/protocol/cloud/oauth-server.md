# OAuth Server

Status: The approval page serves no outside app yet, and it sends no `iss` to a redirect. The private plan Remote MCP server (`plans/remote-mcp-server.md` of `mokly-ai/mokly-cloud`) adds both in Milestone 5 (`plans/remote-mcp-server.md#milestone-5-the-approval-page-and-signed-in-apps`).

Mokly Cloud runs an OAuth 2.1 authorization server for its own known clients
and for the apps that a person connects. A login acts as its user, limited by
its [scopes](./scopes.md). [OAuth for outside apps](./oauth-outside-apps.md)
defines how an app that Mokly did not make names itself, and what it may ask
for. The server adds no OpenID Connect. The web app keeps its `HttpOnly`
session cookie, as [Authentication and sessions](./auth-sessions.md#sessions)
defines. [OAuth pages](./oauth-pages.md) defines the approval page and the
code page, and the [CLI login contract](../mokly-login.md) defines the CLI
side.

OAuth server implementation
(`docs/protocol/cloud/oauth-server-storage.md#implementation`) records the
choice of authorization server.

## Known Clients

| Client ID       | Name      | Redirects                                                                   | Scopes it may ask for        |
| --------------- | --------- | --------------------------------------------------------------------------- | ---------------------------- |
| `mokly-cli`     | Mokly CLI | `http://127.0.0.1:{any port}/callback`, and `/oauth/code` on the app origin | Every scope but `keys:write` |
| `mokly-desktop` | Mokly app | `mokly://auth/desktop/callback`                                             | Every scope                  |

Both clients are public: they hold no secret, and PKCE with `S256` proves
each code. The loopback redirect of `mokly-cli` accepts any port, as
[RFC 8252](https://www.rfc-editor.org/rfc/rfc8252) allows. Every other
redirect matches exactly. The list is fixed, and no route adds to it.
The app checks a request before **Allow** against the same list of known
clients that the server enforces. OAuth client registrations
(`docs/protocol/cloud/oauth-server-storage.md#known-clients`) give the
server's side.
`mokly-desktop` may ask for every scope, because the desktop app is the whole
product. Decision: Mokly's own clients in a list, apart from the outside
apps, because only they may hold more than the two read scopes. Rejected: the
CLI only.

## Discovery

`GET /.well-known/oauth-authorization-server` on the API origin answers the
metadata of [RFC 8414](https://www.rfc-editor.org/rfc/rfc8414). It needs no
credential.

| Field                                            | Value                                     |
| ------------------------------------------------ | ----------------------------------------- |
| `issuer`                                         | The API origin                            |
| `authorization_endpoint`                         | `/oauth/authorize` on the app origin      |
| `token_endpoint`                                 | `/v1/oauth/token` on the API origin       |
| `revocation_endpoint`                            | `/v1/oauth/revoke` on the API origin      |
| `registration_endpoint`                          | `/v1/oauth/register` on the API origin    |
| `client_id_metadata_document_supported`          | `true`                                    |
| `authorization_response_iss_parameter_supported` | `true`                                    |
| `response_types_supported`                       | `["code"]`                                |
| `grant_types_supported`                          | `["authorization_code", "refresh_token"]` |
| `code_challenge_methods_supported`               | `["S256"]`                                |
| `token_endpoint_auth_methods_supported`          | `["none"]`                                |
| `scopes_supported`                               | The [scope list](./scopes.md#scope-list)  |

## Authorization Request

The approval page takes the request of RFC 6749 with PKCE in its query:
`response_type`, `client_id`, `redirect_uri`, `scope`, an optional `state`,
`code_challenge`, `code_challenge_method`, and the optional `device_label`.
`redirect_uri` is required for `mokly-cli`, because it has more than one
redirect.

The page shows its invalid state, and sends nothing, when `client_id` names
no client or `redirect_uri` is not a redirect of that client. RFC 6749
forbids a redirect for these two errors. The page sends every other request
error to the redirect, with `error` and the `state` of the request:

| Request                                                                                      | Error                       |
| -------------------------------------------------------------------------------------------- | --------------------------- |
| A missing, repeated or malformed parameter other than `scope`, or a method other than `S256` | `invalid_request`           |
| A `response_type` other than `code`                                                          | `unsupported_response_type` |
| A missing or unknown scope, or a scope beyond the client                                     | `invalid_scope`             |
| A `resource` that the client may not name                                                    | `invalid_target`            |
| **Cancel** on the approval page                                                              | `access_denied`             |

The [outside app rules](./oauth-outside-apps.md#authorization-of-an-outside-app)
change the scope rule for an outside app.

Each answer that the page sends to a redirect carries `iss`, the issuer, as
[RFC 9207](https://www.rfc-editor.org/rfc/rfc9207) defines, so that a client of
many servers can tell which one answered.

Decision: each refusal reaches the client. Reason: a waiting CLI then stops at
once and can say why.

A client sends a device label, a name of its own choice, in `device_label`.
The CLI sends the host name of its computer, and the desktop app sends the
name of its computer, so that a person can tell two computers apart. The
server removes the label's control characters and cuts it to 100 UTF-8
bytes, as for the machine label of [`mokly connect`](../mokly-connect.md).
Another server ignores the parameter, as RFC 6749 allows. The server shows
the label only in Signed-in apps. The label proves nothing. OAuth login storage
(`docs/protocol/cloud/oauth-server-storage.md#logins`) defines how the API
keeps the label.

## Authorization

`POST /v1/oauth/authorizations` issues a code after **Allow**. It requires
the session, its CSRF token and an admitted Origin, as
[CSRF, origins and redirects](./auth-sessions.md#csrf-origins-and-redirects)
defines. It takes the request, the device label included, and checks it
again under the rules above. A request that breaks them returns
`validation-failed`. The page then opens the redirect with `code`, `iss` and
the `state` of the request.

A code is 64 lowercase hex digits. It is single use and
expires five minutes after issue. It binds the user, the client, the redirect
URI, the challenge, the scopes and the
[resource](./oauth-outside-apps.md#resource). Authorization code storage
(`docs/protocol/cloud/oauth-server-storage.md#authorization-codes`) defines
how the API makes and consumes a code.

## Tokens

`POST /v1/oauth/token` takes a form-encoded body, as RFC 6749 defines, for a
public client with PKCE `S256`. It accepts two grants:

- `authorization_code`, with `code`, `redirect_uri`, `client_id` and
  `code_verifier`. The exchange consumes the code only when it is unused,
  unexpired, bound to the client and the redirect, and bound to the `S256`
  challenge of the verifier. Concurrent exchanges of one code yield one token
  pair.
- `refresh_token`, with `refresh_token` and `client_id`.

Both grants accept the `resource` that the
[outside app rules](./oauth-outside-apps.md#resource) define.

The answer holds `access_token`, `token_type` `Bearer`, `expires_in`,
`refresh_token` and `scope`. It also holds two extra fields, as RFC 6749
allows: `account`, the email address of the login's user, and
`login_expires_at`, the 12-month end of the login as an RFC 3339 UTC time.
Decision: the token answer carries the account and the end. Rejected: an extra
read, because the CLI then needs a route of one receiver.

An access token is `mka_` plus 64 lowercase hex digits and lasts one hour. A
refresh token is `mkr_` plus 64 lowercase hex digits. Decision: opaque tokens,
so a revoke takes effect at once. Rejected: JSON Web Tokens, because a revoked
one stays valid until it expires. OAuth token storage
(`docs/protocol/cloud/oauth-server-storage.md#tokens`) defines how the API
makes and stores the tokens.

A request error answers 400 with the error shape of RFC 6749: `error`, and an
optional `error_description`. A `client_id` that is malformed or names no known
client and no registration gets `invalid_client`. The server does not read the
document of a [client address](./oauth-outside-apps.md#client-documents) here,
so an address that the code or the login does not bind gets `invalid_grant`. An
unknown, used or expired code, a verifier that does not match, a redirect or a
client that the code does not bind, and an unusable refresh token each get
`invalid_grant`. A refused `resource` gets `invalid_target`. Another grant type
gets `unsupported_grant_type`. Every other request error gets
`invalid_request`.

## Logins

Each approval creates one login. Its scopes are the scopes that the person
approved, within the scopes of its client. Its last use is the time of its
last code exchange or refresh. Before the first exchange, a login ends when
its one-use code expires. OAuth login storage
(`docs/protocol/cloud/oauth-server-storage.md#logins`) defines what the API stores.

Each refresh rotates the refresh token: the answer holds a new refresh token,
and the old one stops. A refresh token used a second time revokes its login.
A refresh token unused for 30 days is refused. Every token of a login is
refused after the 12-month end, which comes 12 months after **Allow**. An
access token stops at once when its login is revoked or ends. A lost
membership takes effect at once through the role checks.

Decision: a refresh token ends after 30 days without use, and every login
ends at the latest 12 months after **Allow**. Rejected: no end, and a fixed
end 30 days after **Allow**.

`GET /v1/account/logins` lists each login of the user that is not revoked
and has not ended: its client, its device label, its scopes and its last use.
For an outside app it gives the name, the host and whether Mokly has checked
the app, and its `deviceLabel` is null.
The list orders logins by last use, newest first, with unused logins last.
It breaks ties by approval time and then by login ID, both descending.
Its opaque cursor keeps that order across pages for the same user.
It marks the login of the calling access token with `current`, and a browser
session marks none. `DELETE /v1/account/logins/{loginId}` revokes a login of
the user at once. The list needs `keys:read`, and the revoke needs
`keys:write`. Decision: a login is a credential like a key, so a leaked CLI
token cannot revoke the other logins.

## Revoke

`POST /v1/oauth/revoke` follows [RFC 7009](https://www.rfc-editor.org/rfc/rfc7009).
It takes a form-encoded `token`, an optional `token_type_hint` and
`client_id`. Revoking a refresh token or an unexpired access token revokes
its login. The API treats an expired access token as an unknown token.
An unknown or revoked token gets 200, as RFC 7009 requires.
A request error uses the error shape of RFC 6749.

The token, revoke and registration routes need no session, CSRF token or
Origin, because public clients call them. They answer the desktop origin through CORS without
credentials.

## Rate Limits

The authorization, token and revoke routes each admit at most 20 attempts for
each selected peer IP in 60 seconds, in a fixed window. A refused
attempt answers 429 with a positive `Retry-After` in seconds. On the token and
revoke routes its body is `{"error": "temporarily_unavailable"}`. An attempt uses
admission once it passes the session, Origin, CSRF and body-shape checks that
its route makes. OAuth admission storage
(`docs/protocol/cloud/oauth-server-storage.md#rate-limits`) defines admission
persistence and peer IP selection.

## Pruning

OAuth pruning (`docs/protocol/cloud/oauth-server-storage.md#pruning`) defines
when the API removes its records.
