# Canvas Selection

Status: The right panel has no Browse tab, and the canvas selects no element and no copy yet. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab and the canvas rules of each tab, and it turns the frame's Inspect state on and off with the tab. It also keeps a frame's page from input in Inspect until the frame applies that state. [Milestone 20](../../plans/element-inspection.md#milestone-20-the-frames-inspect-state) adds the frame's Inspect state. [Milestone 8](../../plans/element-inspection.md#milestone-8-element-selection-ui) adds the element clicks, Escape on an element, and the hover outline, [Milestone 21](../../plans/element-inspection.md#milestone-21-the-layers-model-in-the-viewer) adds Escape from a nested component and the chosen copy, and [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) adds the Layers tree. The copy of a click and the scroll to a later copy read the place of each region that holds no element, which [Milestone 25](../../plans/element-inspection.md#milestone-25-rust-core-answers-of-2026-12-04) adds to the element map.

This continues the [selection contract](./mokly-viewer-selection.md). The
[canvas stage](./mokly-shell-canvas-stage.md) defines the canvas and its zoom,
and the [canvas frames](./mokly-shell-device-chrome.md#canvas-frames) define
its frames. The [inspector design](./mokly-component-inspector-design.md#right-panel)
defines the right panel and its tabs. Its
[Selection](./mokly-component-inspector-design.md#selection) section in Inspect
shows what the reader selects on the canvas.

## Clicks By Tab

The selected tab of the right panel sets what a click on the canvas does. The
[inspector design](./mokly-component-inspector-design.md#right-panel) gives the
tabs, Browse, Inspect, and Changes, and the tab that a page load or a
navigation selects. In the
[compact layout](./mokly-shell-device-chrome.md#compact-layout), the dock
names the selected tab.

The click rules of each tab hold in the current frames, the documents that a
[frame adapter](./mokly-frame-adapter.md) mounts. A comparison document and a
removed entry's earlier version stay read-only in every tab, under the
[pane contract](./mokly-comparison-panes.md#presentation) and the
[removed previews contract](./mokly-removed-previews.md#frames-and-lifecycle).
A click there selects nothing, and no link opens, modified or not.

Decision by Cal on 2026-12-02: the canvas has one mode for each intent, the
Browse tab to use the page and Inspect to select, because one mode for each
intent removes the conflict between a click that selects and a click that
follows a link. The rejected options kept one canvas mode and gave each click
a link rule.

In the Browse tab, the canvas acts as the page:

- A click or a tap in a frame acts on the page, and a link follows under the
  [navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).
  The click selects no component and no element.
- Enter or Space on a focused control acts on the page.
- Hover draws no outline. The Browse tab draws no component or element
  selection and no pill.
- The Browse tab keeps and draws the selection of a frame. On a variant set,
  Variants and a frame's label select a frame, and the selection makes that
  frame active.
- A highlight only draws, under the
  [highlight rule](./mokly-viewer-selection.md#selection-events-and-imperative-use),
  so the page keeps its clicks and its links. A click on a highlight label
  follows the
  [Highlight components](./mokly-component-explorer.md#highlight-components)
  rules, because the label is a shell control over the frame.
- Escape ends Highlight components or a host pick first. Otherwise Escape
  clears a selected frame and ends the active frame.
- A click on the empty canvas clears a selected frame and ends the active
  frame.

In Inspect, the canvas selects:

- An unmodified primary click or a tap on a frame selects, and so does Enter
  or Space on a focused control. It selects the innermost component instance
  under the pointer, under the
  [hover rule](./mokly-viewer-selection.md#selection-events-and-imperative-use),
  or a plain element under the
  [element clicks](./mokly-viewer-element-selection.md#clicks). While a host
  pick is active, the click answers the pick instead, as in every tab.
- While Inspect is selected, the viewer turns on the
  [Inspect state](./mokly-frame-adapter.md#inspect-state) of each current
  frame. While the Browse tab or Changes is selected, it turns the state off.
- On a mount with the Inspect state, an unmodified activation runs no default
  action, under the
  [press and click rules](./mokly-frame-inspect-state.md#presses-and-clicks).
  A link does not follow, and a checkbox or a disclosure in the page does not
  toggle.
- The Inspect state does not stop a modified or a middle click, so the
  [frame link rules](./mokly-frame-link-navigation.md#forwarded-activations)
  of every tab apply to it. On a marked link, it selects nothing. Elsewhere, it
  selects as a click does, because the frame's `click` event has no modifier.
- A mount without the optional `inspect` method keeps the default action of
  each press and click, under the
  [adapter rules](./mokly-frame-inspect-state.md#adapters). On such a mount, a
  click that follows a link opens its destination and selects nothing.
- Hover draws a 1px outline of what the next click selects, under the
  [element selection](./mokly-viewer-element-selection.md#escape-and-hover)
  rules.
- On a variant set, a click on a frame's label selects that frame.
- Selecting a component row or an element row of the
  [Layers tree](./mokly-viewer-layers.md) selects its component or element on
  the tree's frame, as a click does.
- While Highlight components is on, a click selects highlighted components
  only.
- Escape ends Highlight components or a host pick first, and keeps the
  selection. Otherwise Escape steps up the selection under the
  [element selection](./mokly-viewer-element-selection.md#escape-and-hover)
  rules, and on a selected frame it clears the selection.
- A click on the empty canvas clears the selection and ends the active frame.

In Inspect, the viewer keeps a frame's page from taking input until the
frame's mount is ready and the newest `inspect` call of that mount has applied
the Inspect state. A mount without the optional `inspect` method takes input
when it is ready. So in Inspect, while a frame loads, also for a replacement,
the reader cannot scroll its page or move focus into it.

Decision by Cal on 2026-12-04: the viewer waits for the state that the frame
applied, because only this protects every frame during a first load, a
replacement, and the handshake of a page on a separate origin, with no frame
or wire change. These options were rejected: a frame that stops page actions
through a replacement, because no input tells a new mount that Inspect is
still selected; a first state that the mount and the handshake carry; a new
mount that starts with the state of the mount that it replaces; and a
replacement that loads in a second, hidden frame element, which holds two
documents in each handoff.

In Changes, a click on a frame or on a frame's label selects nothing, hover
draws no outline, and the canvas draws no selection. The frames keep the
compare mode, and a drag on the Swipe divider moves it under the
[pane contract](./mokly-comparison-panes.md#layout). Decision: a click in
Changes selects nothing, not an instance as in Inspect, because the selected
tab sets what a click does and Changes compares. Its comparison documents have
no inspection either.

The canvas shows the chosen compare mode only while Changes is the selected
tab. In the Browse tab and in Inspect, the frames show their current versions,
and the chosen mode and its loaded comparison stay, so a return to Changes
shows that mode without a new load. Decision of the element inspection
orchestrator on 2026-12-02: the Browse tab and Inspect show the current frames,
not the chosen compare mode, because only Changes compares, a click in Inspect
selects in a current frame, and comparison documents have no inspection.

In every tab:

- A press in a frame makes it the
  [active frame](./mokly-shell-canvas-stage.md#active-frame), the one frame
  that the wheel scrolls.
- The wheel, a swipe, a pinch, pan, zoom, and Fit keep the rules of the
  [canvas stage](./mokly-shell-canvas-stage.md#pan-zoom-and-fit).
- A modified or a middle click on a marked link selects nothing, and the
  [navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation)
  sets where its destination opens. This rule does not apply when a host pick
  or a highlight takes the click under its
  [frame mode](./mokly-frame-adapter.md#public-interface).
- While a host pick is active, a click answers the pick under the
  [selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use),
  and the canvas selection stays as it is.
- An Escape that a canvas frame forwards under the
  [canvas input rules](./mokly-frame-canvas-input.md#keys) acts as an Escape
  on the canvas does.
- At most one frame, instance, or element is selected at a time.
- A component or element selection made in Inspect stays while the Browse tab
  or Changes shows, and only Inspect draws it. A route change clears it.

Decision of the element inspection orchestrator on 2026-12-02: in Inspect too,
a modified or a middle click on a marked link selects nothing and follows the
navigation contract, because that contract owns modified activation, and no
selecting gesture uses a modifier.

## Selected Instance

The
[canvas selection presentation](./mokly-viewer-selection-presentation.md#selected-instance)
defines the box, the outline, and the tags of a selected instance, and when
that selection clears.

## Instance Copies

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
- A route and a host call take the first copy on the page. So do a row in a
  frame without
  [element details](./mokly-viewer-layers.md#frames-without-element-details)
  and a row before the frame's
  [runtime check](./mokly-frame-elements.md#runtime-check) passes.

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
copy. When the chosen copy is a later copy that holds no element, the page
scrolls to the element beside the place that the map records for the copy,
else to the parent element of that place. Props, Used by, and the host events
keep the instance key, and they name no copy.

Decision by Cal on 2026-12-04: the selection keeps the chosen copy beside the
key, because the scroll, the marked row, the outlines, and Escape then follow
one rule, with data that the viewer already loads. These options were
rejected: a mark on every row of the key, with a scroll to the first copy; a
row that gives only the scroll target; copy identity in the frame events; and
a range id for the frame's `scrollTo` in wire version 6.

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
copy, as for a route, was rejected.

## Sizes

The [canvas selection presentation](./mokly-viewer-selection-presentation.md#sizes)
defines the sizes that the selection and Inspect show.

## Related Docs

- [Viewer selection, events and shell state](./mokly-viewer-selection.md)
- [Canvas selection presentation](./mokly-viewer-selection-presentation.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Component usage records](./mokly-component-usage-records.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
