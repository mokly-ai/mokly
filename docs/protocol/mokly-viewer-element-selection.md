# Element Selection

Status: The viewer still reads an element map and runs a runtime check for each frame, and lists no element layers, until [Milestone 3 of the element data plan](../../plans/element-data-from-the-page.md#milestone-3-viewer-reads-layers-from-the-frame) reads the layers from the frame.

This continues the [canvas selection contract](./mokly-viewer-selection-canvas.md)
and the [selection contract](./mokly-viewer-selection.md). It defines how a
reader selects a plain element of a frame in Inspect, such as a heading or a
button. The frame's [element layers](./mokly-frame-elements.md#element-layers)
give each element its session id and its details, and the
[frame elements contract](./mokly-frame-elements.md) gives the element under
the pointer.

## Terms

- An instance region **holds** an element when the element lies inside that
  region in the frame's document.
- The **holding component** of an element is the innermost component instance
  whose region holds the element on the page.
- The **writer** of an element is the region that wrote it, which the
  element's layer names as its owner region. For slot content, the writer and the holding
  component differ: Welcome writes the paragraph that it passes into the
  Toolbar's slot, and the Toolbar holds that paragraph.
- An element **belongs to the entry** when no instance region holds it. The
  root region of a component's own page is the entry's region, not an
  instance's.

Decision by Cal on 2026-12-03: the holding component is the component of an
element in every rule: the click, Escape, the chip, the pill, and the Layers
tree. The chip and the pill then name the component whose elements the next
click selects. The writer was rejected as the component of slot content,
because the chip would then name another component than the one that the next
click acts in. The source still names the writer's file when the element has
its own source line, and the Layers tree's slot row names the writer.

## Clicks

In Inspect the canvas selection holds a frame, an instance, or an element, and
at most one of them. The innermost component instance under the pointer
decides each click that selects:

- When that component is the selected component, or the holding component of
  the selected element, the click selects the element under the pointer, but
  only when that component holds the element. Otherwise the click selects
  nothing, and the selection stays, as for a click on text that the component
  renders outside its own elements.
- When that component is neither, the click selects that component.
- A click outside every instance region selects the element under the pointer
  at once, with or without a selection. Before the frame's first list of
  layers settles, such a click selects nothing, as
  [Layer Reads](#layer-reads) says.

So the first click on a frame selects the innermost component instance under
the pointer. The
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) contract
says which activations select in each tab, and what every other activation
does.

For an instance with copies, the selected component is one copy, and a click
on another copy selects that copy first, as
[Chosen Copy](./mokly-viewer-instance-copies.md#chosen-copy) says.

Decision by Cal on 2026-12-02: the innermost component under the pointer
decides, because the first click then selects a component at every nesting
level, and the rule needs no state that the reader cannot see. With the
Toolbar selected, a click on an Action selects the Action, and the next click
selects the Action's element. A rule that keeps every click inside a selected
component on its elements was rejected, because a selected component that
wraps the page would then stop every component click. A remembered entered
component was rejected, because the reader cannot see it.

Decision by Cal on 2026-12-04: a click selects the element under the pointer
only when the component that decides the click holds that element, because
the second click then stays inside the component that the reader chose, with
data that the viewer already reads. The innermost component still decides each
click, so a component inside the selected one still takes its click. A click
that selects the element that holds the text, outside the component, was
rejected, because the second click would then leave the component. A frame
that reports no element outside the hit instance was rejected too, because it
changes the click event of the wire.

In Inspect, while Highlight components is on, a click selects components only,
and the element rules apply again when it is off. Decision: the switch is a
component view, and its frame reports only the outlined components.

Decision by Cal on 2026-12-01: the first click selects a component, and a
second click selects one of its elements. The reader then reaches a plain
element with the same gesture on a mouse and a touch screen, and the
component's props stay one click away. Alt-click was rejected, because the
gesture is hidden and a touch screen has none. A double-click was rejected,
because it selects a word in the frame and can zoom a touch screen. An element
mode inside Inspect, an element on every click, an Elements tab, elements in a
list of the view's components, and a right-click menu were rejected: a mode
must be turned off again, every click would move the props one step away, a
tab splits the props from the element details, a list makes the reader
search, and a menu replaces the frame's own menu.

## Escape And Hover

Escape steps up one level:

- On a selected element, it selects the parent element.
- On a top element of its holding component's region, it selects that
  component instead.
- On a child of `body` that belongs to the entry, it clears the selection.
- On a selected component that another component holds, it selects the
  component that holds it. The usage ranges give that component, so this step
  needs no layers.
- On an outermost component, it clears the selection.

On a selected instance with copies, Escape steps up from the
[chosen copy](./mokly-viewer-instance-copies.md#chosen-copy). From a
nested component, it selects the component that holds the chosen copy.

Decision of the element inspection orchestrator on 2026-12-01: an element
step follows the element path that the Layers tree shows, and the chip stays
the quick way to the holding component. Decision by Cal on 2026-12-03: from a
nested component, Escape selects the component that holds it, because a reader
then climbs out of every nested component in fewer presses. Escape to the
parent row of the Layers tree at every level was rejected, because it climbs
through each element row between two components. On the example's product
views, it needs a median of 5 presses to clear from a nested component,
against 1.

While the pointer rests on a frame in Inspect, the
[hover outline](./mokly-viewer-selection-presentation.md#hover-outline) shows
what a click at that point would select: an element or an instance.

## Selected Element

An element selection draws the visuals of a
[selected instance](./mokly-viewer-selection-presentation.md#selected-instance): the
signal outline with eight handles, the name tag, the size tag, and the padding
redline. Its box is the element's border box from its box model, or the
smallest rectangle that holds its boxes when it has no box model. The name tag
gives the element's name: its tag, and its first class after a dot, such as
`div.example-toolbar-actions`. The outline follows the element's geometry, and
the viewer measures the box model again after each `geometry` event.

Inspect's Selection section shows the selected element under the
[inspector design](./mokly-component-inspector-design.md#selection).

An element selection clears when its frame is replaced, when its frame's
usage stops being ready, when its frame has no
[element details](./mokly-viewer-layers.md#frames-without-element-details),
and when a list of layers no longer holds its element, as an instance
selection clears. An instance selection stays in each of the last two cases.
A click that would select an element of a frame without element details
selects nothing, and the selection stays.

## Layers Tree

The [Layers tree](./mokly-viewer-layers.md) at the top of Inspect is the
keyboard way to an element. Its rows select components and elements, and its
keys move between the rows. The tree opens the selection's path and its own
row, so it shows a selected component's top elements and a selected element's
children. The [Selection](./mokly-component-inspector-design.md#selection)
section shows no path and no children, and a component's Selection section has
no Elements row.

## Compact Layout

The pill above the dock of the
[compact layout](./mokly-shell-device-chrome.md#compact-layout) names a
selected element: the element's name, the word `in` and the name of its
holding component or of the entry, and its left padding when it has a box
model, such as `a.firna-view in Action padding 10`. For slot content, the pill
names the holding component, such as `p in Toolbar padding 0` for Welcome's
paragraph in the Toolbar's slot.

## Layer Reads

The viewer lists the [element layers](./mokly-frame-elements.md#element-layers)
of a frame when the frame first shows in Inspect. In another tab, it lists
them on the frame's first element interaction: an element pick, an element
marker, an element highlight, or a scroll to an element. While a host listens
to `onInstanceHover` or `onInstanceClick`, it lists the layers of each frame
that shows, in every tab.

While the viewer holds the layers of a frame, it lists them again after each
`layers` event of that frame. It also lists them again when an event names an
element that its last list does not hold. A list that rejects, or that breaks
the rules of the wire, makes the frame a frame without
[element details](./mokly-viewer-layers.md#frames-without-element-details)
until a later list succeeds. The viewer lists again at the next `layers`
event of that frame, and at the next moment that this section names.

The list takes time. Component clicks work at once. A click selects an element
only after the frame's first list settles with layers. Before that, a click
that would select an element, such as a click outside every component,
selects nothing, and the selection stays. The
[head of the Layers tree](./mokly-viewer-layers.md#head) says when Inspect
shows that element details are loading.

Decision by Cal on 2026-12-04: component clicks work at once, and Inspect
shows that element details are loading, because component clicks need no
layers, and the reader sees why a click outside every component selects
nothing yet. The rejected options blocked every selection until the list
settles, kept an early click in the frame and resolved it after the list, or
let such a click select nothing with no reason for the reader.

Decision: the viewer lists the layers again after a `layers` event, not after
each `geometry` event, because only a change of the layers changes the rows,
the names, and the matches. The session ids stay bound to their elements, so
an element click needs no check before it.

Decision by Cal on 2026-12-04: while a host listens to hover or click, the
viewer lists the layers of each frame that shows, because these events then
carry `element` in every tab, as the
[host features](./mokly-viewer-element-host-features.md#features) promise, and
only a host that listens pays for the lists. These options were rejected: an
`element` outside Inspect only on a frame whose layers the viewer holds for
another reason; a list at the first show of each frame in every tab, also in
the standalone shell, which has no host; a list at the first hover or click
of a frame, whose events then name no element; and a viewer prop with which a
host asks for the element.

## Host Features

The [element host features](./mokly-viewer-element-host-features.md) define
the element events, the element pick, element markers, element highlights,
and scroll to an element that a host gets.

## Related Docs

- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Element host features](./mokly-viewer-element-host-features.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Frame elements](./mokly-frame-elements.md)
- [Element references](./mokly-element-references.md)
- [Component inspector design](./mokly-component-inspector-design.md)
