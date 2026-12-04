# Canvas Selection Presentation

Status: The right panel has no Browse tab, and the box of a selected copy and the name tag in place of a label are not built yet. Until [Milestone 18 of the element inspection plan](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab, the reader chooses a variant in Inspect. [Milestone 21](../../plans/element-inspection.md#milestone-21-the-layers-model-in-the-viewer) adds the box of a selected copy, and [Milestone 19](../../plans/element-inspection.md#milestone-19-the-layers-tree) adds the name tag in place of the selected instance's label.

This continues the [canvas selection contract](./mokly-viewer-selection-canvas.md).
It defines how the canvas draws a selected instance and a selected frame, when
the tags on a frame hide, which sizes the selection shows, and how the compact
layout shows the selection.

## Selected Instance

A selected instance belongs to the frame where the reader selected it. Its box
is the instance's border box from the
[box model](./mokly-frame-adapter.md#box-model). An instance without a box
model uses the smallest rectangle that holds its boxes in that frame. For an
instance with [copies](./mokly-viewer-selection-canvas.md#instance-copies),
these are the boxes of the range of the chosen copy. The canvas draws a signal
outline around that box, with eight square handles at its corners and at the
middle of its sides. A name tag above the top-left corner names the instance's
component, and a size tag below the middle gives the box's size. When the
instance has a box model and a left padding, a redline measures that padding
from the inside of the border to the content, with the value in a tag outside
the box. The redline hides while the padding is too narrow on screen to read.
The handles and the tags keep their size at every zoom, and the redline's
length follows the frame's scale. The tags hide at a small zoom, as
[tags at a small zoom](#tags-at-a-small-zoom) says.

A selected copy shows no padding redline, because the frame measures the box
model of a whole key, and it gives none for a key with more than one range.
Decision of the element inspection orchestrator on 2026-12-04: the outline and
the size tag of a selected copy use the boxes of its range, because Cal's
decision in
[Instance Copies](./mokly-viewer-selection-canvas.md#instance-copies) settles
the outline. A redline of one range was rejected, because the redline of a
rare copy does not justify a new frame message. An outline on each copy with
one name tag and no size tag was rejected, and so was the rectangle of all
copies with a mark of the copies.

When the selected instance has a highlight label, the name tag takes the place
of that label, so the two never cover each other. The name tag and the size
tag keep their places, and the label gives way to the name tag. The
[label rule](./mokly-component-workspace-design.md#frames-filter-and-highlighting)
places the other labels, and it records Cal's decision on these places.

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

- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Viewer selection, events and shell state](./mokly-viewer-selection.md)
- [Component pages and screen inspection](./mokly-component-explorer.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame box model](./mokly-frame-box-model.md)
- [Component workspace design](./mokly-component-workspace-design.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
- [Component inspector design](./mokly-component-inspector-design.md)
