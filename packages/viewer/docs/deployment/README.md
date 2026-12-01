# Deployment and security

Status: Mokly will [move entry metadata and document keys to the details](../../../../plans/smaller-catalogue-json.md#milestone-3-index-version-10). It will [write family detail files with prop schemas and a size limit](../../../../plans/smaller-catalogue-json.md#milestone-7-one-file-for-each-family). Published comparisons will [read current documents for the after pane](../../../../plans/smaller-catalogue-json.md#milestone-9-snapshots-only-where-a-reader-opens-them).

This page belongs to the [`@mokly/viewer` README](../../README.md). It explains how to host the catalogue files for the viewer.

`mokly build` writes the shell stub, the index, the deployment file, the detail
files, the documents, the comparison generation, the shell bundle, styles, and
fonts into one output directory. Serve that directory as static files at the
root of an HTTP(S) origin. Set the correct MIME types. Enable `index.html`
directory indexes. Ignore query parameters for file lookup. Disable SPA
fallback.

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

A static comparison from `mokly build` uses snapshots for both panes.
`mokly publish` writes only before snapshots. The after pane of a published
comparison reads the current document from the publication origin. If you host
`mokly publish` output, keep each publication at an origin whose files never
change.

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
- **Serve:** `mokly serve` binds `127.0.0.1`, sends no
  `Access-Control-Allow-Origin` header on any route, and answers the live
  descriptor, the event stream, and the control routes to its same-origin shell
  only. The static output contains none of them.
