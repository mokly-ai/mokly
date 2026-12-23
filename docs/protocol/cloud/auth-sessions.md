# Authentication And Sessions

Status: Google sign-in does not exist yet. The private plan Google sign-in (`plans/google-sign-in.md` of `mokly-ai/mokly-cloud`) adds its routes in Milestone 3 (`plans/google-sign-in.md#milestone-3-public-api-contract`) and its exchange in Milestone 4 (`plans/google-sign-in.md#milestone-4-server`).

Email sign-in and sign-up share one flow. [GitHub sign-in](./github-sign-in.md)
links by verified primary email, and [Google sign-in](./google-sign-in.md)
links by an address that Google marks as verified. Both use the same session
policy. Previews add
one [shared password](./preview-sign-in.md). The web app keeps the session
cookie. The desktop app and the CLI sign in through the
[OAuth server](./oauth-server.md) and send
[bearer credentials](#bearer-credentials). The
[API document](../../api/openapi.json) owns transport shapes.

## Magic Links

`POST /v1/auth/magic-links` accepts a normalized email and optional `returnTo`.
It always follows the same storage and delivery path for existing and new
addresses. A successful request returns 202 with a fresh request ID and
`resendAfter`; it never returns an account-existence flag. Provider failure
returns a safe 500 `internal-error` for either kind of address. No user is created at issue.

The link expires after 15 minutes. Issuing a
new link does not extend older links; each is independently single-use.
Admission uses persistent fixed windows: at most one request per email per
60 seconds and 20 per peer IP per 60 seconds. Rejected admissions return 429
and a positive `Retry-After` in seconds, without inspecting account existence.
Failed delivery does not refund admission, and retry is available after the reported delay.

The email URL is `<app-origin>/auth/email/callback#token=<secret>` for every
admitted Origin. Its fragment keeps the credential out of HTTP access logs and
referrers. The application removes it from the address before its router
starts, and the
provider-scoped landing exchanges it using `POST /v1/auth/callback`, as defined in
[Authentication callbacks](./auth-callbacks.md).
The exchange requires an admitted Origin; GET never consumes a
link, so mail scanners cannot sign in. Unknown or malformed links return `magic-link-invalid`;
unused expired links return `magic-link-expired`; consumed links return
`magic-link-used`, even after expiry. Concurrent exchanges of one link yield
one session and one typed used-link response. Seven days after expiry by
default, an expired or used link becomes unknown.

## Preview Sign-In

A preview signs one shared account in with a shared preview password, which
`POST /v1/auth/preview` checks against a slow verifier, only under the
`preview_sign_in` capability that production never grants.
[Preview sign-in](./preview-sign-in.md) defines the exchange and the
configuration answer. Preview sign-in: server
(`docs/protocol/cloud/preview-sign-in-server.md`) defines the account settings
and the verifier. The exchange issues sessions exactly as this page defines.

## Bearer Credentials

An OAuth access token or an API key authenticates a request with
`Authorization: Bearer`. [OAuth server](./oauth-server.md#tokens) defines the
access tokens, and [API keys](./api-keys.md) defines the keys. Each bearer
passes the check point of [Scopes](./scopes.md#the-check-point), as the
session does. A bearer request needs no CSRF token and no admitted Origin,
because the browser never sends a bearer by itself. A refused bearer request
answers with the `rpc-error` envelope and carries no
`WWW-Authenticate` header. Decision: no challenge header, because the API
keeps one error envelope. Rejected: the `WWW-Authenticate` challenge of
RFC 6750.

The desktop app signs in with the known client `mokly-desktop`, as
[Desktop sign-in](./desktop-sign-in.md) defines, and holds no session cookie.
[Scopes](./scopes.md) records why the web app keeps its cookie.

## Sessions

The response sets `mkc_session=<random secret>; Path=/; Secure; HttpOnly;
SameSite=Lax; Max-Age=2592000`. There is no Domain attribute. Every exchange,
rotation with `POST /v1/session` and clearing with `DELETE /v1/session` use
these attributes. Cookies stay Secure in development too.
The absolute lifetime is 30 days; idle lifetime is seven days. Successful
authentication records activity only when
the last recorded activity is older than five minutes.
[Live channel](./live-channel.md#access-checks) upgrades and periodic checks
record no session activity. Idle expiry is the last recorded activity plus
seven days. The five-minute activity interval never extends the absolute
deadline.
At either boundary (`now >= deadline`) authentication fails with 401 `session-expired`. Unknown or revoked credentials
return 401 `unauthenticated`.

`GET /v1/session` returns the user and the workspace IDs of the user's current
memberships. A browser session holds every scope and also receives its
session-bound CSRF token. A bearer needs `account:read` and receives no CSRF
token. A verified bearer without `account:read`, including a project API key,
receives 403 with reason `scope-missing`. `POST` and `DELETE /v1/session` refuse
a bearer with `validation-failed`. The answer of `GET /v1/session` and every
auth/token response use `Cache-Control: no-store`.
`POST /v1/session` rotates the credential and CSRF token, preserving the
absolute deadline, invalidating the old credential atomically. A successful
magic-link, preview, GitHub or Google exchange also revokes a supplied existing
session before issue.
`DELETE /v1/session` revokes it and clears the cookie using the same attributes.
Invalid credentials never create a replacement session.

## CSRF, Origins And Redirects

Every mutation that the session cookie authenticates requires both `Origin`
equal to the configured app origin (scheme, host and port), or to the desktop
origin when the deployment admits the desktop app, and `X-CSRF-Token` equal
to the session's CSRF token. Missing/mismatched values
return `csrf-rejected` (403). Public magic-link issue and callback require Origin
but cannot require a session CSRF token, and so do the Google sign-in start
and callback. The API's CORS admits only those
explicit origins, echoing the matching one with `Vary: Origin`, with the
supported methods and the CSRF, content-type and authorization headers. It
permits credentials for the app origin only. The desktop origin gets CORS
without credentials, because the desktop app sends bearer tokens and no
cookie. Never reflect arbitrary origins.

The API and the catalogue server share that exact set of admitted origins.
The catalogue server keeps credentials for both origins, as
Catalogue delivery (`docs/protocol/cloud/catalogue-delivery.md#headers-and-cache`)
defines.

`returnTo` follows [Navigation](./product-navigation.md). The domain validator
receives the string after JSON has decoded the request body; canonical input is
already a `/`-prefixed path with an optional query whose own percent escapes
remain intact. It never decodes the complete canonical value. A wholly encoded
legacy value beginning `%2F` may receive one compatibility decode before the
same validation; no other outer encoding is accepted.

Validation removes a literal fragment, checks a decoded copy of the path for
route safety, and preserves the accepted path and query text unchanged.
It rejects malformed escapes, invalid UTF-8, controls, unsafe or double-encoded
path delimiters and dot segments, site routes, account-entry and callback loops,
and credential query keys (`token`, `secret`, `code`, `session`) after strict
form decoding of each key. Query values are not decoded or serialized for
storage, so accepted query text survives the issue and exchange round trip
byte for byte. Invalid, absent or rejected values become `/dashboard`. The
normalized destination is stored with the magic link, the GitHub flow or the
Google flow and returned by the exchange; no caller-supplied callback redirect
overrides it.
API authorization still applies after navigation. The site and app share one
public origin in production; main-preview uses a separate app host. The API
has its own configured origin.

## Tokens

Human passwords are not accepted, except the [preview password](./preview-sign-in.md),
which only a preview accepts. Hashes never appear in resource DTOs.
Tokens and email delivery (`docs/protocol/cloud/auth-sessions-server.md#tokens-and-email-delivery`)
gives the server rules.

Related: [Platform](./platform-model.md), [REST](./rest-api.md).
