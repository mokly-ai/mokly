# Deployment and security

This page belongs to the [`@mokly/viewer` README](../../README.md). It explains how to host the catalogue files for the viewer.

`mokly build` writes the shell stub, the index, the deployment file, the detail
files, the documents, the element maps, the comparison generation, the shell
bundle, styles, and fonts into one output directory. Serve that directory as
static files at the root of an HTTP(S) origin. Set the correct MIME types.
Enable `index.html` directory indexes. Ignore query parameters for file lookup.
Disable SPA fallback.

The viewer opens shell pages at `/view/<path>/` and reads rendered views and
documents under `/static/mokly-generated/`. It reads the index at
`/mokly-viewer/index.json` and the deployment file at `/mokly-viewer/deployment.json`.

The build writes one current detail file for each family at
`/mokly-viewer/entries/{parent path}.json`. A family contains a parent entry and
its variants. Each screen family file holds its prop schema. The detail files
hold descriptions, rationales, related docs, and document keys. Each family
file must be at most 64 MiB before compression. The build warns above 32 MiB.
Above 64 MiB, the build fails. The error names the family and tells you how to
reduce the file size.

The map of a saved view is at `/mokly-viewer/elements/{documentKey}.json`. The
`documentKey` is the one of the view in its family file.

With Changes, `mokly build` and `mokly publish` write no after snapshots into
the comparison generation. The after pane reads the current page under
`/static/mokly-generated/`. The before pane reads its before snapshot from the
generation, or the current page when the entry detail marks the view with
`sameDocument: true`. If you host `mokly publish` output, keep each publication
at an origin whose files never change.

For the full path, header, sandbox, and CSP requirements, see the
[static delivery contract](../../../../docs/protocol/mokly-export-delivery.md)
and the [viewer namespace](../../../../docs/protocol/mokly-viewer-namespace.md#public-paths).

- **Same origin:** no CORS configuration is needed. Omit `frameAdapter` or pass
  `sameOriginAdapter()` explicitly. Frames keep the sandbox `allow-same-origin`,
  and consumer scripts stay disabled.
- **Cross origin.** Serve the catalogue from a dedicated origin. Configure
  `postMessageAdapter` with the catalogue's exact origin. The adapter rejects
  an opaque `null` origin. Send `Access-Control-Allow-Origin: <exact app origin>`,
  `Vary: Origin`, and `X-Content-Type-Options: nosniff` on every response from
  the catalogue origin, including error responses. The viewer fetches with
  `credentials: "omit"`. Frames use `sandbox="allow-same-origin allow-scripts"`.
  This lets the frame probe at `mokly-viewer/client/frame-probe.js` run inside
  current documents. Ignore the `mokly-host` query parameter for file lookup.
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
  page. The
  [fetch rules](../../../../docs/protocol/mokly-shell-fences.md#fetch-and-fences)
  say when the viewer requests the deployment file.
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
