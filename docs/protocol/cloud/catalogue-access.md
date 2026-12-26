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
SameSite=None; Max-Age=300`. No Domain attribute is allowed.

Grant replay,
wrong-host use and expired credentials grant no identity. Invalid, expired,
wrong-audience or old-key cookies continue anonymously; visibility policy
allows public catalogues and denies private ones. Responses clear invalid
cookies with the same host-only attributes and `Max-Age=0`, even on denial.
Cookie-clearing responses use `no-store`, including public blob URLs. Revoking membership or
deleting the project takes effect on the next network request; signing out alone
leaves the capability usable for at most its five-minute lifetime. The browser can
still show the styles, fonts and images of a private catalogue that it already
loaded, without a network request, for at most five minutes. An existing private
catalogue returns 401 without a valid cookie. It returns 404 for a valid cookie
whose access ended, and a nonexistent publication returns 404. Decision: that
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
