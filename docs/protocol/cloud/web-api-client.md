# Web API Client

This is the session and API client sub-contract of
[Web application](./web-app.md). The API boundary follows
[REST API](./rest-api.md).

## Session And Requests

`GET /v1/session` runs once at start-up and yields the user, the workspace
identifiers and the CSRF token. The token is held beside the client, and every
mutation sends it as `X-CSRF-Token` together with `Origin`. The `mkc_session`
cookie is the API's; a request uses `credentials: "include"` and never
reads or writes it. While the session state is `signed-out`, the requests of a
project use `credentials: "omit"`. Decision: the API refuses a cookie whose
session has ended, also on a public project, so with the cookie a returning
reader would have to sign in to read what any other visitor can. `Origin` is in the generated contract because the API
requires it, but the browser sets it and refuses a page that tries to, so only
the CSRF token is the application's to send. Both origins are `localhost` in
development so the `SameSite=Lax` cookie travels with the app's own requests.
In the desktop shell, the client sends `Authorization: Bearer` with the access
token of [Desktop sign-in](./desktop-sign-in.md#tokens-in-the-shell) on every
request in place of the cookie. It sends no CSRF token and does not ask the
browser to send credentials. Its session read uses `account:read` and the
response has no CSRF token. [Sessions](./auth-sessions.md#sessions)

Sign-in is one process for new and returning readers.
`POST /v1/auth/magic-links` sends the link; the mail carries `#token=` in the
fragment. The token leaves the address before the app's router records it,
and `/auth/email/callback` exchanges it through `POST /v1/auth/callback`
before resuming; a credential never stays in the address. Where the
configuration answer names a shared account, Sign in also sends a typed
preview password through `POST /v1/auth/preview`, as
[Preview sign-in](./preview-sign-in.md#sign-in-section) defines. Inside the
desktop shell, which the app recognizes by the page's own `mokly-app:`
location protocol, account entry signs in through the browser instead, and
`/auth/desktop/callback` exchanges the returned code at
`POST /v1/oauth/token`, as [Desktop sign-in](./desktop-sign-in.md) defines. `returnTo` is validated exactly as
[Navigation](./product-navigation.md#routes-and-entry) requires: an accepted
destination keeps its path and query bytes and their order through email,
GitHub, Google, desktop and preview password sign-in, and an absent or
rejected value becomes `/dashboard`.

A session state is `loading`, `signed-in`, `signed-out` or `error`. Only
`unauthenticated` and `session-expired` sign the reader out; any other failure
stays an error state with a retry, because a flaky network must not lose their
place. In the desktop app, `unauthenticated` signs the reader out only after
the shell cannot give a fresh access token. In the desktop app, a session read
on window focus that fails for any other reason keeps the current state, for
the same reason. While the state is
still `loading`, such a failure has the outcome of a failed start-up read
instead. Otherwise the state could stay `loading`, because the start-up answer
no longer applies.

Each time the client sets the session state, it also sets the signed-in key
of [Marketing site](./marketing-site.md#signed-in-readers): it writes the key
for `signed-in` and removes it for `signed-out`, and `loading` and `error`
keep the key. It writes the key together with the state, not later, so that a
sign-out that leaves the page at once leaves no key. Storage that is missing
or throws keeps no key and changes nothing else.

A session read's answer changes the session state or the CSRF token only when
no later session read has started. This rule covers the start-up read, each
focus read and each read that a screen asks for, such as a retry. An answer from a
read that started before a sign-in adoption or a successful sign-out changes
neither session state nor CSRF token. So a start-up read never
sends a reader who just signed in back to the entry screen. Session reads do
not wait for each other, because a slow read would otherwise hold back a later
one.

GitHub starts keep state and the PKCE verifier in tab-scoped session storage,
then the provider-specific landings compare and consume them before an
exchange, using the provider values the entry took off the address. Signed-in
connection and installation callbacks use the session's CSRF token; logged-out
sign-in does not invent one. Exact keys, flow transitions, cleanup, recovery
and resume behavior live in
[Authentication callbacks](./auth-callbacks.md).

The Billing pane's opening and Checkout records, which
[Return to the page](./billing-subscriptions.md#return-to-the-page) uses, and
each setup form's answers are tab records in session storage. Each tab record
names its owner: the signed-in account, or the tab for a record that serves
every reader. A record serves only its owner, so another account that signs in
to the tab never reads a record that an earlier account left there. The app
uses no account's record until the session read names the account. A read of
a record removes the same record of every other owner when that record lapses
after a time, as the Billing records do, and the reader's own record when it
lapsed. A setup form's answers stay for their owner. A sign-out removes no tab
record.

Decision: the owner is part of each tab record, so one account's write never
replaces another account's record, and sign-out needs no step. Clearing the
records at sign-out was rejected, because a sign-out in another tab or an
expired session runs no code in this tab.

## API Client

The generated client exposes the account project list at `GET /v1/account/projects`.
Follow `nextCursor` until it is null to read the whole list.
[REST API surface](./rest-api-surface.md#implemented-surface)

Rust owns every API boundary type, as [REST API](./rest-api.md#contract-source)
requires. `utoipa` derives the OpenAPI document at `docs/api/openapi.json`.
`openapi-typescript` generates `packages/app/src/api/generated/schema.ts` from that
document, and `openapi-fetch` uses its types. The frontend imports generated
types for backend data and never hand-writes equivalent types.
The [generator pins](./repository-directories.md#pinned-toolchains) are exact.

Both generated files stay committed. `cargo xtask openapi` regenerates them;
`cargo xtask openapi --check` and the `cloud-openapi` suite reject drift in
either file. Never hand-edit the outputs. The
[generated-file contract](./repository-generated-files.md) records why both
outputs are committed and checked.

Every API call sends one UUID as `X-Request-ID`, and a request failure carries
that same identifier, so the reference an error state shows is always one the
API saw, including when no response arrives. A failure the application raises
itself carries no identifier and draws no reference.

Forms do not invent their own sentences. Each catalogued reason maps to the
copy the reader sees and, where a form says one owns it, to the field it
belongs to; an unrecognised reason falls back to the API's own client-safe
message. A failure never lands on a field that had nothing to do with it. A
refusal an unchanged request cannot overcome keeps the control's resting
operation label instead of saying Try again, while the shared failure fragment
still reports the cause and reference.

A client error carries the envelope's `code`, `reason`, `message`,
`request_id` and `data` from [REST](./rest-api.md), plus the HTTP status and
any `Retry-After`. The UI branches on `reason` and never on message text; a
reason this build does not know stays readable but matches nothing. A response
that is not the envelope, and a request that never reached the API, become the
same typed shape, so no screen handles two kinds of failure. One closed
Details disclosure holds the optional API request reference and plain
diagnostic details; both values share it, and an absent or empty pair draws
none. API surfaces supply the request identifier. Viewer version failures
supply only the viewer's plain diagnostics. This markup stays aligned with the
shared mockup component. These values are the developer's half of the message
and never the headline.

GitHub sign-in, Google sign-in, the account pane's GitHub connect, App
installation and provider-backed repository selection are registered
operations. The screens call them for real and render the documented recovery
when a provider operation is unavailable: on sign in and sign up, the toast
that points to email sign-in, and on the
install and repository steps the refusal itself with Try again, because a
project is a repository the App can read and there is no path around it. In
the desktop shell, GitHub and Google sign-in happen on the browser page of
[Desktop sign-in](./desktop-sign-in.md), and connection and installation open
on the web, as [web setup](./desktop-app.md#web-setup) defines.
