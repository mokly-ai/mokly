# Layers Tree

Status: Not built yet. [Milestone 21 of the element inspection plan](../../plans/element-inspection.md#milestone-21-the-layers-model-in-the-viewer) builds the tree's rows and their rules, with the chosen copy of an instance and the pending state of element details. [Milestone 25](../../plans/element-inspection.md#milestone-25-rust-core-answers-of-2026-12-04) adds to the element map the place of each region that holds no element, and [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) shows the tree at the top of Inspect, with the line in its head that says that element details are loading.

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

The tree is the top part of Inspect in the right panel. It stands above the
Selection section, in its own scroll region. It shows while Inspect is
selected. The Browse tab and Changes do not show it. The catalogue stays in
view at the left. The tree takes the panel's full width: 312px, or 284px below
1180px.

A separator that the reader drags splits Inspect's height between the tree and
the details below it: Selection, Props, and Usage. The details scroll apart
from the tree, so a new selection scrolls them to the Selection section.

- The split starts with two fifths of the panel's body for the tree's region.
- The tree's region takes up to its share of the height, and less while its
  open rows need less.
- The separator keeps the tree's head and three rows above it, and the head of
  the Selection section below it.
- Up and Down move the separator by 16px, Home and End move it to its bounds,
  and a double-click restores the starting share of two fifths.
- The separator's grip turns accent-colored while it is hovered,
  keyboard-focused, or dragged, as the grip of the
  [catalogue's separator](./mokly-shell-design-navigation.md#catalogue-panel)
  does. The [focus design](./mokly-shell-design-focus.md#focus) keeps this
  accent grip for every split separator.
- The shell keeps the reader's split for each origin, as it keeps the
  [catalogue's width](./mokly-shell-design-navigation.md#catalogue-panel).

In the [compact layout](./mokly-shell-device-chrome.md#compact-layout), the
Inspect sheet holds the tree at its top and the details below it. The sheet
has no separator, because the sheet's grabber already takes a drag. Its tree
takes up to two fifths of the sheet's body at each sheet height, and less
while its open rows need less.

Decision by Cal on 2026-12-03: the tree is the top part of Inspect, not a tab
of the catalogue panel, because the catalogue, the tree, and the details then
all stay in view. A tab beside the catalogue was rejected, because the
catalogue would hide while the tree shows. Decision of the element inspection
orchestrator on 2026-12-03: the reader sets the split at a separator, because
a fixed share gives a deep path no more room, and a tree that folds to its
head leaves the tree out of view. The separator takes the keys and the
double-click of the catalogue's separator, the model of this call, turned to
the vertical.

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
     which says that element details are loading.
   - While the frame has no [element details](#frames-without-element-details):
     the unavailable line, `Element details aren’t available for this frame.`

A frame with element details shows no element-details line. The pending state
of element details starts when the frame first shows in Inspect, under the
[map rules](./mokly-viewer-element-selection.md#maps), or with a later
[read of the map](./mokly-element-map.md#reads). It ends when that read and any
runtime check after it settle, whatever the result. When they settle without
element details, the unavailable line replaces the loading line. The
[Selection](./mokly-component-inspector-design.md#selection) section shows the
same lines below its head.

## Rows

The tree reads three sources:

- The [element map](./mokly-element-map.md) of the frame's document key gives
  each element's tag, parent, owner region, `id`, and `class`.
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
each [copy](./mokly-viewer-selection-canvas.md#instance-copies), so each copy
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
[chosen copy](./mokly-viewer-selection-canvas.md#instance-copies). So a
selected component shows its top elements, and a selected element shows its
children. Every other row stays as the reader left it.

When the tree's frame changes, such as after a frame pick in the compact layout
or a change of the Frames filter, the tree opens at its default depth. When a
selection clears on the same frame, each row stays as the reader left it.
Opening or closing a row selects nothing, so it does not focus the
[highlight](./mokly-component-explorer.md#highlight-components).

Decision of the element inspection orchestrator on 2026-12-03: the default
depth opens only the rows that hold a component, because it shows the
outermost components with few open rows. In Welcome it opens 12 rows, against
23 when every row outside a component opens. Decision of the element
inspection orchestrator on 2026-12-03: a new frame opens at the default depth,
because the open rows belong to the frame that the reader opened them in.

## Pointer And Keys

A press on a component row or an element row selects its component or element
on the tree's frame. The frame becomes the
[active frame](./mokly-shell-canvas-stage.md#active-frame), its page scrolls
to the selection, and the details below the tree show it. A component row
gives the selection its own copy as the chosen copy, so the page scrolls to
that copy. Before the frame's runtime check passes, and on a frame without
element details, it gives the first copy, as
[Instance Copies](./mokly-viewer-selection-canvas.md#instance-copies) says. A
slot row selects nothing, because a selection holds a frame, an instance, or
an element. A press on a slot row opens or closes it, as a press on a
[folder row](./mokly-folders.md#rows-and-clicks) of the catalogue tree does.

A row under the pointer takes a hover fill. On a component row or an element
row, the canvas then draws the hover outline and the tag of the row's
component or element, as a hover on the frame does, so the reader finds the
layer on the page. A slot row has no component or element, so the pointer on
it draws no outline on the canvas.

The tree is a tree widget with one tab stop. Up and Down move between the
rows, Right opens a row, Left closes it or moves to its parent, and Enter does
what a press on the row does. Decision of the element inspection orchestrator
on 2026-12-02: one tab stop for the tree, not one for each row, because a view
of the example catalogue holds a median of 261 elements.

## Indent And Width

Rows indent 12px for each level from an 8px root inset. A row draws one faint
1px guide for each ancestor level, as the catalogue tree draws its guides. A
row's name never wraps and never ends in an ellipsis. When the open rows are
wider than the tree's region, the region scrolls sideways, and a selection
scrolls its row's start into view. The hover fill and the selected fill of a
row span the region's whole scroll width.

Decision of the element inspection orchestrator on 2026-12-03: a name scrolls
sideways and never ends in an ellipsis, because the reader cannot widen the
right panel, and an ellipsis would leave a deep row almost no name. The step
is 12px, not the catalogue's 16px, because a page nests deeper than a
catalogue.

## Frames Without Element Details

A frame without element details shows component rows only. They nest as the
usage ranges nest on the page, so each component row stands under the
component that holds it. The [head](#head) shows the element-details line
below its usage line. The rule covers these frames:

- A mount whose adapter has no
  [element methods](./mokly-frame-elements.md#public-interface).
- A frame whose [read of the map](./mokly-element-map.md#reads) fails, or whose
  map is [invalid](./mokly-element-map.md#valid-maps).
- A frame whose [runtime check](./mokly-frame-elements.md#runtime-check)
  failed.

Decision of the element inspection orchestrator on 2026-12-02: such a frame
shows no element rows, because a failed check means that the element numbers
can point at the wrong elements.

## Mockups

The [inspector mockups](./mokly-component-inspector-mockups.md#artboards) list
the artboards of the Layers pages. The
[Canvas design inventory](./mokly-shell-canvas-inventory.md) lists every
artboard.

## Related Docs

- [Component inspector design](./mokly-component-inspector-design.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Component pages and screen inspection](./mokly-component-explorer.md)
- [Element map](./mokly-element-map.md)
- [Component usage records](./mokly-component-usage-records.md)
- [Shell canvas frames and compact layout](./mokly-shell-device-chrome.md)
