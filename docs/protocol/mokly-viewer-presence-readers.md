# Viewer Presence: Other Readers

This continues [Viewer presence](./mokly-viewer-presence.md), which gives the
[presence types](./mokly-viewer-presence.md#presence-types). This page gives
how the viewer draws the other readers that a host passes.

A `ViewerPerson` is another reader. Its `id` names the person across their
tabs. It has a name, a kind, `person` or `agent`, and the index of one of the
palette's eight people colours. The viewer draws each person in that colour.
An agent's name tag ends with the Agent badge.

## Remote Cursors

The canvas draws each cursor of `remoteCursors` whose frame it shows and whose
frame takes part, and no other cursor.

- With `dx` and `dy` at 0, the cursor stands at its document point less the
  reader's scroll position of that frame. It hides while that point falls
  outside the part of the document that the frame shows.
- Beside the frame, the cursor's document point maps into the reader's frame
  in the same way, held inside the frame's area. The offset then follows in
  screen pixels. Each part of the offset is shortened to the gap between the
  frame and the next frame on that side. An offset that still ends inside
  another frame, such as a diagonal one, stops where its straight path first
  enters a frame, so the cursor never lands on another frame. An offset that
  passes a frame and ends in a gap stays whole, because the other reader's
  pointer can stand past a frame that takes no part on that reader's stage.

A cursor is an arrow in the person's colour, with the person's name in a tag
of that colour below it. It keeps its size at every zoom, and the pointer
passes through it. Near the right edge of the stage, the tag stands on the
left of the arrow. Assistive technology skips the cursors, because the host
names the people.

## Readers

The catalogue draws each reader of `readers` at the end of the row of its
entry, before the row's changed mark. The reader of a variant stands on its
parent's row. A row shows each person once, in the order of `readers`: the
first two as avatars, each the person's initials on a circle of their colour,
and then the count of the rest. Assistive technology skips the readers.

## Remote Selections

In Inspect, the canvas draws each selection of `remoteSelections` on the frame
that it names, as it draws the reader's own selection. The outline of an
instance stands 3 pixels outside the box that the reader's own selection
outlines, and the outline of a frame stands 3 pixels outside the frame. The
outline has the person's colour and no handles, size tag or redline. A tag at
its top right names the person. Each further person on the same instance or
frame adds an outline 3 pixels further out, and one tag lists every name. The
tag hides at a small zoom, under
[tags at a small zoom](./mokly-viewer-selection-presentation.md#tags-at-a-small-zoom).
The outline follows the geometry of the instance, and it hides while the
instance is not in the ready usage of its frame. Like the reader's own
selection, it is an image that names its people for assistive technology.
A compare mode draws no remote selection, as it draws no selection of the
reader's own.

Decision: the outline stands outside the element, not on it, so that the
reader's own selection of the same element does not hide it.

## Related Docs

- [Viewer presence](./mokly-viewer-presence.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
