# Element Selection

Status: Not built yet. [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) adds the map reads, the element selection, and the host features, and [Milestone 21](../../plans/element-inspection.md#milestone-21-the-layers-model-in-the-viewer) adds the holding component and Escape from a nested component. [Milestone 18](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the highlight rule of the Browse tab, [Milestone 8](../../plans/element-inspection.md#milestone-8-element-selection-ui) shows the selection on the canvas and in Inspect, and [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) shows the Layers tree.

This continues the [canvas selection contract](./mokly-viewer-selection-canvas.md)
and the [selection contract](./mokly-viewer-selection.md). It defines how a
reader selects a plain element of a frame in Inspect, such as a heading or a
button, and the element features of a host. The
[element map](./mokly-element-map.md) gives each element its number and its
details, and the [frame elements contract](./mokly-frame-elements.md) gives
the element under the pointer.

## Terms

- An instance region **holds** an element when the element lies inside that
  region in the frame's document.
- The **holding component** of an element is the innermost component instance
  whose region holds the element on the page.
- The **writer** of an element is the region that wrote it, which the map
  records as its owner region. For slot content, the writer and the holding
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
decides each click:

- A click selects the element under the pointer when that component is the
  selected component, or the holding component of the selected element.
- Otherwise the click selects that component.
- A click outside every instance region selects the element under the pointer
  at once, with or without a selection.

So the first click on a frame selects the innermost component instance under
the pointer, as the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) contract
says. These rules hold for every click in Inspect, and no click in Inspect
follows a link. In the Browse tab, a click acts on the page and selects
nothing.

Decision by Cal on 2026-12-02: the innermost component under the pointer
decides, because the first click then selects a component at every nesting
level, and the rule needs no state that the reader cannot see. With the
Toolbar selected, a click on an Action selects the Action, and the next click
selects the Action's element. A rule that keeps every click inside a selected
component on its elements was rejected, because a selected component that
wraps the page would then stop every component click. A remembered entered
component was rejected, because the reader cannot see it.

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
  needs no map.
- On an outermost component, it clears the selection.

Decision of the element inspection orchestrator on 2026-12-01: an element
step follows the element path that the Layers tree shows, and the chip stays
the quick way to the holding component. Decision by Cal on 2026-12-03: from a
nested component, Escape selects the component that holds it, because a reader
then climbs out of every nested component in fewer presses. Escape to the
parent row of the Layers tree at every level was rejected, because it climbs
through each element row between two components. On the example's product
views, it needs a median of 5 presses to clear from a nested component,
against 1.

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

## Maps

The viewer reads the [element map](./mokly-element-map.md#reads) of a frame's
document key, and runs the
[runtime check](./mokly-frame-elements.md#runtime-check) of that frame, when
the frame first shows in Inspect, before the first element click. In another
tab, it does both on the frame's first element interaction: an element pick,
an element marker, an element highlight, or a scroll to an element. It keeps
the map for the document key, and it runs the runtime check of each frame
before any other element request of that frame.

Decision by Cal on 2026-12-03: a frame names an element only after a runtime
check passes, so the viewer reads the map and runs the check when the frame
first shows in Inspect. The first click outside every component then still
selects its element.

## Host Features

A host gets element events, an element pick, element markers, element
highlights, and scroll to an element. They follow the contracts of the
instance features. An `ElementRef` names one element, as the
[element references contract](./mokly-element-references.md#element-reference)
defines, and the [viewer API](./mokly-viewer-api.md) gives the types. Decision:
the host features come with the selection, because a host could otherwise add
them only with a later release and a new build of each catalogue.

The host features keep their rules in the Browse tab, in Inspect, and in
Changes, except a host's instance highlight in the Browse tab. In the Browse
tab, every highlight only draws its masks and its labels: a host's instance
highlight, an element highlight, and Highlight components. The frames then
stay in [mode `off`](./mokly-frame-adapter.md#public-interface), so links
follow, and hover and click report any component, under the
[highlight rule](./mokly-viewer-selection.md#selection-events-and-imperative-use)
of the selection contract, which records this decision. Element markers show
in the Browse tab too, so a host's markers stay on the page while the reader
browses.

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
