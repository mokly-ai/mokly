# Canvas Selection Presentation

Status: A Layers row's outline can stay after its row goes from under a resting pointer, and it then hides the frame's own hover outline and the outline of a host's element pick. The follow-up item for the row outline (`plans/follow-ups/layers-row-outline-outlives-row.md`) ends it.

This continues the [canvas selection contract](./mokly-viewer-selection-canvas.md).
It defines how the canvas draws a selected instance, a selected frame, and the
hover outline, when the tags on a frame hide, which sizes the selection shows,
and how the compact layout shows the selection.

## Selected Instance

A selected instance belongs to the frame where the reader selected it. Its box
is the instance's border box from the
[box model](./mokly-frame-adapter.md#box-model). An instance without a box
model uses the smallest rectangle that holds its boxes in that frame. For an
instance with [copies](./mokly-viewer-instance-copies.md#chosen-copy), these
are the boxes of the range of the chosen copy. The canvas draws a signal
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
decision in the
[instance copies contract](./mokly-viewer-instance-copies.md#chosen-copy)
settles the outline. A redline of one range was rejected, because the redline
of a rare copy does not justify a new frame message. An outline on each copy
with one name tag and no size tag was rejected, and so was the rectangle of all
copies with a mark of the copies.

In Inspect, while Highlight components is on, the highlight draws no label for
the selected instance on the frame that holds the selection. The name tag
takes the label's place, so the two never cover each other. It keeps its place
above the top-left corner of the box, and it still names the instance's
component. It never moves below its box. Every other frame keeps the
instance's label, because a selection belongs to one frame. The Browse tab and
Changes draw no component selection, so they keep the selected instance's
label. The size tag keeps its place below the middle of the box at every
depth, also where it covers a stacked neighbour. The
[label rule](./mokly-component-workspace-design.md#frames-filter-and-highlighting)
places the labels, and it records Cal's decision on these places.

For an instance with copies, which has one label at the copy whose box places
it under the label rule, the label gives way only when the reader selected
that copy, whether it stands above its box or moved below it. When the reader
selected another copy, the label stays, unless a name tag covers it under the
next rule.

A label also gives way to the name tag of any selection that covers it, such
as the name tag of a selected element, or of another copy of the label's
instance. A name tag covers a label when the name tag's place, with its height
and width, overlaps the label at the label's own place, above its box or moved
below it. Such a label draws no chip. The Selection section's chip still names
a selected element's holding component.

Decision of the element inspection orchestrator on 2026-12-04: the name tag
and the size tag keep the places where the canvas selection draws them, with
or without the highlight, because Cal's decision gives the name tag the
label's place, and none of its options moved the size tag. So the selection
keeps one place for its tags at every depth.

Decision of the element inspection orchestrator on 2026-12-04: the label of an
instance with copies gives way only for the copy that it marks, because the
selected instance then never shows its name twice, and no other copy loses its
name. A label that gives way whenever its instance is selected was rejected,
and so was the overlap test alone for every label, because it would keep a
label that moved below beside the name tag of the same selected copy.

Decision of the element inspection orchestrator on 2026-12-04: a label gives
way to the name tag of any selection that covers it, because this applies
Cal's decision to the same overlap for an element, with one rule for every
selection. Leaving this overlap without a rule was rejected, and so was a
label that moves below its box, because below a small box, such as an Action,
it would cover the size tag, and on a phone a stacked neighbour.

The outline follows the instance's geometry as a highlight does, and the
viewer measures the box model again after each `geometry` event. A frame
replacement clears the selected instance, as the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use)
says for inspection. The replacement that a render of a
[prop edit](./mokly-component-controls.md) makes, and the return from it to the
saved view, keep the selected instance. A selected instance that leaves its
frame's ready usage is cleared too. On a variant set, each of these two clears leaves the instance's
frame selected.

Decision of the element inspection orchestrator on 2026-12-04: on a variant
set, a cleared instance leaves its frame selected, so that
[Props](./mokly-component-inspector-sections.md#props-tab) keeps editing that
frame's variant after a prop edit, which replaces the frame. A clear of the
frame too was rejected, because Props would then close after each prop
edit, and so was an instance that stays selected across every replacement when
the new document's usage holds its key, because it guesses an instance across
documents. Decision: a prop edit keeps the instance, because an
[instance edit](./mokly-component-instance-edits.md) already names it by that
key in the new document, and because the reader changes one prop after another.

A Used by link that names an instance opens its screen in Inspect, with that
instance selected on a frame of the reader's view, under the
[explorer contract](./mokly-component-explorer.md#components-in-the-screen-inspector).

## Selected Frame

A selected frame draws a signal outline around the frame, with a handle at
each corner and the frame's size in a tag below its middle. The frame's
[label](./mokly-shell-device-chrome.md#canvas-frames) names it, so the
selection has no name tag and no redline. A frame row of the
[Layers tree](./mokly-viewer-layers.md#frame-rows) selects a frame of a screen
or of a variant set. The
[Props tab](./mokly-component-inspector-sections.md#props-tab) then edits the
entry that the frame shows.

## Hover Outline

While the pointer rests on a frame in Inspect, a 1px signal outline with a
soft name tag shows what a click at that point would select: an element or an
instance. The name tag gives the element's name or the instance's component.
For an instance with copies, the outline holds the boxes of the
[copy](./mokly-viewer-instance-copies.md#chosen-copy) that the click would
give. The outline has no handles, no size tag, and no redline, and its name
tag hides at a small zoom, as [tags at a small zoom](#tags-at-a-small-zoom)
says. The compact layout draws no hover outline. Decision: hover shows what
the next click selects, so a reader sees in advance whether a click selects a
component or an element.

The outline takes only the part of its box that stands on its frame, as the
selection does, and it draws nothing over another frame. Where the outline
meets the selection, its name tag stands over the selection's name tag.
Decision of the element inspection orchestrator on 2026-12-08: the hover's
name tag stays on top, because it names what the next click selects. The
selection's name tag on top was rejected, because it hides that name.

The hover's name tag never moves a highlight label and never makes one give
way. Decision of the element inspection orchestrator on 2026-12-09: the
labels follow the selection, not the pointer, so they do not move while the
pointer moves over the frame.

Where such a click selects nothing, as on text that the selected component
renders outside its own elements, the hover draws no outline. It draws none
either where the click would select what is selected already. Decision of the
element inspection orchestrator on 2026-12-08: such a click changes nothing,
as a click on the own text of the selected component does. An outline over the
selection was rejected, because it doubles the selection's outline and its
name tag.

While Highlight components is on, the outline shows the highlighted component
under the pointer and never an element, because a click then selects
components only.

A [`geometry` event](./mokly-frame-adapter.md#public-interface) of the frame
ends the outline, and the next hover on that frame shows it again. Decision
of the element inspection orchestrator on 2026-12-08: the page can move under
a pointer that rests, and the frame sends no hover until the pointer moves.
An outline that measures the same target again was rejected, because after a
scroll it follows the element away from the pointer.

During a host's
[element pick](./mokly-viewer-element-host-features.md#element-pick), the
outline follows the pick rules in every tab, and the outline of what a click
selects shows during no host pick. The compact layout draws no hover outline,
also during an element pick.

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
has a box model. The pill shows in Inspect only, and in each
[host tab](./mokly-viewer-api.md#host-tab) that follows Inspect's rules. The one frame draws the
selection as the wide layout does. The selection's scheme names that frame:
choosing a variant in the Browse tab selects its row's frame of that scheme,
and a variant set's selected frame moves to its row's frame of the scheme that
the selection names, such as after an Appearance change. A row without a frame
of that scheme keeps its Light frame. A Used by link's instance is selected on
that frame too, or, when that frame lacks it, on the frame of the other
viewport that holds it, which the link then picks.

## Related Docs

- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Instance copies](./mokly-viewer-instance-copies.md)
- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Component pages and screen inspection](./mokly-component-explorer.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame box model](./mokly-frame-box-model.md)
- [Component workspace design](./mokly-component-workspace-design.md)
- [Shell canvas frames, preview scheme and compact layout](./mokly-shell-device-chrome.md)
- [Component inspector design](./mokly-component-inspector-design.md)
