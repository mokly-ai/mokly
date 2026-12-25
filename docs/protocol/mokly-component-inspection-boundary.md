# Component Inspection Boundary

Status: When several frames measure in one cycle, a host's instance highlight or instance pick can keep the old bounds of a frame that answers after another frame, until the next measurement. The late frame item (`plans/follow-ups/instance-layer-misses-late-frames.md`) draws the bounds of each frame when it answers.

This continues the
[component pages and screen inspection contract](./mokly-component-explorer.md#highlight-components).
It fixes how the shell draws the masks of a highlight and where their bounds
come from, and which frames the shell inspects.

## Highlight Masks And Bounds

Highlighting is shell-owned presentation over validated live DOM ranges: a
dimming mask with cutouts for the selected regions. It never sets opacity on a
consumer ancestor. It never clones component DOM, changes its position,
inserts layout wrappers, or alters its computed styles. Component pixels,
layout, and original opacity stay intact. The shell draws the mask above the
preview frame, also over a cross-origin frame, so consumer CSS cannot paint
over it or restyle it.

Every highlight mask, of Highlight components and of a host's highlight,
leaves the marks of the
[canvas selection](./mokly-viewer-selection-presentation.md#selected-instance)
clear: the ring of its outline, its handles, its name tag, its size tag, and
its padding value. The page inside the selected box keeps the look that the
highlight gives it. Decision of the element inspection orchestrator on
2026-12-09: the selection's marks read crisp over the scrim, because the
selection's name tag takes the place of the selected instance's label, and a
dimmed name tag does not read there. Dimmed marks were rejected for that
reason. A clear area for the whole selected box was rejected, because it
would undim a selected element that no highlighted instance holds.

Every highlight mask also leaves the marks of the
[hover outline](./mokly-viewer-selection-presentation.md#hover-outline)
clear: the ring of its outline and its name tag. Decision of the element
inspection orchestrator on 2026-12-09: the hover's name tag names what the
next click selects, so it reads crisp over the scrim, as the selection's name
tag does. A dimmed hover tag was rejected, because under the scrim its text
reads at about 1.5:1, under the 4.5:1 that the
[appearance contract](./mokly-viewer-appearance.md#palette-and-ownership) asks
of text.

Bounds come from the active composed document, support multi-root and text
ranges, and follow scroll, nested scroll containers, frame resize, pan and
zoom, fonts and images loading, and viewport and theme swaps. Clip to the
visible frame and its clipping ancestors; do not highlight unrelated content
covered by occluding elements. Clipping follows the containing block of fixed
elements, transformed ancestors, and inner scrollers. Zero-area and hidden
instances stay inspectable in the inspector without an invented rectangle.
Unsupported boundaries report unavailable inspection explicitly.

## Frame And Delivery Boundary

By default, package-owned shell code inspects its immediate, same-origin,
authenticated frame. Component metadata extends the Browse shell's ownership
validation. Unvalidated documents, nested frames, and comparison snapshots
receive no inspection privileges. Consumer scripts, forms, popups, and top
navigation stay disabled; do not loosen frame sandbox policy for this feature.

`build` writes the same entry details and the package-owned inspector code,
so saved variants, the inspector, backlinks, and highlighting work from the
static output without Serve. Composed documents keep normal content and
portable links; they do not require the interactive inspector. Temporary local
controls are governed separately by the
[controls contract](./mokly-component-controls.md).

The frame boundary lets the [viewer](./mokly-viewer.md) access boundaries,
highlighting, scrolling and frame events through the
[frame adapter](./mokly-frame-adapter.md). `sameOriginAdapter` encapsulates
same-origin document access without changing authentication, visuals or
sandbox. An explicit cross-origin host instead uses the nonce- and
origin-checked frame probe in published copies on a separate origin with
`allow-same-origin allow-scripts`. That host exception enables document
scripts; local frames and comparison snapshots keep their restrictions.
Host-only pick mode reuses Highlight components and adds no local control.
Instance lookup uses the [scoped identity contract](./mokly-instances.md), not
source locations, DOM text or guessed geometry. Public imperative highlighting
keeps entry, viewport, scheme, and flow-step scope through masks, labels and
emitted events. This differs from the workspace's intentional multi-view
highlighting of one selected key. Frame replacement ends host picking and
clears stale inspection under the viewer lifecycle contract.

## Related Docs

- [Component pages and screen inspection](./mokly-component-explorer.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe](./mokly-frame-probe.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Component instance identity](./mokly-instances.md)
- [Component controls](./mokly-component-controls.md)
- [Shared UI package](./mokly-ui-package.md)
