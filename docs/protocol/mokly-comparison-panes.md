# Comparison Pane Presentation

Status: A comparison document read whose body cancel never settles still keeps the loading state, until the body cancel item (`plans/follow-ups/catalogue-read-waits-for-body-cancel.md`) shows the failure state.

## Behavior

Compare works on the frames of the
[canvas stage](./mokly-shell-canvas-stage.md): each shown frame of a
[compared row](./mokly-selected-comparisons.md) compares its own view, and a
row that does not compare keeps its current frames. Overlay, Difference and
Swipe show both versions inside each compared frame; Side by side shows the
two versions of one chosen frame next to each other. With
Scroll together on, page scrolling and paired inner panels move together under
the [scrolling contract](./mokly-comparison-scrolling.md), so versions cannot
drift where both have range. Each version renders at its frame's viewport
size, so full-height sections, fixed bars, and sticky headers look as they do
in Current. Links and forms do nothing, anchors and scroll keys reach inner
regions before the page, and text stays selectable. Readers compare a linked
screen through the catalogue, where every screen has its own comparison.
Loading, failed, refreshed, and renewed comparisons keep the product copy,
and Try again repeats the request. No count or percentage of changed pixels
is ever shown.

## Presentation

Serve, the static build, and embedded viewers with either adapter use one
presentation path for every pane document. Once a compared row's generation
is established, the viewer fetches every document that the row's shown frames
need, before reporting ready.
Each address must be on the configured source origin beneath the
[root of its side](#pane-roots).
The GET carries the comparison's abort signal. The standalone shell uses
`credentials: "same-origin"` and the embedded viewer uses `credentials: "omit"`.
An embedded viewer with a [host transport](./mokly-shell-fences.md#host-transport)
passes the read to the transport and keeps every check below.

Each pane resolves resources against its presentation address. For each
pane except a marked before pane in pinned delivery, this is the fetched
document's address. The after pane of a pinned comparison therefore
resolves resources under `static/`.

A marked view is a view with `sameDocument: true` under the
[entry detail rule](./mokly-entry-details.md#same-document). In pinned
delivery, the before pane of a marked view fetches the view's current
document. Its presentation address is the view's before snapshot address, so
the resources of that document resolve on the before side. The viewer fetches
the current document once for both panes of the view. The frame's
`data-mokly-preview-source` names the fetched address. The viewer applies the
marker only to a view that has both sides, in an entry whose `before` path
equals its path. In live delivery, the marker changes nothing.

Acceptance, parsing, and transformation follow the
[removed previews contract](./mokly-removed-previews.md#frames-and-lifecycle)
exactly: the final URL must be the requested address or its
provider-normalized extensionless form on the same origin, the status OK, the
MIME essence `text/html`, and the counted body at most 64 MiB. The body is
parsed without scripting; `<base>` elements and `<meta http-equiv="refresh">`
directives are removed, no `<base>` is added, relative addresses are replaced
with absolute ones resolved against the effective base, and the doctype and
every other node are otherwise serialized unchanged. A current document keeps
the [frame probe](./mokly-frame-probe.md#publication-boundary) script,
template, and link attributes. They get no edit beyond that address
resolution, and they stay inert because the pane frame runs no script. The
result is assigned to `srcdoc`, never `src`, on a frame with exactly
`sandbox="allow-same-origin"`, no script permission and `scrolling="no"`, so
the document has the viewer's origin in every host while scripts, forms,
popups, downloads, top navigation and user scrolling of the frame stay
disabled. The frame carries `data-mokly-comparison-frame`, never the
removed-preview marker `data-mokly-preview-frame`, and
`data-mokly-preview-source` with the requested address of the fetched
document. A `srcdoc`
document renders in no-quirks mode; both versions of a comparison share that
mode, so they stay comparable with each other even where one differs from its
original presentation, which is accepted.

The parent installs the read-only guard from the removed previews contract in
every pane document as soon as it commits, before slow resources let it load:
it cancels every link and form activation and reapplies the accepted `srcdoc`
and guard if the frame ever loads another document. A same-document anchor is
revealed under the [scrolling contract](./mokly-comparison-scrolling.md#anchors)
instead of navigating, so the shell URL and heading stay unchanged. `:target`
does not apply. Pane frames never enter either frame adapter: no handshake,
inspection, geometry, marker, or navigation message exists for them, and the
only privileges a pane gains are same-origin measurement, programmatic
scrolling, key forwarding, and the guard. With a live source, the viewer
also registers the loaded font faces of each version in its pane document
before the pane reports ready, including a pinned pane of a live source.
The viewer reads the same-origin stylesheets and binary fonts through its
read environment. It follows the preferred style set, skips disabled links
and late imports, and applies the import's media and support conditions in
the pane. The pane keeps its stylesheets and script-disabled sandbox.

Captured snapshot files, the details, packaged artifacts, and served bytes
stay byte-identical. The edits above exist only in the in-memory presentation.

### Pane Roots

A before snapshot address is beneath `snapshots/before/` of the row's
immutable generation. The live selection redirects to that generation. The
index's `comparisonUrl` names the generation in pinned delivery. The live
after address is beneath that row's `snapshots/after/`. Pinned after panes
and pinned before panes with `sameDocument: true` fetch current documents
beneath `static/mokly-generated/` at the source origin root. The loader
admits a document address strictly beneath the applicable root.

The entry detail gives the entry identity, view axes, view state, and
`sameDocument` marker. The reader derives a snapshot address as
`snapshots/<side>/mokly-generated/<viewRoute(...)>` and a current document
address as `static/mokly-generated/<viewRoute(...)>`. The before snapshot
uses the detail's `before` path, which names a
[moved](./mokly-moves.md) entry's previous path. The index and details carry
no entry route or snapshot path.

## Scrolling

The [comparison scrolling contract](./mokly-comparison-scrolling.md) owns frame
sizing, page ranges and measurement, instant writes, shorter-document
translation, value-based echoes, inner-region mirroring, keys, and anchors; the
[region pairing contract](./mokly-comparison-region-pairing.md) owns how regions
pair, and the [Scroll together contract](./mokly-comparison-scroll-together.md)
owns the reader preference. Sizing a screen's frame to its document is
rejected: it distorts viewport units, fixed bars, and sticky headers and can
feed a document's height back into itself without converging. A component's
frame is the one exception: it takes the larger width and height of its two
versions, measured once when both documents load, under the
[canvas frames contract](./mokly-shell-device-chrome.md#canvas-frames), so no
later measurement changes its size.

## Layout

Each shown frame of a compared row compares its own view, at its own size and
in its own scheme, with its own viewport and page offset. A stacked comparison,
Overlay, Difference or Swipe, shows both versions inside the frame: one shared
viewport fills the frame, and the Before layer and the Current layer are
stacked at full size in it. Both layers paint an opaque screen background in
the frame's scheme. The Current layer is the top layer: at 50% opacity in
Overlay, with CSS difference blending over the opaque Before layer in
Difference, and shown only to the right of the divider in Swipe. Wheel and
touch input over the stack reaches the document that shows on top at that
point. A movable inner region handles it there; otherwise the non-scrollable
frame lets the browser chain it to the shared page viewport.

Swipe splits each compared frame at one vertical divider: the version before
shows to its left, and the current version to its right. The divider has a
round grip in the middle of its line, and a tag at the top on each side names
its version, Before and Current. Every compared frame draws the divider at the
same place, so a drag on any grip moves it on every compared frame. Swipe opens
with the divider in the middle. A focused grip moves with the arrow keys, and
Home and End send it to its ends. The grip and the tags keep their size at
every zoom. Decision: Swipe is a fifth mode and Overlay keeps its half-opacity
view, rather than Overlay becoming a divider, so that both ways to compare in
one frame stay available.

Side by side compares one frame at a time: the version before beside the
current version, each in its own frame, whose tag, Before or Current, comes
before its label. The frame chips of the
[Changes tab](./mokly-changes-controls.md#changes-tab) choose the compared
frame. It starts on the first shown frame of a compared row, or on the picked
frame in the compact layout, whose frame picker picks another frame's pair. The
canvas shows the pair at the largest zoom that fits both versions. Decision:
Side by side shows one frame's pair, not every pair at once, because eight
frames do not fit a readable zoom. Both versions share the pair maximum range
of the [scrolling contract](./mokly-comparison-scrolling.md#page-scroller), so
their ranges always match. With Scroll together on, their page offsets and
paired inner regions mirror in both directions. With it off, each pane scrolls
independently.

A pane whose document is missing keeps an explicit message under its Before
or Current label, and the comparison falls back to Side by side. A missing
Before side reads “This screen did not exist before.”, and a missing Current
side, such as the current side of a removed component variant, reads “This
screen has been removed.”. A component comparison says “variant” in place of
“screen”: “This variant did not exist before.” and “This variant has been
removed.”. The removed Compact variant of the component explorer,
`viewer-design/canvas/components/removed/changes`, depicts the missing Current side
of a component comparison.

An app shell may keep a zero-range page while its panels scroll. Those inner
regions pair and mirror by authored name, id, role and accessible name, or a
conservative scored fallback. A shorter counterpart stops at its own end
without restyling snapshot elements. Overlay, Difference and Swipe always
retain one structural page offset in each frame; turning Scroll together off
affects their inner regions, not that shared page scrollbar. The scrolling
contract defines every case.

## Alignment Invariant

No comparison frame is ever user-scrollable in any mode, viewport, scheme, or
host. With Scroll together on, every layer document receives its frame's page
offset in the handler that observed it, and every paired inner region receives
both source offsets in that region's handler. Pages and regions clamp at their
own ends; only a shorter page's frame is translated, never snapshot elements.
Side by side offsets may differ only while the reader has explicitly turned
the control off. Overlay, Difference and Swipe keep one page offset in each
frame even then.

## Lifecycle

The comparison reports ready only when every selected pane document has an
accepted presentation, so a stack never appears with one layer missing; until
then the canvas shows “Loading comparison…” and is busy. A failed comparison
request, or a fetch, validation, read, parse, or presentation failure, renders
“The comparison could not be loaded.” with Try again. Its details show “The
comparison is unavailable.” for each of these failures. An embedded host also
receives the comparison error. A failed row shows that failure, with its own
Try again, on its own frames while the other rows compare, and the canvas holds
the failure only when every shown row failed. A row's Try again fetches that
row again, and Refresh and the canvas's Try again fetch every compared row
again; the viewer presents the fetched documents anew.

Each compared row's loaded comparison shares one fetch of a document between
the panes that present it. It caches one presentation for each fetched address
and presentation address.
Mode, compared frame, viewport and scheme switches keep each row's comparison
and its cache, after live delivery renews the row's generation as
[selected comparisons](./mokly-selected-comparisons.md) require, and present
only documents not yet accepted. A move between the entries of one variant set
keeps the mode and every compared row's comparison, its pending work and its
cache, because the canvas keeps the same rows. Current, navigation to another
section, evidence or source replacement, and unmount cancel every row's pending
work and discard every row's cache. A newly loaded comparison of a row, from
Refresh, Try again or a renewal that found a new generation, cancels that row's
pending work and discards its cache. A late response therefore never presents a
document in another row's stack, and presentations are never shared across
generations.

## Embedded Fetch Set

An embedded viewer with pinned delivery reads the advertised generation's
`snapshots/before/` documents and current documents in `static/mokly-generated/`.
Live delivery reads Serve's selection route, the selected generation root,
and its `snapshots/before/` and `snapshots/after/` documents. Each document
read stays beneath the [root of its pane side](#pane-roots). The live pane
also reads referenced stylesheets and fonts on the source origin. These
resources follow the
[delivery header rules](./mokly-export-delivery.md#headers-caching-and-revalidation).
The host CORS rule of that contract covers the whole catalogue origin, so it
covers each of these reads.
A [host transport](./mokly-shell-fences.md#host-transport) can send the reads.
A `srcdoc` document inherits the embedding document's Content Security Policy.
The host must allow the artifact origin and generated inline styles for the
resources a pane document needs.
No comparison document is fetched until a reader selects a diff mode.

## Design References

The design catalogue depictions of every pane state, in both viewports and
schemes, are inventoried in
[comparison pane design references](./mokly-comparison-pane-designs.md).
