# Removed Content Previews

Status: A previous version read whose body cancel never settles still keeps the loading state, until the body cancel item (`plans/follow-ups/catalogue-read-waits-for-body-cancel.md`) shows the failure state.

## Behavior

Opening a removed screen, page, or document shows its previous version: the
entry's views rendered from the base commit's sources under
[Sides](./mokly-comparison.md#sides), the same commit that produced its
Changes row. The previous version stands on the
[canvas](./mokly-shell-canvas-stage.md#section) as the entry's section. The
section head holds the entry's title tag, its path chip, its Removed status
and the quiet label `Showing previous version`. In the compact layout, the
entry bar shows that label on a second line. The entry offers no compare mode,
not even Current, and no Refresh. No Props editing, current inspector
bindings, or current usage or comment markers appear. The right panel stays,
and its [Browse tab](./mokly-component-inspector-design.md#browse) holds the
base commit's record. A removed screen's Highlight components switch is
unavailable, and its reason reads `This preview is unavailable.` The
[Changes tab](./mokly-changes-controls.md#changes-tab) gives its Compared rail.

A removed screen's section holds one canvas frame for each historical view,
as a current screen's section does, light-only views included: Desktop beside
Mobile, and the Light row above the Dark row, at one zoom. A removed page or
document opens as one reading frame that holds its historical document, and a
document's is [fixed](./mokly-shell-canvas-stage.md#fixed-document). A page is light only. A document's reading frame shows its historical version of the
preview colour scheme. A removed document without a historical dark version
keeps its light version under Dark, and the head's label then reads
`Showing previous version — Light only` when the catalogue has a dark axis.
Decision: the previous version opens as canvas frames in the entry's section,
not in device frames or a document pane, because one frame model then serves
every entry kind. It does not stand as the Before side of an empty comparison,
because a removed screen offers no compare mode.

Removed screens stay outside the compare modes; an incoming comparison URL
opens the preview instead. A removed component entry has no preview: it
stays eligible for comparison with an explicit missing current side under
[variant navigation](./mokly-variant-navigation.md#changes-rows). An entry
the [move contract](./mokly-moves.md) pairs with a base entry is not removed
and has no preview; where its kind has a comparison, that comparison uses the
paired base entry as its before side.

A viewport with no historical view draws its note where its frame would
stand, never a blank space. That place keeps the frame's size and label, with
no surface, ring, shadow or size tag, and the note keeps its size at every
zoom. The note reads “No previous mobile version was captured. Switch to
Desktop to see it.”, exchanging the two viewport names for the desktop case. A
preview with no views at all is unavailable instead, so the viewport the note
names always holds a view. The second sentence shows only while no frame of
the other viewport shows, as in the compact layout or while the Frames filter
hides that viewport. Otherwise the second sentence is hidden, not rewritten.
The note carries the `mbk-preview-note` class and its closing sentence the
`mbk-preview-switch` class.

Historical content is read-only in every host, including a viewer embedded
across origins. Scrolling, text selection, and same-document anchors work,
but the guard scrolls to anchors without changing the document URL, so
`:target` styling does not apply. Forms cannot submit, and every link is
inert: marked catalogue links, portable relative links, and external links do
nothing, so old links cannot open current content or leave the preview.
Historical documents keep the script-disabled sandbox and the external
resource policy of current documents; external HTTP(S) resources load as they
did, without offline copies.

The shell requests the preview when the removed entry is selected, in Serve
and in a static build alike. Ordinary browsing, All/Changes filtering,
search, navigation, and revision updates never request historical bytes.
While the request runs, the canvas holds “Loading previous version…” in place
of the section. A failure shows “Previous version unavailable” there, with
“The previous version could not be loaded.” and Try again, which requests the
preview again and moves focus under the [recovery focus
rule](./mokly-viewer.md#package-and-props). Decision: one label for every
recovery of the shell; Retry was rejected, because a removed screen's stage
and its head repeat one load. The catalogue, the right panel, and the compact
layout's entry bar with the Removed status stay usable. Current bytes, current fragments, or
invented content never stand in for missing history. A build without Changes
has no removed entries and therefore no previews.

## Delivery

A removed entry's previous version is rendered from the base commit into the
comparison generation that the index's `comparisonUrl` names, and it is
delivered under the generation routes of the
[shell delivery contract](./mokly-shell-delivery.md#routes) together with the
removed entry's [historical file](./mokly-entry-details.md#files) at
`mokly-viewer/diffs/generations/<generation>/entries/<path>.json`. That
file carries `snapshotId`, and the views of its one entry list the
historical views that exist. Each historical document sits under the
generation's before side at the address the
[comparison pane contract](./mokly-comparison-panes.md) derives from the
entry path and the view axes: one document per historical view for a screen,
the light document for a page, and one document per scheme in the removed
record's `colorSchemes` for a document.

A removed screen's historical views are the views of its historical file,
each with the `removed` state. Pages and documents have no comparison
record; their documents are delivered the same way. A removed page or
document also carries the removed preview metadata at
`previews/<path>/index.json` inside the generation. The
[generated `RemovedPagePreview` type](../../packages/model/src/generated/catalogue/RemovedPagePreview.ts)
is its shape. It names the entry's path and the base commit of the
generation; readers accept only the version of the
[format inventory](./mokly-format-versions.md).

Serve answers the generation's before-side routes for a removed entry from
the bounded base capture or pinned-source fallback from the background
classification. Uncaptured views render again from the same base inputs.
The generation's routes answer with `nosniff` and GET/HEAD parity, and its
files carry the cache policy of the
[comparison serving contract](./mokly-comparison-serving.md#generation-and-serving). `build` writes every
removed entry's historical file, documents, and preview metadata into the generation,
with the documents' transitive resource closure under the
[resources](./mokly-comparison.md#resources) rule, before installation. Those
files enter the deployment identity and the ownership inventory, and a
preview whose closure is incomplete fails the build. A build without Changes
writes no historical files and removes an installed artifact's historical
files when it replaces it. External HTTP(S) and data URLs stay external;
current files never replace historical bytes.

## Public Descriptor

The removed record of the [catalogue index](./mokly-catalogue.md) carries
`snapshotId` and the optional `preview` descriptor. The generated
[`RemovedEntry`](../../packages/model/src/generated/catalogue/RemovedEntry.ts)
and [`RemovedPreview`](../../packages/model/src/generated/catalogue/RemovedPreview.ts)
types are the shapes.

`snapshotId` is the opaque identity the
[catalogue contract](./mokly-catalogue.md#serialization-identity-and-versions)
defines. It selects the exact removed record and generation, and the removed
entry's historical file repeats it. It is a selection key, not an authorization
capability, and grants no access to preview bytes. `preview.kind` states the
entry's kind for the preview; Serve and `build` both emit it when a
generation exists, and a removed component entry carries none.

Removed entries have no current files and no route field; their URL is
`/view/<path>/`, and historical HTML is never disguised as current output.
The descriptor contains no base metadata, source paths, or commit identifiers
beyond those public in the index and the details. Readers validate each `snapshotId` as
a unique lowercase 64-hex identity. Every removed record requires
`snapshotId` when `comparisonUrl` is non-null; readers never derive a missing
identity. With a null comparison URL, the field may be absent. Readers
validate `preview.kind` and tolerate an absent `preview`. Only a removed
record carries `preview`, and only when `comparisonUrl` is non-null.

The viewer first resolves the selected snapshot and removed record from the
index. It resolves the advertised generation against the source origin root
for object and URL sources. A removed screen's preview takes its views from
the historical file that the route loads and accepts under the
[shell fences](./mokly-shell-fences.md#fetch-and-fences). The preview does
not read that file again. The standalone shell fetches that file from the
advertised generation. An embedded viewer takes it from its host's `detail`
source under the
[embeddable viewer contract](./mokly-viewer.md#package-and-props). Decision:
one read serves the route and the preview, not a second read with its own
checks, because one read applies the fetch rule and the fence once and gives
the file one source. A removed page or document reads its preview metadata
only from the advertised generation. Validated views may then name a
historical document only on the source origin beneath the advertised
generation's before-side directory. The viewer never discovers the selected
comparison endpoint, runs Git, or fetches a removed entry's path as current
output. A catalogue with `comparisonUrl: null` shows the unavailable state
without a request. Neither frame adapter mounts a preview frame: previews are
viewer-owned documents, so no adapter handshake or inspection, marker, or
navigation message exists for them.

## Frames And Lifecycle

Serve, the static build, and embedded viewers with either adapter use one
presentation path. After the removed entry's historical file validates, the
viewer fetches the historical document of every shown frame before reporting
ready. Its URL must be on the configured source origin beneath the before-side
directory of the generation that the index's `comparisonUrl` names. The GET
carries the mount's abort signal and the credential rule of the
[comparison pane contract](./mokly-comparison-panes.md).

Accept a response only when its final URL is the requested document address
or that address with only its final `.html` suffix removed. An `index.html`
document also accepts its containing directory with or without a trailing
slash. These provider-normalized forms keep the same origin and no query or
fragment; the status must be OK; its `Content-Type` MIME essence is
`text/html`; and the body exposed by Fetch is at most 64 MiB (67,108,864
bytes). MIME parameters are allowed. Count the body instead of trusting
`Content-Length`; cancellation stops that read. Any other redirect or an
origin change fails the URL check. A fetch, validation, read, parse, or
presentation failure renders the “Previous version unavailable” state with
Try again. Cancellation after unmount or replacement is silent, and late work
cannot change the replacement stage.

Parse the body as an inert HTML document. Preserve document-level comments
before and after the document element in their parsed order. The effective base
is the first `<base href>` in document order, resolved against the document
address, or that address when there is none or it does not resolve. Remove
every `<base>` and every `<meta>` whose `http-equiv`, after trimming ASCII
whitespace, equals `refresh`, ignoring ASCII case. Add no `<base>`. Serialize
the source doctype's name, public identifier, and system identifier before the
document element, or preserve its absence. A `srcdoc` document always renders
in no-quirks mode, so a version that relied on quirks or limited-quirks
rendering may differ from its original presentation; this is accepted.

Replace each relative address with its absolute form, resolved against the
effective base: every `src`, `href`, `xlink:href`, and `poster` attribute, the
`data` of an `<object>`, each `srcset` URL, and, in a `style` attribute or an
HTML or SVG `<style>` element, each `url()`, each `@import` string, and each
direct string argument of `image-set()` or `-webkit-image-set()`. An address
stays unchanged when it has a scheme, is empty after trimming ASCII whitespace,
or does not resolve. A fragment-only address (`#name`) stays too, except as the
address of an HTML `<a>` or `<area>` or an SVG `<a>`. This keeps CSS `url(#id)`
and SVG `<use href="#icon">` same-document references, and lets the guard below
recognize a same-document link by its resolved URL. The address edits also
apply in `<template>` contents and, recursively, in each `<iframe srcdoc>`
document, whose effective base uses the outer effective base in place of the
document address. Such a document keeps its `<base>` elements without `href`,
so `<base target>` still applies, and a `srcdoc` value with nothing to edit
stays byte-identical. Nothing else is rewritten. Decision: the viewer resolves
the addresses itself, because a host's `base-uri 'none'`, as on the Mokly Cloud
catalogue origin, blocks every `<base>` in a `srcdoc` document. Requiring hosts
to allow `base-uri 'self'` was rejected because it relaxes a security header,
and documenting the limit because relative images and links stay broken.

The viewer assigns that serialization to `srcdoc`, never `src`, on a frame
with exactly `sandbox="allow-same-origin"`. The presented document therefore
has the viewer origin while scripts, forms, popups, downloads, and top
navigation stay disabled. The frame carries `data-mokly-preview-source` with
the requested document address, which is also the fallback effective base
regardless of any provider-normalized final URL. A `srcdoc` document inherits
the embedding document's Content Security Policy; an embedded host must allow
the artifact origin and historical inline styles. An embedded live viewer
registers loaded fonts [as it does in comparison panes](./mokly-comparison-panes.md).

From document commit, and again after replacement and load, the parent
installs the guard before slow resources can leave links active. The guard
cancels every click, auxiliary click, and Enter activation on a link
regardless of target or download attributes, and it cancels form submission. When a link has a nonempty fragment and its resolved
URL without that fragment equals the document address, the guard scrolls the
matching target into view. Navigation stays cancelled, so `:target` does not
apply. Space keeps its scrolling default. If a later load is not the recorded
presentation document, the parent reapplies the accepted `srcdoc` and guard.

These edits exist only in memory; the generation's bytes stay identical.

Navigation, revision or source replacement, unmount, and viewport or scheme
changes fence late responses: a preview response can never replace another
entry's stage. Back/Forward, direct removed-entry URLs, stale or unknown
snapshot ids, a replaced generation, embedded controlled selection, and
several viewers on one page follow the
[fences](./mokly-shell-delivery.md#fetch-and-fences) of the shell delivery
contract and the pane [lifecycle](./mokly-comparison-panes.md#lifecycle).
Saved viewport and scheme choices are revalidated against the historical
views without inventing views.
