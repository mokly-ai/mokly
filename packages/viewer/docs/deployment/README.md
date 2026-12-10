# Deployment and security

This page belongs to the [`@mokly/viewer` README](../../README.md). It explains how to host the catalogue files for the viewer.

`mokly build` writes the shell stub, shell bundle, styles, and fonts into one
output directory. It also writes the index, the deployment file, one detail
per entry, documents, element maps, and the comparison generation.

Deploy the directory at the root of an HTTP(S) origin with correct MIME types.
Use `index.html` directory indexes and query-insensitive file lookup. Disable
SPA fallback.

The shell pages are at `/view/<path>/`. Rendered views and documents
are under `/static/mokly-generated/`. The index is at `/mokly-viewer/index.json`,
the deployment file is at `/mokly-viewer/deployment.json`, and details are
under `/mokly-viewer/entries/`. The map of a saved view is at
`/mokly-viewer/elements/<documentKey>.json`, using the view's `documentKey`
from the index. The
[static delivery contract](../../../../docs/protocol/mokly-export-delivery.md) and the
[viewer namespace](../../../../docs/protocol/mokly-viewer-namespace.md#public-paths)
define the complete path, header, sandbox, and CSP requirements.

- **Same origin:** no CORS configuration is needed. Omit `frameAdapter` or pass
  `sameOriginAdapter()` explicitly. Frames keep the sandbox `allow-same-origin`,
  and consumer scripts stay disabled.
- **Cross origin:** configure `postMessageAdapter` with the catalogue's exact,
  real origin; an opaque `null` origin is rejected. Send
  `Access-Control-Allow-Origin: <exact app origin>` and
  `X-Content-Type-Options: nosniff` on GET, HEAD, and error responses for every
  [public path](../../../../docs/protocol/mokly-viewer-namespace.md#public-paths)
  of the catalogue. Use
  `Vary: Origin` when you select the allowed origin dynamically. The embedded
  viewer defaults to `credentials: "omit"`.
  Frames use `sandbox="allow-same-origin allow-scripts"`, so the frame probe
  at `mokly-viewer/client/frame-probe.js` runs inside current documents, and
  the host must ignore the `mokly-host` query parameter for file lookup.
- For **authenticated reads**, use a host transport to choose the credentials
  for element maps, comparison documents, and previous-version reads. For a
  credentialed cross-origin request, send `Access-Control-Allow-Credentials: true`
  with the exact allowed origin. For a private publication, read its index or
  detail in the host and supply its object to the viewer. A live source uses
  the transport for its index, details, and other viewer-owned reads. The standalone shell uses
  `credentials: "same-origin"`. See the [transport API](../api/README.md#viewertransport).
- **Caching:** the deployment file, index, and details of one deployment never change. Serve
  them with revalidation, `Cache-Control: no-cache` or an equivalent validator
  policy, so the next navigation sees a new deployment. A comparison generation
  is immutable at its content-addressed path. A deployment file with another
  `deploymentId`, or a detail whose `detailId` is not listed by the index, makes
  the embedded viewer emit one `onError` and the standalone shell reload the
  page. An embedded viewer checks the deployment file only when it fetched the
  index from a URL. It checks with each detail request of an in-shell navigation
  and before comparison or removed-entry requests. An object index does not
  request the file. The standalone shell keeps the check for static catalogues.
  It does not request the file on the first load. A missing or unreadable file
  changes nothing.
- **Content Security Policy:** removed previews and comparison panes render in
  viewer-owned, script-disabled `srcdoc` frames. A restrictive policy must
  allow the catalogue origin for the documented resource types and the inline
  styles of those documents; this grants no script execution.
- **Credentialed reads:** For a cross-origin request with
  Fetch credentials set to `"include"`, the server must send the exact origin of the page in
  `Access-Control-Allow-Origin`. It must also send
  `Access-Control-Allow-Credentials: true`.
- **Serve:** `mokly serve` binds `127.0.0.1`. Use `--host-origin` to grant
  one embedding page access to the live routes. Serve grants access without
  credentials, so an embedded viewer that reads it directly uses
  `credentials: "omit"` in Fetch.
  [Serve host origin](../../../../docs/protocol/mokly-serve-host.md)
