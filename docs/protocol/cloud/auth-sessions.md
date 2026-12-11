# Authentication And Sessions

Status: The API takes a bearer only on the upload routes, and the desktop app still signs in with a desktop grant and a `SameSite=None` session cookie. [Milestone 3 of the OAuth login plan](../../../plans/oauth-login.md#milestone-3-scopes-at-the-check-point) adds the check point, [Milestone 4](../../../plans/oauth-login.md#milestone-4-api-keys) adds API keys, [Milestone 5](../../../plans/oauth-login.md#milestone-5-oauth-server) adds OAuth access tokens, [Milestone 6](../../../plans/oauth-login.md#milestone-6-bearer-on-the-live-channel-and-cors) gives the desktop origin CORS without credentials, [Milestone 9](../../../plans/oauth-login.md#milestone-9-the-desktop-app-on-oauth) moves the desktop app to OAuth, and [Milestone 10](../../../plans/oauth-login.md#milestone-10-remove-desktop-grants-and-the-desktop-cookie) removes desktop grants and the desktop cookie.

Email sign-in and sign-up share one flow. [GitHub sign-in](./github-sign-in.md)
links by verified primary email and uses the same session policy. Previews add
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

Generate 32 cryptographically random bytes, encode as 64 lowercase hex digits,
and store only the SHA-256 digest. The link expires after 15 minutes. Issuing a
new link does not extend older links; each is independently single-use.
Admission uses persistent fixed windows: at most one request per email per
60 seconds and 20 per peer IP per 60 seconds. Rejected admissions return 429
and a positive `Retry-After` in seconds, without inspecting account existence.
The API selects the client address using the trusted-proxy contract in
[REST](./rest-proxies.md#trusted-proxies); its default ignores forwarded headers.
Rate keys are hashed; counters are
updated atomically in the same transaction as link creation. Failed delivery
does not refund admission, and retry is available after the reported delay.

The email URL is `<app-origin>/auth/email/callback#token=<secret>` for every
admitted Origin. Its fragment keeps the credential out of HTTP access logs and
referrers. The application removes it from the address before its router
starts, and the
provider-scoped landing exchanges it using `POST /v1/auth/callback`, as defined in
[Authentication callbacks](./auth-callbacks.md).
The exchange requires an admitted Origin; GET never consumes a
link, so mail scanners cannot sign in. Consumption, user creation and session
issue are one transaction. Unknown or malformed links return `magic-link-invalid`;
unused expired links return `magic-link-expired`; consumed links return
`magic-link-used`, even after expiry. Retain the digest and consumption time
so concurrent exchanges yield one session and one typed used-link response.
The authentication pruning job removes links seven days after expiry by
default, after which their credentials become unknown. Used links follow the
same window so replay stays distinguishable during that period.

## Preview Sign-In

A preview signs one shared account in with a shared preview password, which
`POST /v1/auth/preview` checks against a slow verifier, only under the
`preview_sign_in` capability that production never grants.
[Preview sign-in](./preview-sign-in.md) defines the account settings, the
verifier, the exchange and the configuration answer. The exchange issues
sessions exactly as this page defines.

## Bearer Credentials

An OAuth access token or an API key authenticates a request with
`Authorization: Bearer`. [OAuth server](./oauth-server.md#tokens) defines the
access tokens, and [API keys](./api-keys.md) defines the keys. Each bearer
passes the check point of [Scopes](./scopes.md#the-check-point), as the
session does. A bearer request needs no CSRF token and no admitted Origin,
because the browser never sends a bearer by itself. A request that carries
both the session cookie and a bearer returns 400 `validation-failed`. A
refused bearer request answers with the `rpc-error` envelope and carries no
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
these attributes. The credential
has 256 random bits; only its SHA-256 digest is stored. Cookies stay Secure
in development too.
The absolute lifetime is 30 days; idle lifetime is seven days. Successful
authentication records activity only when
the last recorded activity is older than five minutes.
[Live channel](./live-channel.md#access-checks) upgrades and periodic checks
record no session activity. Idle expiry is the last recorded activity plus
seven days. The five-minute activity interval never extends the absolute
deadline.
At either boundary (`now >= deadline`) authentication fails with 401 `session-expired`. Unknown or revoked credentials
return 401 `unauthenticated`.

`GET /v1/session` returns the user, workspace IDs and a session-bound CSRF
token. It answers a bearer with the user and the workspace IDs and no CSRF
token, so the desktop app reads its account the same way. `POST` and
`DELETE /v1/session` refuse a bearer with `validation-failed`. The answer of
`GET /v1/session` and every auth/token response use `Cache-Control: no-store`.
`POST /v1/session` rotates the credential and CSRF token, preserving the
absolute deadline, invalidating the old credential atomically. A successful
magic-link, preview or GitHub exchange also revokes a supplied existing session
before issue.
`DELETE /v1/session` revokes it and clears the cookie using the same attributes.
Invalid credentials never create a replacement session.

## CSRF, Origins And Redirects

Every mutation that the session cookie authenticates requires both `Origin`
equal to the configured
app origin (scheme, host and port), or to the desktop origin when
`MKC_DESKTOP_CLIENT` is `true`, and `X-CSRF-Token` equal to the stored token.
Token comparison is constant time. Missing/mismatched values
return `csrf-rejected` (403). Public magic-link issue and callback require Origin
but cannot require a session CSRF token. The API's CORS admits only those
explicit origins, echoing the matching one with `Vary: Origin`, with the
supported methods and the CSRF, content-type and authorization headers. It
permits credentials for the app origin only. The desktop origin gets CORS
without credentials, because the desktop app sends bearer tokens and no
cookie. Never reflect arbitrary origins.

The API and the catalogue server share that exact set of admitted origins.
The catalogue server keeps credentials for both origins, as
[Catalogue delivery](./catalogue-delivery.md) defines. `MKC_DESKTOP_CLIENT`
accepts only `true` or `false`; absence means `false`, and any other value
stops startup with a typed configuration error.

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
normalized destination is stored with the magic link or the GitHub flow and
returned by the exchange; no caller-supplied callback redirect overrides it.
API authorization still applies after navigation. The site and app share one
public origin in production; main-preview uses a separate app host. The API
has its own configured origin.

## Tokens And Email Delivery

Magic links, sessions, [API keys](./api-keys.md#format) and the
[OAuth codes and tokens](./oauth-server.md#tokens) are random 256-bit
credentials. The API hashes each entire credential with SHA-256; random
256-bit credentials do not need a password stretching scheme. Human
passwords are not accepted, except the
[preview password](./preview-sign-in.md#verifier), which only a preview
accepts and which a slow scrypt verifier checks. Hashes never appear in
resource DTOs; production diagnostics
never log credentials, cookies, CSRF tokens or email bodies.

Sign-in mail crosses the shared mail boundary as a typed message: the
recipient, the link and the same 15-minute validity as the stored link, never a
rendered body. `mkc-email-postmark` sends the committed sign-in template by alias
with a typed model, CSS inlining disabled and tracking disabled; Postmark
renders the subject, plain-text body and HTML body. The message's copy,
document and generation are the [Email](./email.md) contract. Failures keep
internal provider details behind the typed error contract.
The explicitly selected `log` mailer emits only the recipient and the
callback link to the process log; it needs no SMTP server. `MKC_ENV=preview`
permits log delivery and preview sign-in but requires HTTPS origins;
`development` permits both and loopback HTTP. These are separate named config
capabilities: a development exception must opt in explicitly and must not
silently affect previews. Restrict preview log access because callback links
grant access. Production config requires Postmark, which the adapter reaches
through the [published Postmark Templates API](https://postmarkapp.com/developer/api/templates-api).

The configured app, API and site origins, and the GitHub API and web origins,
must also pass the [host origin rule](../mokly-serve-host.md#the-option) of
Serve. The rule applies to the serialized origin, not to the raw value. A host
that is `*` or holds `*`, `;` or `,` therefore stops startup with a typed
configuration error that names the setting, also when the value
percent-encodes the character. Decision: the cloud, Serve and the
`mokly connect` link check share one host origin rule, so that their checks
cannot drift apart, and so that the framing policy of the catalogue server
names only the app origin and the desktop origin. A copy of the refused hosts
in the cloud check was rejected, because the two rules could drift apart.

Related: [Platform](./platform-model.md), [REST](./rest-api.md).
