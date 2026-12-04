# Canvas Selection

Status: The right panel has no Browse tab, and the canvas selects no element yet. [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab and the canvas rules of each tab, and it turns the frame's Inspect state on and off with the tab. [Milestone 20](../../plans/element-inspection.md#milestone-20-the-frames-inspect-state) adds the frame's Inspect state. [Milestone 8](../../plans/element-inspection.md#milestone-8-element-selection-ui) adds the element clicks, Escape on an element, and the hover outline, [Milestone 21](../../plans/element-inspection.md#milestone-21-the-layers-model-in-the-viewer) adds Escape from a nested component, and [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) adds the Layers tree.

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
  [canvas stage](./mokly-shell-canvas-stage.md#pan-zoom-and-fit): the active
  frame scrolls its page, and elsewhere the wheel pans the canvas.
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

A selected instance belongs to the frame where the reader selected it. Its box
is the instance's border box from the
[box model](./mokly-frame-adapter.md#box-model). An instance without a box
model uses the smallest rectangle that holds its boxes in that frame. The
canvas draws a signal outline around that box, with eight square handles at
its corners and at the middle of its sides. A tag above the top-left corner
names the instance's component, and a tag below the middle gives the box's
size. When the instance has a box model and a left padding, a redline measures
that padding from the inside of the border to the content, with the value in a
tag outside the box. The redline hides while the padding is too narrow on
screen to read. The handles and the tags keep their size at every zoom, and
the redline's length follows the frame's scale. The tags hide at a small zoom,
as [tags at a small zoom](#tags-at-a-small-zoom) says.

The outline follows the instance's geometry as a highlight does, and the
viewer measures the box model again after each `geometry` event. A frame
replacement clears the selection, as the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use)
says for inspection. A selected instance that leaves its frame's ready usage is
cleared too.

A Used by link that names an instance opens its screen in Inspect, with that
instance selected on the frame of the link's recorded viewport and scheme,
under the
[explorer contract](./mokly-component-explorer.md#components-in-the-screen-inspector).

## Selected Frame

A selected frame draws a signal outline around the frame, with a handle at
each corner and the frame's size in a tag below its middle. The frame's
[label](./mokly-shell-device-chrome.md#canvas-frames) names it, so the
selection has no name tag and no redline. The variant set's Props then edits
the variant of that frame, under the
[inspector design](./mokly-component-inspector-design.md#inspect).

## Tags At A Small Zoom

The tags on a frame keep their size at every zoom: the selection's name tag,
its size tag and its padding redline with the value, and the
[highlight labels](./mokly-component-workspace-design.md#frames-filter-and-highlighting) of
Highlight components. While the canvas draws its frames at less than 60% of
their size, in whole percent as the zoom pill reads it, it hides these tags,
and a zoom to 60% or more shows them again.
The outlines, the handles and the highlight's cutouts stay, and Inspect's
Selection section still names the selection. The
[compact layout](./mokly-shell-device-chrome.md#compact-layout) follows the
same rule.

Decision: one zoom threshold for every tag on a frame. Below 60%, a tag covers
more of a frame than the part that it names, so it hides the content that the
reader inspects. A rule for each tag that compares the tag with its box would
show some tags of one frame and hide others. Tags outside the frames would
stand far from the boxes that they name, and tags that scale with the zoom
would be too small to read.

## Sizes

The selection and Inspect show each length in CSS pixels, rounded to a whole
pixel: the size of the selection's box, the padding of each side, and the
content size that the [box model rules](./mokly-frame-adapter.md#box-model)
derive. The viewer reads the box model through the frame adapter's `boxModel`,
so a custom adapter without that method shows the size alone. The box model
stays inside the viewer: no public selection field or event carries it.
Decision: the sizes are not a field of the public instance events, because the
package draws Inspect and the selection itself.

## Compact Layout

The pill above the dock of the
[compact layout](./mokly-shell-device-chrome.md#compact-layout) names the
selected instance: its component, its first prop, and its left padding when it
has a box model. The pill shows in Inspect only. The one frame draws the
selection as the wide layout does. The selection's scheme names that frame:
choosing a variant in the Browse tab selects its row's frame of that scheme,
and a variant set's selected frame moves to its row's frame of the scheme that
the selection names, such as after an Appearance change. A row without a frame
of that scheme keeps its Light frame. A Used by link's instance is selected on
that frame too.

## Related Docs

- [Viewer selection, events and shell state](./mokly-viewer-selection.md)
- [Element selection](./mokly-viewer-element-selection.md)
- [Layers tree](./mokly-viewer-layers.md)
- [Component inspector design](./mokly-component-inspector-design.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
