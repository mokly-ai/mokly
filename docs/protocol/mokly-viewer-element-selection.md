# Element Selection

Status: Not built yet. [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the map reads, the element selection, and the host features, and [Milestone 8](../../plans/element-inspection.md#milestone-8-element-selection-ui) shows the selection on the canvas and in Inspect.

This continues the [canvas selection contract](./mokly-viewer-selection-canvas.md)
and the [selection contract](./mokly-viewer-selection.md). It defines how a
reader selects a plain element of a frame, such as a heading or a button, and
the element features of a host. The [element map](./mokly-element-map.md)
gives each element its number and its details, and the
[frame elements contract](./mokly-frame-elements.md) gives the element under
the pointer.

## Terms

- An element **belongs to an instance** when its owner region in the map is a
  region of that instance.
- An element **belongs to the entry** when its owner region is the root region
  of a component's own page, or when it lies outside every region.
- An instance region **holds** an element when the element lies inside that
  region in the frame's document.

## Clicks

In Inspect the canvas selection holds a frame, an instance, or an element, and
at most one of them. The first click on a frame keeps the rule of the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab): it
selects the innermost component instance under the pointer. These rules cover
a click outside every link of the page:

- With an instance selected, a click on an element that belongs to that
  instance selects the element.
- With an element selected, a click on an element that belongs to the same
  instance selects that element.
- A click on an element that no instance region holds selects that element at
  once, with or without a selection.
- With an instance selected, or an element that belongs to an instance, a
  click inside another component, which neither holds that instance nor lies
  inside it, selects the innermost instance under the pointer, as the first
  click does.
- With an element selected that belongs to the entry, a click inside a
  component selects the innermost instance under the pointer.

While Highlight components is on, a click selects components only, and the
element rules apply again when it is off. Decision: the switch is a component
view, and its frame reports only the outlined components.

Decision: the first click selects a component, and a second click selects one
of its elements. The reader then reaches a plain element
with the same gesture on a mouse and a touch screen, and the component's props
stay one click away. Alt-click was rejected, because the gesture is hidden and
a touch screen has none. A double-click was rejected, because it selects a word
in the frame and can zoom a touch screen. A canvas mode, an element on every
click, an Elements tab, elements in the Components list, and a right-click
menu were rejected: a mode must be turned off again, every click would move
the props one step away, a tab splits the props from the element details, a
list makes the reader search, and a menu replaces the frame's own menu.

## Escape And Hover

Escape steps up one level. On a selected element that belongs to an instance
or to the entry, it selects the parent element. On a top element of its
instance's region, it selects that instance instead. On a child of `body`
that belongs to the entry, it clears the selection. On a selected instance it
clears the selection, as the canvas selection contract says. Decision: Escape
follows the path that the Selection section shows, and the owner chip stays
the quick way to the component.

While the pointer rests on a frame in Inspect, a 1px outline with a soft name
tag shows what a click at that point would select: an element or an instance.
The outline has no handles, no size tag, and no redline. A phone draws no
hover. Decision: hover shows what the next click selects, so a reader sees in
advance whether a click selects a component or an element.

## Selected Element

An element selection draws the visuals of a
[selected instance](./mokly-viewer-selection-canvas.md#selected-instance): the
signal outline with eight handles, the name tag, the size tag, and the padding
redline. Its box is the element's border box from its box model, or the
smallest rectangle that holds its boxes when it has no box model. The name tag
gives the element's name: its tag, and its first class after a dot, such as
`div.example-toolbar-actions`. The outline follows the element's geometry, and
the viewer measures the box model again after each `geometry` event.

Inspect's Selection section shows the selected element under the
[inspector design](./mokly-component-inspector-design.md#selection).

An element selection clears when its frame is replaced, when its frame's
usage stops being ready, when the map of its document key is not available,
and when the runtime check fails, as an instance selection clears. An instance
selection stays in each of the last two cases. A click that would select an
element of a frame without element details selects nothing, and the
selection stays.

## Keyboard Path

The Selection section of an instance holds an Elements row, whose buttons
select the top elements of the instance's region. The Selection section of an
element that belongs to an instance or to the entry shows its path, from the
top element of that instance's region or from a child of `body`, down to the
element. It also shows the element's children. The steps of the path and the
children are buttons that select their element. A child that is the top
element of a nested instance names that instance and selects it. A keyboard
reader therefore moves down from a selected component and up again without a
pointer.

Decision: a keyboard path beside the clicks, because a click needs a pointer,
and the Components section already gives a keyboard path to instances.

## Compact Layout

The pill above the dock of the
[compact layout](./mokly-shell-device-chrome.md#compact-layout) names a
selected element that belongs to an instance or to the entry: the element's
name, the word `in` and the name of that instance's component or of the
entry, and its left padding when it has a box model, such as
`a.firna-view in Action padding 10`.

## Maps

The viewer reads the [element map](./mokly-element-map.md#reads) of a frame's
document key on the first element interaction of that frame:

- a component selection, because its Elements row names the component's top
  elements;
- a click that selects an element;
- an element pick, an element marker, an element highlight, and a scroll to an
  element.

It keeps the map for the document key, and it runs the
[runtime check](./mokly-frame-elements.md#runtime-check) of each frame before
the first other element request of that frame. Decision: a component
selection reads the map, so that the keyboard path works after the first
click.

## Host Features

A host gets element events, an element pick, element markers, element
highlights, and scroll to an element. They follow the contracts of the
instance features. An `ElementRef` names one element, as the
[element references contract](./mokly-element-references.md#element-reference)
defines, and the [viewer API](./mokly-viewer-api.md) gives the types. Decision:
the host features come with the selection, because a host could otherwise add
them only with a later release and a new build of each catalogue.

`onInstanceHover` and `onInstanceClick` carry `element` beside `instance`: the
reference of the element under the pointer. `element` is null when no element
is under the pointer, when the frame's map is not loaded, and when its runtime
check failed. The events keep the rules of the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use),
so a click event still has an instance. A host gets an element outside every
component through the element pick.

`startPick("element")` starts a pick of an element on an inspectable Current
view, and reads the map of each Current frame. While it is active, the hover
outline shows the element under the pointer. The first accepted click on an
element emits `onInstanceClick` when an instance is under the pointer, ends
the pick, and emits `onPickEnd({ reason: "selected", element })`. The click's
default action does not run, so a link in the page does not navigate. The
other rules of the instance pick apply: activation, `onPickStart`, Escape,
cancellation, and the end reasons. Concurrent calls with the same target share
one activation. A call with the other target cancels the pending or active
pick, as `cancelPick` does, before it starts. A frame without element details
offers no element to pick.

A [marker](./mokly-viewer-markers.md) can name an element. An element marker
matches its reference against the effective mounted view as an instance
marker does. It also needs a frame whose document key equals the
reference's, the map of that key, a passed runtime check, and an element
number below the map's count. Its state
is `visible` when at least one box of the element stays visible after
clipping, `hidden` when no box stays visible, and `unavailable` otherwise. Its
container covers the union of the element's visible boxes.

`highlightElements(elements)` highlights the exact union of the referenced
elements, with the atomic rule of `highlightInstances`. A highlight label
gives the element's name. One highlight shows at a time: a call of either
method replaces the highlight of the other, and an empty list clears every
highlight. An element highlight draws masks and labels only, and it does not
change which instance or element hover and click report.
`scrollToElement(element)` scrolls the element into view, as
`scrollToInstance` scrolls an instance.

`highlightElements` and `scrollToElement` reject with the frame adapter's
error codes and change nothing. A reference that matches no mounted Current
frame of its document key, or whose number is at or above the map's count,
rejects with `missing-instance`. A map that is not available rejects with
`unavailable`, and a failed runtime check rejects with `invalid-boundary`.
Element highlights, element markers, and an element pick follow the lifecycle
of their instance forms. A failed runtime check ends an active element pick
once with `reason: "evidence"`.

The standalone shell of Serve and of the static build has no host, so it
shows no host markers and runs no alignment of references.

## Related Docs

- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Viewer selection, events and shell state](./mokly-viewer-selection.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Element map](./mokly-element-map.md)
- [Frame elements](./mokly-frame-elements.md)
- [Element references](./mokly-element-references.md)
- [Component inspector design](./mokly-component-inspector-design.md)
