# Google Sign-In

Google, [GitHub](./github-sign-in.md) and magic links authenticate the same
Mokly user. The [session](./auth-sessions.md) cookie, expiry, rotation and
CSRF contracts apply to all three. Google sign-in has one purpose: it signs a
reader in, or creates the reader's account. No route connects Google to an
account that is signed in, and no route removes a Google identity.

Decision: Mokly makes its own round trip to Google, on the pattern of GitHub
sign-in. Rejected: Google's own script and button, because the script weakens
the app's script policy and the shared components cannot draw that button.
Rejected: a hosted identity service, because it adds a second store of
identities.

## Availability

Google sign-in is an optional configuration. Without it, both routes return
503 `operation-unavailable` before the Origin and body checks, as
[REST API surface](./rest-api-surface.md#implemented-surface) defines, and the
[configuration answer](./rest-api-surface.md#configuration-answer) says
`google: false`. With it, the answer says `google: true`.

Each environment that turns Google on has its own Google client. That client
accepts exactly one redirect URI, `<app-origin>/auth/google/callback`, where
`<app-origin>` is the environment's configured app origin. Pull request
previews never turn Google on. Decision: previews stay off, because Google
refuses a redirect URI with a wildcard, and each preview has its own app
origin.

## Start

`POST /v1/auth/google`, operation `startGoogleSignIn`, starts a flow.

- The request requires an admitted Origin, as
  [CSRF, origins and redirects](./auth-sessions.md#csrf-origins-and-redirects)
  defines. It needs no session and no CSRF token. A session cookie on the
  request has no effect.
- The body is a JSON object with one optional field, `returnTo`, a string.
  Another field, or a body that is not such an object, returns
  `validation-failed`.
- The answer is 200 under `Cache-Control: no-store`, with three fields:
  `authorizeUrl`, a URI; `state` and `codeVerifier`, each 64 lowercase hex
  digits. The state and the verifier are independent random 256-bit values.
- A flow expires ten minutes after its start.
- Admission is persistent: at most 20 starts for each socket peer in a fixed
  window of 60 seconds. The window is separate from the window of GitHub
  starts. A refused start returns 429 `rate-limited` with a positive
  `Retry-After` in seconds.
- The reasons of the route are `csrf-rejected`, `internal-error`,
  `operation-unavailable`, `payload-too-large`, `rate-limited` and
  `validation-failed`.

`authorizeUrl` is `https://accounts.google.com/o/oauth2/v2/auth` with exactly
these query parameters, and no other:

| Parameter               | Value                                                         |
| ----------------------- | ------------------------------------------------------------- |
| `client_id`             | The configured client ID                                      |
| `redirect_uri`          | `<app-origin>/auth/google/callback`, exactly                  |
| `response_type`         | `code`                                                        |
| `scope`                 | `openid email`                                                |
| `state`                 | The `state` of the answer                                     |
| `code_challenge_method` | `S256`                                                        |
| `code_challenge`        | The base64url SHA-256 digest of the verifier, with no padding |

Decision: Mokly requests only `openid` and `email`, because it needs only the
Google account identifier and a verified address, and Google's OAuth policies
require the smallest set of scopes. Google's discovery document lists `S256`
among its challenge methods.

## Callback

`POST /v1/auth/google/callback`, operation `verifyGoogleSignIn`, completes a
flow.

- The request requires an admitted Origin. It needs no CSRF token.
- The body is a JSON object with exactly three fields: `code`, 1 to 1024
  characters; `state` and `codeVerifier`, each 64 lowercase hex digits. A body
  that is not such an object returns `validation-failed`. A `code`, `state` or
  `codeVerifier` outside its form returns `google-auth-invalid`.
- An unknown, expired, used or mismatched flow returns `google-auth-invalid`.
  The API consumes the flow **before** it exchanges the code. Concurrent
  callbacks of one flow have one winner, and each other callback returns
  `google-auth-invalid`. A later failure never restores a used flow, so every
  recovery starts a new flow.
- The API exchanges the code with Google, with the verifier, and reads the
  claims of the ID token of Google's answer. A refused code returns
  `google-auth-invalid`. A Google outage, a timeout or a Google server error
  returns 503 `unavailable`. Every other failure of the exchange returns
  `internal-error`.
- The ID token is valid only when `iss` is `https://accounts.google.com` or
  `accounts.google.com`, `aud` is the configured client ID, `exp` is later than
  the time of the check, and `sub` is 1 to 255 printable ASCII characters.
  Otherwise the callback returns `google-auth-invalid`.
- The ID token must carry `email_verified` as true and an `email` that passes
  the email validation of magic links. Otherwise the callback returns 403
  `google-email-unverified`.
- The reasons of the route are `csrf-rejected`, `google-auth-invalid`,
  `google-email-unverified`, `google-identity-conflict`, `internal-error`,
  `operation-unavailable`, `payload-too-large`, `sign-ups-closed`,
  `unavailable` and `validation-failed`.

Decision: the API does not check the signature of the ID token. Google says
that an ID token that comes directly from Google over HTTPS, in an exchange
that uses the client secret, is valid. Rejected: a signature check with
Google's published keys, because it adds a key fetch and a key cache, and
proves nothing more on this path.

On success the answer is 200 with the ordinary `SessionIssued` object: the
`session` and the stored `returnTo`. The response sets the cookie under the
[session rule](./auth-sessions.md#sessions). The API revokes the session of a
session cookie on the request in the same commit that issues the new session.
A missing, unknown, revoked or expired session cookie never refuses the
callback. No Google credential appears in an answer, a cookie or a resource.

## Identity

The `sub` claim identifies a Google account. One Google account links to at
most one Mokly user, and one Mokly user links at most one Google account.

- A linked Google account signs in to its Mokly user, also when its Google
  address changed. Google sign-in never changes the Mokly account's email.
- An unlinked Google account matches its verified address, normalized as
  magic links normalize it, to the existing Mokly user with that email,
  whatever way that user signed up. Without such a user, the API creates the
  user as the first magic-link sign-in of that address does, or returns 400
  `sign-ups-closed` if the [operator closed new accounts](./operator-switches.md#refusals).
- When that user already links another Google account, the callback returns
  409 `google-identity-conflict` and issues no session.
- Concurrent first sign-ins of one address yield one account. Concurrent first
  sign-ins of one Google account yield one link.
- An identity never moves between accounts because of an address change.

Decision: `sub` is the key, because Google says that `sub` never changes and
is never reused, while a Google account's address can change. Rejected: the
address as the key.

Decision: every address that Google marks as verified is trusted, as for
GitHub. Rejected: only `@gmail.com` addresses and verified addresses with the
`hd` claim, because the two providers then follow different rules. Rejected: no
match by email, because one person then gets two accounts. Rejected: an emailed
link as a second step, because it adds a step to each first sign-in.

Mokly keeps no Google token. It discards the access token and the ID token
after the callback and does not revoke them. Decision: no revocation, because
a revocation removes the whole grant of the Google account, so Google asks for
consent again at each sign-in. Rejected: a revocation after each callback.

## Entry Screens

Sign in and sign up draw **Continue with Google** directly under **Continue
with GitHub**, in the app's secondary Button with Google's "G" in Google's
fixed colours. [Product mockups: account](./product-mockups-account.md)
defines the drawings, the busy state, the refusals and the notice. While
[new accounts are closed](./operator-switches.md#the-app), sign up draws
neither provider button. Sign in keeps both. A press
sends the start with the page's `returnTo`. On success the screen stores the
flow record of [the landing](#landing) and leaves for `authorizeUrl` in the
same window. The latest press of a sign-in control decides where the tab goes:
a Google trip that leaves drops an accepted email or password page that waits
for it, and a refused start opens that page. A refused start shows in the
app's toast. The [provider message exception](./folio-chrome.md#compositions)
defines both rules. `operation-unavailable` shows as the notice "Google
sign-in opens soon" with "Continue with your email address.". A start that got
no answer shows as the alert "Google sign-in didn’t start" with "Can’t reach
Mokly. Check your connection and try again.". Every other reason shows as that
alert with the reason's own sentence. The control returns to rest with its own
label.

The desktop app's window and the CLI start no Google flow. Their browser step
signs the browser in on the web sign-in screen, which offers Google, as
[Desktop sign-in](./desktop-sign-in.md) and
[OAuth pages](./oauth-pages.md) define. Google's OAuth policies forbid an
authorization request in an embedded browser that the developer controls.

## Landing

`/auth/google/callback` is the landing. Its browser input is one `code` and
one `state` in the query, or a provider `error` with the `state`. The landing
ignores every other query field.

- The application removes the whole query from the address before its router
  starts or any third-party resource loads, with no history entry, and sets a
  `no-referrer` policy, as
  [Address cleanup](./auth-callbacks.md#address-cleanup) defines. The landing
  takes its input exactly once. A reload has no input.
- The screen that starts the flow keeps one record in the browser storage of
  that tab: the `state` and the `codeVerifier` of the answer. The record has
  one purpose, sign-in. A new Google start replaces it. It never holds a
  `code`, an authorization URL, a session, a CSRF token or `returnTo`. It
  never affects a GitHub flow record.
- The landing requires exactly one non-empty `state` and compares it with the
  record before it sends a request. A missing, duplicate or mismatched value
  is a local invalid flow, which sends no request. Initializing the landing
  consumes the record.
- A matching `state` with a provider `error`, or with no `code`, is a local
  provider refusal, which sends no request. A `code` that is duplicate, empty
  or longer than 1024 characters is a local invalid flow.
- Otherwise the landing waits for the session read and posts `code`, the query
  `state` and the stored `codeVerifier` once, with Origin and no CSRF token. A
  session read that fails keeps the attempt in memory and shows the title
  `Mokly couldn’t load` with **Try again**, which reads the session again and
  sends no callback.
- Success adopts the returned session and replaces the route with the returned
  `returnTo`, after the shared validator checks it.

While it waits, the landing's title is `Google sign-in`, and its wait is
announced as "Signing you in". Each failure offers one primary action:

| Condition                                                           | Title                                                                             | Action                  | Destination |
| ------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------- | ----------- |
| Local invalid flow, local provider refusal or `google-auth-invalid` | Google sign-in didn’t finish                                                      | **Back to sign in**     | `/sign-in`  |
| `google-identity-conflict`                                          | Your Mokly account uses another Google account                                    | **Back to sign in**     | `/sign-in`  |
| `operation-unavailable`                                             | Google sign-in opens soon                                                         | **Continue with email** | `/sign-in`  |
| `sign-ups-closed`                                                   | New accounts are closed for now                                                   | **Back to sign in**     | `/sign-in`  |
| `google-email-unverified`                                           | Google sign-in failed, with the reason's [message](#reasons) as the line under it | **Back to sign in**     | `/sign-in`  |
| `unavailable`, `internal-error` or any other failure                | Google sign-in failed                                                             | **Back to sign in**     | `/sign-in`  |

Each failure draws the shared error state of
[Desktop callback](./auth-callbacks.md#desktop-callback): one problem glyph
and one `role="alert"` section, which says the state's line, or else holds a
hidden announcement that equals the title. An API failure shows its request
reference in a closed **Details** disclosure. A local failure has no
reference.

## Reasons

| Reason                     | Code                | HTTP | Message                                                    |
| -------------------------- | ------------------- | ---- | ---------------------------------------------------------- |
| `google-auth-invalid`      | `bad-request`       | 400  | Start Google sign-in again.                                |
| `google-email-unverified`  | `permission-denied` | 403  | Verify your email address with Google or sign in by email. |
| `google-identity-conflict` | `already-exists`    | 409  | Use the Google account linked to your email.               |

## Sources

Provider references:
[OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect),
[web server flow](https://developers.google.com/identity/protocols/oauth2/web-server),
[OAuth 2.0 policies](https://developers.google.com/identity/protocols/oauth2/policies),
[OAuth clients](https://support.google.com/cloud/answer/15549257),
[branding guidelines](https://developers.google.com/identity/branding-guidelines).
Google sign-in: server (`docs/protocol/cloud/google-sign-in-server.md`) gives
the storage, the exchange and the settings.
