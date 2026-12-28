# Previous versions of removed entries

These modules turn a removed page, Markdown document or screen into the version from the pinned
Changes baseline, for the shell of Serve, of a static build and of an embedded
`@mokly/viewer` alike. They implement the
[removed previews contract](../../../../docs/protocol/mokly-removed-previews.md).

## Requests

`previewEndpoint` resolves the preview data to one address inside the
comparison generation that the catalogue's `comparisonUrl` names: the removed
entry's detail, `entries/{path}.json`, for a screen, and
`previewMetadataPath(path)` for a page or document. The screen uses the
route's held detail after the shell accepts its fence. It never fetches that
detail again. Pages and documents use `readCatalogueResponse` to fetch their
metadata. The response consumer runs the checks and reads the body. The
helper cancels an unread body after the consumer returns or throws, and it
does not wait for the cancel.
`fetchJson` checks the response inside the metadata consumer.
Pages use the light
`snapshotDocumentPath`, and Markdown documents use each historical scheme.
Selection loads only the requested document scheme. A screen uses only the
detail's views whose state is `removed`. The preview waits for the route's
detail. A failed or rejected detail shows the unavailable state, and Try again
loads that route detail again. The route's fences bind that detail to the
selected snapshot, so the preview does not check the detail again.
Before it accepts a page or document, it recomputes the selected historical
identity from the metadata's baseline commit. This keeps a late response or
Try again from replacing an open historical record after the baseline changes.
`renewPreview` extends a live generation's retention with a non-cached read at
the removed detail's address for a screen, or the metadata address for a page
or document. It rejects a different final address. The shell supplies the
renewal and document read environment. The standalone shell sends HEAD for
renewal with its same-origin credentials. An embedded live viewer renews with
GET through the host transport when supplied. Its own fetches omit credentials.
[Shell fetch rules](../../../../docs/protocol/mokly-shell-fences.md#fetch-and-fences)
A failed screen renewal asks the shell data layer to discard and reload that
route detail under its fences. The preview waits for acceptance before it
requests documents for the new viewport or scheme. A rejected reload shows the
unavailable state with Try again. A successful renewal keeps the held detail and
does not read it again. Pinned previews keep their deployment check and do not
renew.

## Presentation

A loader takes one immutable generation URL and a purpose. The purpose sets
the read kind and the unavailable message.
`readCatalogueResponse` of
[`../catalogue/catalogue_response.ts`](../catalogue/catalogue_response.ts)
checks that the request uses HTTP(S) on the configured
catalogue origin and has no userinfo. It then uses the current host
transport or the shell's Fetch function, gives the response to a consumer,
and cancels an unread body when that consumer finishes. A loader caches each accepted
presentation by pane address and shares in-flight reads by source address.
It removes failures for Try again. The guard
scrolls a same-document anchor into view by default. Comparison panes pass a
`reveal` hook, which moves their shared viewport. An image, a form or a frame
of the page can have the name of a member of `document`, which hides that
member. So these modules read a document with `propertyOf` of
`@mokly/frame/internal`.
For an embedded live source, `presentation_fonts.ts` loads binary faces from
the document's active stylesheets. This includes pinned panes. The read-only
guard registers the faces whose conditions match when the frame's document
commits.

The Frames And Lifecycle section of the
[removed previews contract](../../../../docs/protocol/mokly-removed-previews.md)
defines the accepted responses, the document edits, and the read-only guard.
The Behavior section defines the stage states and the note for a viewport
without a captured view.

## Development

```bash
npm run build
cargo xtask check --suite viewer
```

### Key Code

- [`request.ts`](./request.ts) holds `previewEndpoint`, `requestPreview`, and
  `renewPreview`, which resolve one removed entry's preview, fetch page and
  document metadata, use a screen's held detail, and renew a live generation.
- [`content.ts`](./content.ts) holds `screenContent` and `pageContent`, which
  derive the historical document addresses inside the accepted generation.
- [`presentation.ts`](./presentation.ts) holds
  `createSnapshotPresentationLoader`. The shared loader
  fetches and prepares documents for previews and comparison panes.
  Removed previews read the generation's
  `before` side. Live comparisons read both snapshot sides. Pinned
  comparisons read the `before` side and current generated documents at the
  source origin root. A marked before pane uses the current document as its
  source and its before snapshot address as the base for relative resources.
- [`presentation_document.ts`](./presentation_document.ts) holds
  `presentSnapshotDocument`, which finds the effective base, removes the
  `base` and refresh elements, resolves the document's addresses, and
  serializes it for `srcdoc`.
- [`presentation_addresses.ts`](./presentation_addresses.ts) holds
  `rewriteDocumentAddresses`, which resolves the address attributes, styles,
  template contents, and nested `srcdoc` documents of one document.
- [`presentation_css.ts`](./presentation_css.ts) holds `rewriteCss`, which
  resolves the `url()`, `@import`, and `image-set()` addresses of CSS text,
  and [`presentation_css_tokens.ts`](./presentation_css_tokens.ts) holds the
  CSS tokenizing helpers that it uses.
- [`presentation_url.ts`](./presentation_url.ts) holds `relativeAddress`, the
  rule for which addresses change, and `rewriteSrcset`, which resolves the
  URLs of a `srcset` value.
- [`snapshot_address.ts`](./snapshot_address.ts) checks a loader's generation
  and confines each address to the configured document subtrees.
- [`read_only.ts`](./read_only.ts) holds `enforcePreviewReadOnly`, the guard
  that keeps a presented document readable but inert.
- [`presented_document.ts`](./presented_document.ts) holds
  `followPresentedDocument`, which finds a frame's viewer-owned `srcdoc`
  document as soon as it commits.
- [`canvas_input.ts`](./canvas_input.ts) holds `forwardCanvasInput`, which
  forwards the canvas input of each document that a frame without an adapter
  presents, until the frame replaces it. Its `scroll` choice makes each
  document forward its plain wheel too. Its `keys` method gives each
  document the shell's current key list. A replacement keeps both values.
- [`descriptor.ts`](./descriptor.ts) holds `previewKey`, the identity of one
  route-owned preview request. The shell passes preview data through props.
- [`copy.ts`](./copy.ts) holds `PREVIOUS_VERSION`, the loading copy and the
  quiet label of the section's head, and `PREVIEW_UNAVAILABLE`, the
  unavailable copy and the Try again control of the shell.
- [`../shell/use_removed_preview.ts`](../shell/use_removed_preview.ts) is the
  route-owned controller that requests, renews, and discards a preview.
- [`../shell/previews.tsx`](../shell/previews.tsx) renders the host of a
  previous version, and
  [`../shell/canvas_removed.tsx`](../shell/canvas_removed.tsx) the canvas that
  holds its loading or unavailable state, or the section of its historical
  views in canvas frames.

Related boundaries: [the frame adapters](../../../frame/README.md#frames-without-an-adapter), the
[shared shell](../shell/README.md), the
[selected comparison contract](../../../../docs/protocol/mokly-selected-comparisons.md),
the [comparison pane contract](../../../../docs/protocol/mokly-comparison-panes.md),
and the [comparison scrolling contract](../../../../docs/protocol/mokly-comparison-scrolling.md).
