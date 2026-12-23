# Viewer Presence

This continues the [embeddable viewer contract](./mokly-viewer.md). The
[viewer API](./mokly-viewer-api.md) lists the props and callbacks. These props and
callbacks let a host show the other readers of the same catalogue: their
pointers and selections on the canvas, and the entries that they read in the
catalogue. The viewer knows no channel, no account and no publication. The
host passes only the other readers of the same catalogue, and it sends what
the callbacks report. Decision: the host carries presence, not the viewer,
because the viewer stays independent of every service, as
[host independence](./mokly-viewer.md#host-independence) requires.

## Frames

A `FrameRef` names one frame of the canvas, as an `InstanceRef` names its
view: the entry path of the frame's view, its use-case step, its viewport and
its colour scheme. A variant set's row is named by its variant's path. A
reading frame has no viewport. A frame's area is the part of the frame that
shows its document. A point of a frame is in CSS pixels from the top left of
its area, at the frame's nominal size.

A frame takes part in pointers while it shows the current document of its view
and that document reports its pointer under the
[canvas pointer rules](./mokly-frame-canvas-pointer-focus.md#pointer). A comparison,
the previous version of a removed entry, and a failed frame take no part.
Decision: a compared frame takes no part, because it shows two versions, so a
point in it names no one document.

## Stage Pointer

`onStagePointer` reports the reader's mouse or pen pointer while the pointer
is over the [stage](./mokly-shell-canvas-stage.md#canvas). It reports at most
once per animation frame, with the latest position. Over a floating panel or
the zoom pill, the pointer is off the stage. A touch contact reports nothing.
When the canvas or a document moves under a still pointer, the report names
the new point under the pointer.

- Over a frame that takes part, the report names that frame. `x` and `y` give
  the pointer's point in the frame's document, and `dx` and `dy` are 0.
- Elsewhere on the stage, the report names the frame that takes part and whose
  area is nearest the pointer on the screen. `x` and `y` give the point of its
  document nearest the pointer: the nearest point of its area plus the
  document's scroll position. `dx` and `dy` give the pointer's offset from that
  point in screen pixels.
- The report is null when the pointer leaves the stage, when it moves over a
  frame that takes no part, and when no frame on the canvas takes part.

Decision: beside a frame, an offset in screen pixels, not a document point
past the frame's edge, because the gaps between frames keep their size at
every zoom. A document point past the edge lands on the next frame for a
reader at another zoom. Hidden pointers between frames were rejected, because
readers would lose every pointer in a gap. A second anchor kind for sections
was rejected, because sections differ between readers.

## Stage View

A `StageView` gives the canvas's zoom and the point under the stage's centre,
as a point of the frame nearest that centre among the frames that the canvas
shows. The point can lie outside the frame.

`onStageViewChange` reports each change of the view, at most once per
animation frame. Its `view` is null while the canvas holds no section. Its
`reader` is true when the reader's own input moved the view: a pan, a zoom or
a Fit by the pointer, the wheel, a pinch, a touch, the zoom pill or a canvas
key, also when a frame forwards that input, and the refit after the reader
changes the Frames filter. It is false for a view that the host sets, for a
refit after the stage changes size, and for the view of an entry that opens.
The viewer reports a reader move even if the reader returns to the last
reported view in the same animation frame.
The reader's own navigation reaches the host through `onSelectionChange`.

`setStageView` takes the zoom of the view, within the canvas's zoom range, and
moves the canvas so that the frame's point stands at the stage's centre. The
canvas then leaves Fit, and `onStageViewChange` reports the view with `reader`
false. By default, a missing frame gives a zoom about the stage's centre.
With `exactFrame: true`, the viewer applies the view only if the stage shows
the frame at the time of the move. This preserves Fit when the requested
frame is hidden. To show the part of a marker, a host calls
[`showMarker`](./mokly-viewer-markers.md#show-a-marker). A call while the
canvas holds no section, or a
[fixed document](./mokly-shell-canvas-stage.md#fixed-document), does nothing.
While a reader move waits for its report, the viewer ignores host
view commands and discards any queued host views. This keeps the reader's
move on the canvas when Follow ends. A view that leaves the zoom and the
drawn position of the canvas as they are changes nothing and reports nothing.

`showFrame` shows a frame of the shown entry that the reader's choices hide.
On the wide canvas, the Frames filter turns on the viewport and the scheme of
the frame, and keeps its other toggles. A component's variant set turns on the
scheme alone. In the compact layout, the entry bar's picker picks the frame. A
use case takes the viewport and the scheme of the frame for each step. The
canvas then fits again, as after the reader's own choice. The call does not
move the stage to a point, so a host calls `setStageView` or `showMarker` once
the frame shows. A frame that the shown entry does not have changes nothing.

Decision: a method of its own, not an option of `setStageView`, because Follow
must never change the reader's Frames filter.

Decision: a point of a frame, not of the canvas, because the section's layout
differs with the shell's layout and with each reader's Frames filter.
Decision: a point of the frame's area, not of its document, because each
reader keeps their own scroll inside a frame.

## Stage Selection

`onStageSelectionChange` reports each change of the reader's
[canvas selection](./mokly-viewer-selection-canvas.md). A selected instance
reports its frame and its key. A selected frame reports its frame alone. The
report is null when the selection clears.

## End Of Reports

When the viewer unmounts, it reports null for each pointer, view, and
selection that it last reported as active. The final view report has
`reader` false.

## Other Readers

A `ViewerPerson` is another reader. Its `id` names the person across their
tabs. It has a name, a kind, `person` or `agent`, and the index of one of the
palette's eight people colours. The viewer draws each person in that colour.
An agent's name tag ends with the Agent badge.

### Remote Cursors

The canvas draws each cursor of `remoteCursors` whose frame it shows and whose
frame takes part, and no other cursor.

- With `dx` and `dy` at 0, the cursor stands at its document point less the
  reader's scroll position of that frame. It hides while that point falls
  outside the part of the document that the frame shows.
- Beside the frame, the cursor's document point maps into the reader's frame
  in the same way, held inside the frame's area. The offset then follows in
  screen pixels. Each part of the offset is shortened to the gap between the
  frame and the next frame on that side, so the cursor never lands on another
  frame.

A cursor is an arrow in the person's colour, with the person's name in a tag
of that colour below it. It keeps its size at every zoom, and the pointer
passes through it. Near the right edge of the stage, the tag stands on the
left of the arrow. Assistive technology skips the cursors, because the host
names the people.

### Readers

The catalogue draws each reader of `readers` at the end of the row of its
entry, before the row's changed mark. The reader of a variant stands on its
parent's row. A row shows each person once, in the order of `readers`: the
first two as avatars, each the person's initials on a circle of their colour,
and then the count of the rest. Assistive technology skips the readers.

### Remote Selections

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
Changes draws no remote selection, as it draws no selection of the reader's
own.

Decision: the outline stands outside the element, not on it, so that the
reader's own selection of the same element does not hide it.

## Presence Types

```ts
/** One canvas frame, named as an `InstanceRef` names its view. */
interface FrameRef {
  screenPath: string;
  /** The step of a use case; absent outside a use case. */
  stepIndex?: number;
  /** Absent for a reading frame, which has no viewport. */
  viewport?: "mobile" | "desktop";
  colorScheme: "light" | "dark";
}
/** The pointer on the stage, by the nearest frame that takes part. */
interface StagePointer {
  frame: FrameRef;
  /** The frame's document point nearest the pointer, in CSS pixels. */
  x: number;
  y: number;
  /** The pointer's offset from that point in screen pixels; 0 over the frame. */
  dx: number;
  dy: number;
}
/** The zoom, and the point of a frame under the stage's centre. */
interface StageView {
  zoom: number;
  frame: FrameRef;
  /** CSS pixels from the frame's top left; the point can be outside it. */
  x: number;
  y: number;
}
interface StageViewEvent {
  /** Null while the canvas holds no section or when the viewer ends its reports. */
  view: StageView | null;
  /** Whether the reader's own input moved the view. */
  reader: boolean;
}
interface StageViewOptions {
  exactFrame?: boolean;
}
/** The canvas selection: a frame, or the instance of `key` in it. */
interface StageSelection {
  frame: FrameRef;
  key?: string;
}
/** One of the palette's eight people colours. */
type PersonColorIndex = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;
interface ViewerPerson {
  /** Names the person across their tabs. */
  id: string;
  name: string;
  kind: "person" | "agent";
  color: PersonColorIndex;
}
interface RemoteCursor {
  /** Names the cursor, such as by the tab that sends it. */
  id: string;
  person: ViewerPerson;
  pointer: StagePointer;
}
interface RemoteSelection {
  /** Names the selection, such as by the tab that sends it. */
  id: string;
  person: ViewerPerson;
  selection: StageSelection;
}
interface CatalogueReader {
  person: ViewerPerson;
  /** The entry that the person reads. */
  screenPath: string;
}
```

## Related Docs

- [Embeddable viewer](./mokly-viewer.md)
- [Embeddable viewer API](./mokly-viewer-api.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
- [Shell canvas stage](./mokly-shell-canvas-stage.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
