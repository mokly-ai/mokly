# Instance Copies

Status: The selection keeps no chosen copy yet. [Milestone 21 of the element inspection plan](../../plans/element-inspection.md#milestone-21-the-layers-model-in-the-viewer) adds it, with the copy that each way of selecting gives, the copy of a route and of the host's `scrollToInstance`, and the scroll to a later copy. The copy of a click and the scroll to a later copy read the place of each region that holds no element, which [Milestone 25](../../plans/element-inspection.md#milestone-25-rust-core-answers-of-2026-12-04) adds to the element map.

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
  and a row before the frame's
  [runtime check](./mokly-frame-elements.md#runtime-check) passes, take the
  first copy on the page.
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
  instance leaves the selection as it is.

A click that selects such an instance gives the copy that holds the clicked
[element](./mokly-frame-elements.md#element-under-the-pointer). When no copy
holds that element, as for a click on the text of a copy that renders only
text, the click gives the first copy that lies directly in that element: a
copy whose nearest enclosing element is that element. The map gives that
element: the parent of the copy's top elements, or, for a copy that holds no
element, the parent element of the place that the
[map](./mokly-element-map.md#format) records for the copy. Otherwise the click
gives the first copy. So does a click that carries no element, such as a click
before the runtime check passes or in a frame without element details. The
hover outline shows the copy that a click at that point would give.

The marked row and the opened path of the Layers tree, the outlines on the
canvas, the scroll of the frame's page, and
[Escape](./mokly-viewer-element-selection.md#escape-and-hover) use the chosen
copy. The host's `scrollToInstance` scrolls first, and the chosen copy follows
that scroll, as the list above says. When the chosen copy is a later copy that
holds no element, the page scrolls to the element beside the place that the
map records for the copy, else to the parent element of that place. Props,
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
because this names the exact copy wherever the map can, keeps the row rule of
Cal's decision, and keeps the frame messages of wire version 6. The first copy
for every such click was rejected, and so were a row that leaves the page
still or gives the first copy, a hit range in the frame's events with a scroll
to a range, and events that carry only the boxes of the hit range.

Decision of the element inspection orchestrator on 2026-12-04: before the
check passes, a row takes the first copy, as a component click does, because
the frame can scroll to a later copy only through an element request, and it
can make none before the check passes. A row that keeps its own copy and
scrolls after the check passes was rejected, and so was a tree with no row for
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
- [Element map](./mokly-element-map.md)
