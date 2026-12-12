# Catalogue Hosting: Session Host

This is the session host sub-contract of
[Catalogue hosting](./catalogue-hosting.md). A session host serves the live
screens of one agent branch from the Mokly serve in the branch's
[sandbox](./agent-sessions-sandbox.md). The app shows these screens on the
[live stage](./viewer-chrome-agent.md#the-live-stage).

## Hosts

The catalogue server serves the live screens of each agent branch on the host
`s-{agent branch ID}.{catalogue domain}`. The catalogue domain is the domain
of [Origins And Routes](./catalogue-hosting.md#origins-and-routes). The
session host keeps the host checks of that section.

Decision: one host for each agent branch, rather than one for each sandbox or
for each link. The app then keeps one origin while the sandbox pauses,
resumes or starts again.

## Screen Grants

The screen grant route is a REST route of the API. It follows
[REST transport](./rest-transport.md) for bodies, CSRF, cache headers and
error envelopes.

- `POST /v1/projects/{projectId}/agent-branches/{branchId}/screen-grants`
  gives a grant for the live screens of the branch. It takes no body.
- The screen grant route checks, in this order: a signed-in reader, CSRF, the
  empty body, member access, and the branch. Without member access, and for an
  unknown branch, it answers `not-found`. Any role may ask, so a reviewer can.
  The branch sandbox settings do not gate the route.
- The route answers 201 with `grant`, `exchangeUrl` and `screensUrl`. `grant`
  works once, within 60 seconds. `exchangeUrl` is `/_access` on the
  [session host](#hosts) of the branch. `screensUrl` is
  the root of that session host. The API stores only the SHA-256 of the grant,
  with the branch, the user and the expiry.

## Access

Only a reader with [member access](./agent-sessions.md#roles) gets the live
screens.

1. The app gets a grant from the [screen grant route](#screen-grants).
2. The app posts `{ "grant": "..." }` as JSON to `/_access` on the session
   host, with its admitted Origin and with credentials.
3. The host consumes the grant once and checks member access again. A grant
   is used also when this check refuses its reader.
4. The host answers 204 with `Cache-Control: no-store` and the screen cookie.

The exchange keeps the path, size, timing and origin rules of
[Private Access](./catalogue-hosting.md#private-access). The path is exact,
with no query. The body is a JSON object of at most 1 KiB, received within
ten seconds. The Origin is an admitted origin. The host checks the grant
deadline when it consumes the grant.

The screen cookie is:

```text
__Host-mkc_screens={capability}; Path=/; Secure; HttpOnly; SameSite=None; Partitioned; Max-Age=300
```

The capability is an HMAC-SHA-256 value under the catalogue signing key. It
binds the agent branch, the user and the expiry, under a prefix of its own. A
catalogue cookie never passes as a screen cookie, and a screen cookie never
passes as a catalogue cookie.

On every request, the host checks the MAC in constant time. It then checks
the branch of the host, the expiry and member access.

Decision: a partitioned cookie from a grant exchange, rather than a secret
host name or a cookie with no partition (decision 2 F). The screens then work
where a browser blocks third-party cookies, and no token appears in an
address. Safari before 26.2 cannot keep the cookie.

## Answers

- A request without a valid screen cookie, or without member access, gets 401
  with the clearing cookie. The clearing cookie has the attributes of the
  screen cookie and `Max-Age=0`.
- A request for an unknown agent branch gets 404.
- A request gets 503 `unavailable` unless an unpaused sandbox has an online
  link on a replica with an address and a fresh heartbeat.

Decision: the answers of a private catalogue, because the app's transport
renews access on 401. A paused sandbox gets 503, because a pause is not a refusal.

## Requests

The host admits these request kinds:

- An OPTIONS preflight with `Access-Control-Request-Method`. The host answers
  it directly and admits the request fields `Content-Type` and
  `X-Mokly-Render-Token`.
- POST to `/_access` for grant exchange.
- POST to the [render route](../mokly-component-controls.md#rendering-boundary)
  with a body of at most 64 KiB.
- GET and HEAD on paths other than `/_access`.

The host answers other request kinds with 400 `validation-failed`. It also
answers 400 to requests that carry `Service-Worker: script`. This prevents
screens from registering a service worker on the session origin. Ordinary
workers stay available.

Every answer to an admitted origin carries that exact origin in
`Access-Control-Allow-Origin` and `Access-Control-Allow-Credentials: true`.
The viewer's [host transport](../mokly-viewer-live.md#host-transport)
needs both fields to send the screen cookie on its reads.

The host sends each request to the serve of the branch's sandbox. The request
goes through the replica that holds the current link of that sandbox. It
carries only the request fields that
[Connected machines](./connected-machines.md#replicas) allows.

## Serve Answers

The answer keeps the status and the body of serve. It keeps only these fields
of serve:

- `Content-Type`, `Content-Encoding`, `Content-Length`, `ETag`,
  `Last-Modified` and `Retry-After`
- `Location`, serialized as an absolute URL if it resolves against the
  request URL to the same origin. The request URL uses the validated
  session host and the configured catalogue scheme.

The host adds these fields:

- the catalogue CSP, `X-Content-Type-Options: nosniff`,
  `Referrer-Policy: no-referrer` and the permissions policy of
  [Catalogue delivery](./catalogue-delivery.md#headers-and-cache)
- `Vary: Origin, Cookie, Accept-Encoding`
- `Cache-Control: no-store`

Decision: an allow list of the fields of serve, because the answer of serve is
user content: the CLI of the checkout can serve it. No cookie, CORS grant or
cache rule of serve then reaches the browser.

Decision: `no-store`, so that no shared cache keeps a private screen.

## Deployment

Only the exact event stream path of serve, `/mokly-viewer/events`, gets
a 3,600-second timeout in every environment. The preview event Ingress
disables response buffering. Other paths use the 30-second catalogue
backend timeout in stable environments and the 300-second read timeout of
the main Ingress in PR previews.

Decision: a route for the path of the event stream alone, rather than a
longer limit for every catalogue request, so that publication hosts keep
their limit on every path that they serve.
