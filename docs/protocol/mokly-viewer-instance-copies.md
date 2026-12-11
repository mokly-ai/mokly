# Instance Copies

Status: The copy rules still read an element map and wait for a runtime check, until [Milestone 3 of the element data plan](../../plans/element-data-from-the-page.md#milestone-3-viewer-reads-layers-from-the-frame) reads the frame's layers. On a page that scrolls smoothly, the chosen copy can still be a copy from before the scroll, until [the smooth scroll item](../../plans/follow-ups/frame-scroll-follows-smooth-scroll-behavior.md) measures the copy that the scroll brings into view.

This continues the [canvas selection contract](./mokly-viewer-selection-canvas.md).
It defines the copies of an instance, the copy that a selection keeps, and what
that copy changes.

## Chosen Copy

A slot can render one instance in several places with one instance key, under
the [usage records](./mokly-component-usage-records.md#ownership-and-ordering).
Each place is a copy: one rendered region of the instance, with its own range.
The selection of such an instance keeps the instance key, and it keeps the
chosen copy beside the key:

- A row of the [Layers tree](./mokly-viewer-layers.md#rows) gives its copy,
  and a [highlight label](./mokly-component-explorer.md#highlight-components)
  gives the copy at whose box the label stands.
- A click on the canvas gives a copy under the click rule below, and an Escape
  from an element gives the copy that holds the element.
- A row in a frame without
  [element details](./mokly-viewer-layers.md#frames-without-element-details),
  and a row before the frame's first
  [list of layers](./mokly-viewer-element-selection.md#layer-reads) settles,
  take the first copy on the page.
- A route that names an instance selects it with no scroll of the frame's
  page. It gives the first copy whose range shows a box in the frame's first
  list of instance boundaries after the selection, else the first copy. Until
  that list comes, the chosen copy is the first copy.
- The host's
  [`scrollToInstance`](./mokly-viewer-selection.md#selection-events-and-imperative-use)
  scrolls the frame's page to an instance key under the `scrollTo` rule of the
  [frame adapter](./mokly-frame-adapter.md#public-interface). When it names
  the selected instance, the chosen copy becomes the copy that its scroll
  brings into view: the first copy whose range shows a box in the frame's
  first list of instance boundaries after the scroll, else the first copy.
  Until that list comes, the chosen copy stays. A call that names another
  instance leaves the selection as it is. A call that rejects leaves it as it
  is too.

A click that selects such an instance gives the copy that holds the clicked
[element](./mokly-frame-elements.md#element-under-the-pointer). When no copy
holds that element, as for a click on the text of a copy that renders only
text, the click gives the first copy that lies directly in that element: a
copy whose nearest enclosing element is that element. The frame's
[element layers](./mokly-frame-elements.md#element-layers) give that element:
the parent of the copy's top elements, or, for a copy that holds no element,
the parent element of the place that the layer list gives for the copy.
Otherwise the click gives the first copy. So does a click that carries no
element, such as a click before the first list of layers settles or in a frame
without element details. The
hover outline shows the copy that a click at that point would give.

The [click rule](./mokly-viewer-element-selection.md#clicks) compares a click
with the selected component as a place: the chosen copy of a selected
instance, or the copy that holds a selected element. A click names its copy
when a copy holds the clicked element, when only one copy lies directly in
that element, or when the key has one copy. A click that names another copy
of that instance selects that copy first, as a click on another component
does, and the next click there selects an element of it. A click that names
no copy counts by its key alone, so a click that gives the first copy only as
the fallback above never moves the selection to another copy. While Highlight
components is on, the place plays no part: each click selects its component.
The hover outline shows what such a click would select.

Decision of the element inspection orchestrator on 2026-12-08: a click on
another place of the selected instance selects that place first, because the
outlines, Escape, and the chip of a selected element already use the chosen
copy, and a click on another component also selects that component first. A
key rule, under which a click on another copy counts as a click on the
selected component and a reader reaches that copy only through Escape, was
rejected. So were a place rule for a selected instance only, and a rule under
which a fallback copy can move the selection.

The marked row and the opened path of the Layers tree, the outlines on the
canvas, the scroll of the frame's page, and
[Escape](./mokly-viewer-element-selection.md#escape-and-hover) use the chosen
copy. The host's `scrollToInstance` scrolls first, and the chosen copy follows
that scroll, as the list above says. When the chosen copy is a later copy that
holds no element, the page scrolls to the element beside the place that the
layer list gives for the copy, else to the parent element of that place. Props,
Used by, and the host events keep the instance key, and they name no copy.

Decision by Cal on 2026-12-04: the selection keeps the chosen copy beside the
key, because the scroll, the marked row, the outlines, and Escape then follow
one rule, with data that the viewer already loads. These options were
rejected: a mark on every row of the key, with a scroll to the first copy; a
row that gives only the scroll target; copy identity in the frame events; and
a range id for the frame's `scrollTo` in wire version 6.

Decision by Cal on 2026-12-04: a route and a host call take a copy that the
page shows, the first copy that shows a box, because the reader then sees the
outline on the copy that the page shows, and no frame message changes. A
scroll to the first copy only, which does nothing when that copy renders no
box, was rejected, because an instance whose first copy is hidden would then
show no outline and no scroll, although a later copy shows. A `scrollTo` reply
that names its range was rejected, because it changes the version 6 reply and
puts copy identity in a frame message. For a scroll, the first copy that shows
a box before the scroll was rejected, because a copy outside the frame's
viewport shows no box, while `scrollTo` scrolls to it.

Decision of the element inspection orchestrator on 2026-12-04: a route selects
with no scroll of the frame's page, and the host's `scrollToInstance` on the
selected instance moves the chosen copy, because Cal's answer keeps the scroll
as it is, with no scroll for a route, and still puts the outline on a copy that
the page shows, with no new frame message. A route that first scrolls the
frame's page to the key was rejected, because no decision adds that scroll, and
so was a rule for a route only, because Cal's answer names a host call too.

Decision of the element inspection orchestrator on 2026-12-04: when no copy
holds the clicked element, a click gives the first copy that lies directly in
it, and a later copy without elements scrolls beside its recorded place,
because this names the exact copy wherever the layers can, keeps the row rule
of Cal's decision, and keeps the hover and click messages of the wire. The first copy
for every such click was rejected, and so were a row that leaves the page
still or gives the first copy, a hit range in the frame's events with a scroll
to a range, and events that carry only the boxes of the hit range.

Decision of the element inspection orchestrator on 2026-12-04: before the
first list of layers settles, a row takes the first copy, as a component click
does, because the frame can scroll to a later copy only through an element
request, and the viewer can make none before it holds the layers. A row that
keeps its own copy and scrolls after the list settles was rejected, and so was a tree with no row for
a later copy while element details load.

Decision of the element inspection orchestrator on 2026-12-04: a highlight
label gives the copy at whose box it stands, because the selection keeps the
copy where the reader clicked, as a row and a canvas click do, and the rule
still holds if the highlight draws a label for each copy. Always the first
copy was rejected.

## Related Docs

- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Canvas selection presentation](./mokly-viewer-selection-presentation.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Component usage records](./mokly-component-usage-records.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame elements](./mokly-frame-elements.md)
