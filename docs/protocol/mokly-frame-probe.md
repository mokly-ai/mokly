# Frame Probe

Status: A copy that a page script stamps from a template at another place still breaks the order of the start markers and disables inspection for the view, until the copied template item (`plans/follow-ups/copied-template-markers-break-order.md`) decides how such a copy holds its region. Writing the live nodes waits for Milestone 6 of the live screens plan (`plans/live-screens.md#milestone-6-static-build-and-publish`) and Milestone 7 (`plans/live-screens.md#milestone-7-serve`).

The frame probe is the in-frame script of the cross-origin
[frame adapter](./mokly-frame-adapter.md). The
[frame package](./mokly-frame-package.md) builds it. Decision: the script and
all its published names use the name frame probe, not inspector, which stays
the name of the shell's inspector panel.

## Publication Boundary

The static build injects the dependency-free frame probe IIFE from
`mokly-viewer/client/frame-probe.js` into **the current documents it writes only**,
after marker validation. It supplies an inert allowlisted map of
instance keys to range ids/parents and validated logical-link identities from
that document's accepted metadata, so `r-n` regions can be resolved without
reading the catalogue; the frame probe locates each range through the
`mokly-instance` and `mokly-slot` comment markers that served and built
documents keep under the [comparison contract](./mokly-comparison.md#markers). Bound this map to the
[wire protocol limits](./mokly-frame-probe-wire.md#wire-protocol-v3) and 262,144
UTF-8 bytes; oversized maps disable cross-origin inspection explicitly. No
private evidence or source text is embedded. Unowned files get no frame probe
or map. The build validates consumer resources before injection, and its
ownership inventory lists the injected package resource afterward.

The inert `template[data-mokly-frame-probe]` contains JSON with `ranges` and
`links`, plus optional `error: "limit" | "unavailable"`. Range index `n` denotes
`r-n`; each tuple is `[instanceKey | null, parentIndex | null]`. Null keys denote
slots and a component page's root region under [range markers](#range-markers);
parents refer only to earlier indices and must match actual nesting.
Distinct keys derive from these authenticated ranges, including empty pairs.
Links use `FrameNavigation` without `activation`, with at most 1,024 distinct
identities. Overflow publishes an explicit error map, never a truncated map.
A logical link whose path, ASCII fragment, or target cannot satisfy the
[wire grammar](./mokly-frame-probe-wire.md#wire-protocol-v3) is omitted from this map. It keeps its portable fallback link. Other links and
instance ranges remain inspectable.
Each accepted native link receives `data-mokly-frame-probe-link="n"`, indexing
the deduplicated `links` array. Consumer-authored frame probe markers and link
indices are rejected. Both publication nodes are inserted into the head so body
child positions remain unchanged, including implicit heads. The current document of
a [live view](./mokly-live-screens.md#which-views-run-live) also holds the
[live nodes](./mokly-live-screens-frame.md#the-live-map) in its head.

The script is the first node of the head and the map is the last. So the
browser resolves and runs the script before an authored `<base href>`, an
authored `Content-Security-Policy` meta element, or an authored script acts on
the document. The probe reads the map at the
[handshake](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake),
after the load. A `hello` that comes before the map is complete, or before the
document has a body, starts no session. The script removes its own
element as it runs, so the scripts and the selectors of the page find the
authored nodes in their authored places. In a frame without scripts, the element
stays first in the head. A selector that depends on the first node of the head,
such as `head > style:first-child`, then does not match. Decision: the map
stays last, because a map of up to 262,144 bytes before an authored charset
would push it out of the bytes that a browser scans for it.

## Range Markers

The frame probe and the same-origin adapter authenticate ranges from the same
markers. Range `r-n` is the region between a `mokly-instance` or `mokly-slot`
start marker with `id="r-n"` and the end marker of the same kind and id. Start
markers appear in range order, each inside the region of its parent tuple. An
instance marker belongs to a tuple with a key and carries that key as its
`instance` attribute; a slot marker belongs to a tuple without a key; an end
marker carries only `id`. The other attributes (`path`, `props`, `name`, and a
slot's `instance`) are not authenticated, and other comments are not markers.
A malformed marker, or a marker that disagrees with the map, makes inspection
fail with `invalid-boundary`.

A parsed HTML `template` keeps its children, markers included, in its
content, outside the document's tree. A region whose markers the document's
tree lacks takes them from the content of a template, or of a template inside
that content, at the place of the template. Its range is empty there, so the
region has no boxes and holds no pointer target. The markers of the
document's tree win, so a copy that a script stamps from a template holds the
region.

On a component entry's document the core writes no marker for the root region
`r-0`. Its tuple is `[null, null]` at index 0, its range is the content of
`body`, and its owner is the entry, the page's root component. Every marked
region nests in it, so a top-level marked range names index 0 as its parent.
A slot always has a parent, so no other tuple is `[null, null]`. A screen has
no root region; content outside every region belongs to the screen.

## Presentation

The script draws nothing in the preview document: no mask, no outline, and no
label. It reports instance boundaries, geometry notifications, hovers, picks,
catalogue link activations, and external link activations, under the
[wire protocol](./mokly-frame-probe-wire.md#wire-protocol-v3).
On request it measures the box model of one instance, under the
[box model rules](./mokly-frame-box-model.md) and the
[`measure` request](./mokly-frame-probe-wire.md#wire-protocol-v4). On request
it also measures the document's [content box](./mokly-frame-content-box.md).
It reports [canvas input and focus](./mokly-frame-canvas-input.md) while the
host subscribes to those events. Hover and click can name the element under
the pointer by its session id. On request the probe lists the element layers
of its document, measures listed elements and the box model of one element,
scrolls to an element, and picks an element, and it reports a change of the
layers, under the [frame elements contract](./mokly-frame-elements.md) and the
[version 7 messages](./mokly-frame-probe-wire-v7.md).
The content box follows the document's own layout, so a component that fills
its block shows at full width. The shell draws the
[Highlight components](./mokly-component-explorer.md#highlight-components)
visuals from the reported boxes, for highlights and picks alike, as the
[frame adapter contract](./mokly-frame-adapter.md) requires. It draws the
[canvas selection](./mokly-viewer-selection-canvas.md) from the reported boxes
and the box model. Host labels and keyboard-accessible instance lists use
public catalogue titles. Do not clone or restyle consumer content. After a
start, the probe answers under the
[live session rules](./mokly-frame-probe-wire-v11.md#a-live-session).

Outgoing fields contain only validated ASCII identities and control values,
numeric geometry and input values, session ids, the element layers of the
[trust rule](./mokly-frame-elements.md#trust-rule), focus visibility, and the
bounded web URL of an
[`external-link` event](./mokly-frame-probe-wire.md#wire-protocol-v6).

## Delivery Constraints

Comparison snapshots stay byte-unmodified. Served documents do too, unless
Serve has a [host origin](./mokly-serve-host.md#frame-probe) or serves them on
its [live port](./mokly-serve-live-port.md#what-it-serves). No snapshot
embeds the script. A pinned after pane presents a current document with the
script and its metadata inert, because the pane frame runs no script. No pane
negotiates a session. Local script-disabled frames keep the same-origin
adapter's inspection even when published copies contain the inert script.
No React, server module, cookie, or host-specific integration is included in
the IIFE. Its one network request is the import of a live runtime at an
[accepted start](./mokly-frame-probe-wire-v11.md#live-start). The built `client/frame-probe.js` stays within its
script budget of **31,744 bytes, minified and uncompressed**. A change that
needs more room raises the budget to the measured size of the built probe,
rounded up to the next 256 bytes, and the unit stays minified, uncompressed
bytes. Decision: the budget follows the probe's measured size, because the
probe grows with each feature that needs it, and the budget still stops growth
that no change asked for. A fixed headroom, a second script, a gzip budget,
and no budget were rejected: no change needs the headroom yet, a second script
adds a network request, a gzip budget changes the unit of the rule, and no
budget removes the guard.
The budget excludes the separately bounded per-document inert metadata, which
is not executable code.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame package](./mokly-frame-package.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Static delivery](./mokly-export-delivery.md)
- [Live screen frames](./mokly-live-screens-frame.md)
