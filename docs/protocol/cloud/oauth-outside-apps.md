# OAuth For Outside Apps

This is the sub-contract of the [OAuth server](./oauth-server.md) for apps that
Mokly did not make. An outside app is any client that is not a
[known client](./oauth-server.md#known-clients), such as Claude, ChatGPT,
Cursor or Capy. It signs in to use the [MCP endpoint](./mcp-endpoint.md), and
its tokens open nothing else. Every rule of the OAuth server applies, except
where this page says otherwise.

Decision: any app may ask for access, because each new tool would otherwise
wait for Mokly. The person decides on the
[approval page](./oauth-pages.md#outside-apps). Rejected: a fixed list of named
apps, and client documents alone, because some tools can only register.

## Client Identity

An outside app names itself in one of two ways. Both kinds are public clients:
they hold no secret, and PKCE with `S256` proves each code.

### Client Documents

A `client_id` that is an HTTPS address is a
[client ID metadata document](https://datatracker.ietf.org/doc/draft-ietf-oauth-client-id-metadata-document/).
The address has a path other than `/`, and no user information, fragment, port
or dot segment, percent-encoded or not. The server reads the document when the
approval page asks for the client, and again at **Allow**. It keeps no copy.

The read uses HTTPS and refuses each address that is not public, also after the
name resolves. It follows no redirect. It ends after 5 seconds or 64 KiB. The
document is a JSON object that meets these rules:

- `client_id` equals its address exactly.
- `client_name` and `redirect_uris` follow the rules of
  [registration](#registration).
- `token_endpoint_auth_method` is `none` or absent.

The server ignores the other fields. The public repository holds a list of the
addresses of the apps that Mokly has checked.

### Registration

`POST /v1/oauth/register` follows
[RFC 7591](https://www.rfc-editor.org/rfc/rfc7591) for an app that has no client
document. It is anonymous and takes a JSON object of at most 16 KiB:

| Field           | Rule                                                                                                                                            |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `client_name`   | Required. The server removes control, direction and invisible characters, trims it, and cuts it to 100 UTF-8 bytes. An empty result is refused. |
| `redirect_uris` | Required. One to 10 [redirects](#redirects), each at most 2,048 bytes.                                                                          |

The server ignores the other fields. It answers 201 with `client_id`,
`client_id_issued_at`, `client_name`, `redirect_uris`, and the grant types,
response type and authentication method that it uses for every client. An app
that asks for a secret gets `token_endpoint_auth_method` `none`, as RFC 7591
allows. A refused redirect answers 400 `invalid_redirect_uri`. Every other
refusal answers 400 `invalid_client_metadata`. No route returns or changes a
registration. Only the [read of the app](#what-the-server-says-about-an-app)
gives its name and the host of a redirect.

A registration proves nothing, so a registered app is never a checked app.

## Redirects

An outside app may use these redirects:

- An HTTPS address.
- A loopback address: `http` with the host `127.0.0.1`, `[::1]` or `localhost`.
- A private scheme with a host, such as
  `cursor://anysphere.cursor-mcp/oauth/callback`.

No redirect has user information or a fragment. The server and the app read one
public list of refused schemes, and compare in lowercase. It holds the schemes
that a browser runs or shows, such as `javascript`, `data`, `blob` and `file`,
the schemes that start a tool of the operating system, such as `intent` and each
scheme that starts with `ms-`, and the schemes of Mokly.

A redirect of a request must equal one that the app gave. The port of a
loopback address is the exception, as for the
[known clients](./oauth-server.md#known-clients).

## What The Server Says About An App

`GET /v1/oauth/client`, operation `getOAuthClient`, tells the approval page
about one outside app. It takes `clientId` and `redirectUri`, and only a
browser session may call it. It answers:

| Field      | Value                                                                      |
| ---------- | -------------------------------------------------------------------------- |
| `name`     | The name that the app gave                                                 |
| `host`     | The host of an HTTPS redirect, or null for an app on the person's computer |
| `verified` | True for a checked app with an HTTPS redirect                              |

Decision: an app with a loopback or private-scheme redirect is never verified,
because any program on the computer can use its client document. The host is
that of the redirect, because the code goes there.

A client or a redirect that breaks the rules above answers 404 `not-found`. A
document that the server cannot read, because of a time limit, a connection or
a 5xx answer, returns 503 `unavailable`.

## Authorization Of An Outside App

The [authorization request](./oauth-server.md#authorization-request) of an
outside app differs in these points:

- `redirect_uri` is required.
- `scope` is optional. An outside app can hold `projects:read`,
  `publications:read`, `reviews:read` and `threads:write` only. The server
  drops every other scope that the app asks for, and grants all four when the
  request names no scope. A request that names only other scopes gets `invalid_scope`.
- `resource` may name the [endpoint](#resource).
- The approval carries `client_name`, the name that the page showed. The API
  refuses it when the app now gives another name, and the page then reads the
  app again.
- The server ignores a parameter that it does not know, `device_label`
  included.

The approval API answers each request that breaks these rules with 400
`validation-failed`, as for a [known client](./oauth-server.md#authorization).

Decision: other scopes are dropped, because an app can ask for every scope that
the discovery lists. A refusal would then stop it with no way to go on.

Decision: an outside app can create threads, because a thread is a name and a
branch, and it starts nothing. An app that wants less asks for less. Rejected:
reads alone, because an agent could then not hand its work to Mokly, and
[`agents:write`](./scopes.md#scope-list), because it starts Claude.

## Resource

The resource of the endpoint is its address, `/mcp` on the API origin.
`GET /.well-known/oauth-protected-resource/mcp`, operation
`getMcpResourceMetadata`, answers the metadata of
[RFC 9728](https://www.rfc-editor.org/rfc/rfc9728) and needs no credential:
`resource`, `authorization_servers` with the issuer, `scopes_supported` with the
four scopes, `bearer_methods_supported` with `header`, and `resource_name`
`Mokly`.

A login of an outside app always names the endpoint as its resource, also when
the app sends no `resource`. The authorization request, the code exchange and
the refresh accept a `resource` that equals the address of the endpoint. Any
other value, and any `resource` of a known client, gets `invalid_target` from the
page and the token route.

The endpoint accepts only an access token that names it. Every REST route
answers such a token as it answers an unknown one. Decision: one token opens one
side only, so an app that a person connected to the endpoint cannot use the
REST API. Rejected: a refusal of its own, because it tells the caller that the token
is live.

## Tokens And Logins

The token answer of an outside app holds neither `account` nor
`login_expires_at`, because the approval page does not name the email address
as something that the app gets.

A login keeps the app's name, its host and its redirect kind from **Allow**. It
has no device label. [Signed-in apps](./settings-mockups.md#api-keys-and-signed-in-apps)
shows them and revokes the login.

A registration ends 30 days after its last login ended, or 30 days after it was
made when it has no login. After that the token and revoke routes answer
`invalid_client`, and the read of the app answers 404 `not-found`.
Decision: registrations end, because an app can register again at each sign-in.

## Rate Limits

The registration route and `getOAuthClient` each have the
[admission](./oauth-server.md#rate-limits) of the token route. A refused
registration has the body `{"error": "temporarily_unavailable"}`.
