# Layers Tree

Status: A row's outline can stay on the canvas after its row goes, or names a layer that the row no longer names, while the pointer rests. [The follow-up item for the row outline](../../plans/follow-ups/layers-row-outline-outlives-row.md) ends it.

This continues the [inspector design](./mokly-component-inspector-design.md#inspect)
and the [element selection contract](./mokly-viewer-element-selection.md). The
Layers tree lists the layers of one frame's page: its component instances, its
elements, and its slots, nested as they nest on the page. A reader finds a
layer in the tree, selects it, and moves between the layers with the pointer,
the keyboard, or touch.

The tree is the one structure of the page in Inspect. Inspect has no second
list of the view's components, and the Selection section shows no path of
buttons. Decision by Cal on 2026-12-03: one tree in one shape serves the
pointer, the keyboard, and the overview, because one structure in one shape
cannot drift into two shapes. The rejected options kept a list of the view's
components or a keyboard path of buttons beside the tree, or added a switch
that hides the element rows.

## Place And Size

The [Layers tree layout](./mokly-viewer-layers-layout.md) defines the place
and the size of the tree in Inspect, the separator that splits Inspect's
height between the tree and the details, and the indent, the guides, and the
sideways scroll of the rows.

## Head

The tree lists one frame's page: the frame that holds the selection, else the
first frame that the canvas draws. The
[compact layout](./mokly-shell-device-chrome.md#compact-layout) says which
frames a phone's canvas draws. The head holds the label `Layers` and the label
of that frame, such as `Mobile · Light`. Below them, the head shows its lines
in this order:

1. The usage line, which is one of these:
   - While the frame's usage is pending: `Waiting for the component preview.`
     The tree shows no rows.
   - While the frame's usage is unavailable:
     `Component inspection is unavailable for this view.` The tree shows no
     rows. A frame that holds no page, such as the frame of a removed variant,
     shows this line too. The tree keeps such a frame while it holds the
     selection.
   - While the usage is ready and the view has no registered component:
     `No registered components are used in this view.`, above the element
     rows.
   - Otherwise, the count line of the frame's view, such as
     `12 instances · 5 components`.
2. While the usage is ready, the element-details line, which is one of these:
   - During the frame's pending state of element details: the loading line,
     `Loading element details…`. It is a polite status, as the waiting line
     is.
   - While the frame has no [element details](#frames-without-element-details):
     the unavailable line, `Element details aren’t available for this frame.`

A frame with element details shows no element-details line. The pending state
of element details starts when the frame first shows in Inspect, under the
[map rules](./mokly-viewer-element-selection.md#maps), or with a later
[read of the map](./mokly-element-map.md#reads). It ends when that read and any
runtime check after it settle, whatever the result. When they settle without
element details, the unavailable line replaces the loading line. The
[Selection](./mokly-component-inspector-design.md#selection) section says when
it shows these lines below its own head.

Decision of the element inspection orchestrator on 2026-12-04: the loading
line reads `Loading element details…`, as the product's other loading lines
read, and stands in the place of the unavailable line, which already has a
place in the head and in Selection. It ends when the read and the checks
settle, whatever the result, not only when a check passes, so that it shows
only while the viewer reads the frame's map or runs its checks.

## Rows

The tree reads three sources:

- [The frame's map](./mokly-element-map.md#reads) gives each element's tag,
  parent, owner region, `id`, and `class`.
- The map's region table gives each component region and each slot region.
- The frame's [usage](./mokly-component-usage-records.md) gives each
  component's title and instance id, and each region's enclosing region.

The tree reads the map that the viewer loads under the
[element selection contract](./mokly-viewer-element-selection.md#maps). The
tree has three kinds of row:

- A component row stands above the top elements of each component region. It
  names the component's title and the instance id, such as `Action · primary`.
- An element row names its element by its tag and its first class, such as
  `div.example-toolbar-actions`, as the selection's name tag does.
- A slot row stands above slot content. It names the slot and the
  [writer](./mokly-viewer-element-selection.md#terms) of the content, such as
  `children · from Welcome`.

Each row stands under the row of the innermost element, instance region, or
slot region that holds it on the page. So slot content sits under its
[holding component](./mokly-viewer-element-selection.md#terms), below its slot
row. An instance that renders in several places has a component region for
each [copy](./mokly-viewer-instance-copies.md#chosen-copy), so each copy
has its own component row. No row shows the page's text.

An instance region or a slot region can hold no element, such as an instance
that renders nothing or only text, or a slot that holds only text. Its row
stands at the place that the [map](./mokly-element-map.md#format) records: its
parent element, and its position among that parent's children. Rows at one
place keep region order. The row holds no element row, only the rows of the
regions inside it. A region whose own content is only nested regions with
elements needs no record, because its row stands above its first element.

Decision of the element inspection orchestrator on 2026-12-02: no row shows
text, because the map holds no text, and no text leaves the frame. Decision of
the element inspection orchestrator on 2026-12-03: a component instance with
no element keeps a row, so that every instance that the count line counts has
a row. No click on the canvas can select an instance that renders nothing.
Decision by Cal on 2026-12-04: the map records the place of each region that
holds no element, because the tree then places its row exactly from build data.
A row after the element rows of its enclosing region was rejected, because it
can stand away from its true place on the page. A position that each frame
adapter reports was rejected, because it adds a reply to the cross-origin wire.

## Open Rows

The tree opens a frame's page at its default depth. At this depth, each element
row and each slot row that holds a component stands open, so the paths down
to the outermost components show. Every other element row and slot row stays
closed, and every component row stays closed. When the reader opens a
component row, the rows inside it follow the same rule.

A selection opens each row on its path and its own row, whatever its kind. It
marks its row and scrolls the row into view in the tree's scroll region. On an
instance with copies, that path and that row are those of the
[chosen copy](./mokly-viewer-instance-copies.md#chosen-copy). So a
selected component shows its top elements, and a selected element shows its
children. Every other row stays as the reader left it.

When the tree's frame changes, such as after a frame pick in the compact layout
or a change of the Frames filter, the tree opens at its default depth. When a
selection clears on the same frame, each row stays as the reader left it.
Opening or closing a row selects nothing, so it does not focus the
[highlight](./mokly-component-explorer.md#highlight-components).

While the tree lists the component rows alone, as during the
[pending state](#head) of element details, the default depth leaves every
component row closed. When the frame's runtime check passes, the element rows
join the tree. Each row that the reader opened stays open, and the element
rows open at the default depth and on the selection's path.

Decision of the element inspection orchestrator on 2026-12-03: the default
depth opens only the rows that hold a component, because it shows the
outermost components with few open rows. In Welcome it opens 12 rows, against
23 when every row outside a component opens. Decision of the element
inspection orchestrator on 2026-12-03: a new frame opens at the default depth,
because the open rows belong to the frame that the reader opened them in.
Decision of the element inspection orchestrator on 2026-12-04: when the
element rows join, each row that the reader opened stays open, because the
tree still lists the frame that the reader opened the rows in.

## Pointer And Keys

A press on a component row or an element row selects its component or element
on the tree's frame. The frame becomes the
[active frame](./mokly-shell-canvas-active-frame.md), its page scrolls
to the selection, and the details below the tree show it. On a phone, the
[compact layout](./mokly-shell-device-chrome.md#compact-layout) says how the
canvas then keeps the selection above the Inspect sheet. A component row
gives the selection its own copy as the chosen copy, so the page scrolls to
that copy. Before the frame's runtime check passes, and on a frame without
element details, it gives the first copy, as
[Instance Copies](./mokly-viewer-instance-copies.md#chosen-copy) says. A
slot row selects nothing, because a selection holds a frame, an instance, or
an element. A press on a slot row opens or closes it, as a press on a
[folder row](./mokly-folders.md#rows-and-clicks) of the catalogue tree does.

A row under the pointer takes a hover fill. On a component row or an element
row, the canvas then draws the hover outline and the tag of the row's
component or element, as a hover on the frame does, so the reader finds the
layer on the page. A slot row has no component or element, so the pointer on
it draws no outline on the canvas. The outline shows what a press of the row
selects, also while Highlight components is on. As on the frame, the compact
layout and a host's pick draw no such outline, and a row of what is selected
already draws none. Decision of the element inspection orchestrator on
2026-12-09: a row's outline follows the row's press, which ignores the
highlight, because the outline shows what a selection would be. An outline
that follows the click rule of the highlight was rejected, because it would
show a component where the row selects an element.

The tree is a tree widget with one tab stop. Up and Down move between the
rows, and Home and End move to the first and the last row. Right opens a
closed row, and on an open row it moves to the row's first child. Left closes
an open row, and on any other row it moves to its parent. Enter does what a
press on the row does. The tab stop is the row that the reader last moved to
or pressed, else the selection's row, else the first row, and a new selection
takes the tab stop. While a row holds the focus, a new selection's row takes
the focus too, and a selection without a row, such as a cleared selection,
leaves the focus and the tab stop on the focused row. Decision of the element inspection orchestrator on
2026-12-02: one tab stop for the tree, not one for each row, because a view
of the example catalogue holds a median of 261 elements. Decision of the
element inspection orchestrator on 2026-12-09: Home, End, and the moves of
Right and Left follow the WAI-ARIA tree pattern, because a long tree needs
them. A Right that does nothing on an open row was rejected. Decision of the
element inspection orchestrator on 2026-12-09: the focus follows a new
selection's row, so that the focus, the tab stop, and the keys act on one
row. Keys that act from the tab stop while another row holds the focus were
rejected.

## Frames Without Element Details

A frame without element details shows component rows only. They nest as the
usage ranges nest on the page, so each component row stands under the
component that holds it. The [head](#head) shows the element-details line
below its usage line. The rule covers these frames:

- A mount whose adapter has no
  [element methods](./mokly-frame-elements.md#public-interface).
- A frame whose [read of the map](./mokly-element-map.md#reads) fails, or whose
  map is [invalid](./mokly-element-map-validity.md#rules).
- A frame whose last [runtime check](./mokly-frame-elements.md#runtime-check)
  failed, until a later check under the
  [map rules](./mokly-viewer-element-selection.md#maps) passes.

During the [pending state](#head) of element details, the tree lists the same
component rows, nested in the same way. A press on a component row selects its
component at once, as a component click on the frame does. When the pending
state ends without element details, the rows stay as they are.

Decision of the element inspection orchestrator on 2026-12-02: such a frame
shows no element rows, because a failed check means that the element numbers
can point at the wrong elements. Decision of the element inspection
orchestrator on 2026-12-04: during the pending state, the tree lists the
component rows alone, because the element rows come from the map, whose
numbers can point at the wrong elements until the check passes. The usage
records give the component rows, so these rows work at once.

## Mockups

The [inspector mockups](./mokly-component-inspector-mockups.md#artboards) list
the artboards of the Layers pages. The
[Canvas design inventory](./mokly-shell-canvas-inventory.md) lists every
artboard.

## Related Docs

- [Layers tree layout](./mokly-viewer-layers-layout.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Component pages and screen inspection](./mokly-component-explorer.md)
- [Element map](./mokly-element-map.md)
- [Component usage records](./mokly-component-usage-records.md)
- [Shell canvas frames and compact layout](./mokly-shell-device-chrome.md)
