# Catalogue Access

This page gives how the app opens a private catalogue: the grant route, the
grant exchange at the publication host and the catalogue cookie. Catalogue
hosting (`docs/protocol/cloud/catalogue-hosting.md`) gives the hosts, the
routes and the server's own checks.

## Private Access

`POST /v1/projects/{projectId}/publications/{publicationId}/access-grants`
requires a user credential with `publications:read`, project read access and a
ready unexpired publication. A project [API key](./api-keys.md) gets 403
`permission-denied`, because the grant is bound to a user. A browser session
needs an admitted Origin and a CSRF token. The route returns an opaque 256-bit
grant and its exchange URL. The grant expires after 60 seconds, and responses are
`no-store`. Never put the grant in a query or redirect.

The app POSTs `{ "grant": "..." }` as JSON to `/_access` on the exact
publication host with its own admitted Origin and credentials enabled. Limit this body
to 1 KiB with a ten-second reception deadline. The exchange uses the grant
only once. Return 204 and a host-only cookie:
`__Host-mkc_catalogue=<signed capability>; Path=/; Secure; HttpOnly;
SameSite=None; Max-Age=2592000`. No Domain attribute is allowed.

The capability names the publication and the sign-in that requested the grant:
a browser session, an OAuth login or a personal API key. It holds no secret of
that sign-in. The catalogue host checks on each request that the sign-in is
still active, and then checks the project access of its user. So catalogue
access lasts as long as the sign-in, for at most 30 days after the exchange. A
[rotation of the session](./auth-sessions.md#sessions) keeps the access. A
catalogue request never counts as activity of the sign-in, so an open catalogue
does not extend the idle deadline. Decision: the sign-in limits the access, not
a short cookie lifetime, because the browser loads frames without the app, and
nothing can renew the cookie for them. Renewal on a timer was rejected, because
a frame can load before the renewal ends.

Grant replay,
wrong-host use and expired credentials grant no identity. Cookies that are
invalid, expired, for another publication, signed with an old key, or of a
sign-in that ended continue anonymously; visibility policy
allows public catalogues and denies private ones. Responses clear these
cookies with the same host-only attributes and `Max-Age=0`, even on denial.
Cookie-clearing responses use `no-store`, including public blob URLs. Signing
out, the expiry or the revocation of the sign-in, revoking membership and
deleting the project take effect on the next network request. The browser can
reuse its cached copy of a style, font or image of a private catalogue for at most
five minutes, with no network request. A page that is already open keeps what it
loaded. An existing private catalogue returns 401 to a request with no valid cookie,
or whose cookie names no active sign-in. It returns 404 to a current account without
access. A nonexistent publication returns 404. Decision: that
existence oracle is deliberate, because the viewer uses 401 to start the
grant exchange. A browser that refuses the cookie gets the message that
[Catalogue isolation](./viewer.md#catalogue-isolation) defines. There is no
query-token fallback.

Only the app's `POST /_access` sets the catalogue cookie. The app sends it on index
and detail reads. The browser sends it on current frames. The app's host transport
sends it on comparison document and previous version reads.
Comparison web fonts load without it and return 401 on private catalogues.
The standalone shell sends same-origin cookies and needs the cookie in its browser
store. Files stay private under the
[private artifact limit](./mokly-artifact-compatibility.md#private-artifact-limit).
