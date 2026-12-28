# Viewer Markers And Multi-Instance Highlights

Status: A cleanup error of marker content that the viewer removes or hides can still become a catalogue error, until the host content cleanup item (`plans/follow-ups/host-content-cleanup-errors.md`) moves host content above the catalogue catcher. A value that `onPickEnd` throws during a highlight or a marker measurement can still become a viewer error, until the pick end callback item (`plans/follow-ups/pick-end-callback-runs-inside-viewer-work.md`) delivers the pick events after the viewer's work. A marker that waits for a boundary read still shows at the place of its old target, until the pending marker item (`plans/follow-ups/pending-marker-keeps-old-target-placement.md`) places it. `highlightInstances` still rejects an absent instance key with a plain error that has no `missing-instance` code, until the instance rejections item (`plans/follow-ups/instance-call-rejections-lack-missing-instance.md`) gives it the code.

## Purpose And Boundary

`@mokly/viewer` positions host-owned React content on component instances and
can highlight several exact instances at once. This lets a host render comment
markers without adding a comment, tenant, auth or storage model to the viewer.
The host owns marker content, accessibility, interaction and persistence.

Markers address component instances represented by an
[`InstanceRef`](./mokly-instances.md), and elements described by an
[`ElementRef`](./mokly-element-references.md#element-reference). The
[element selection contract](./mokly-viewer-element-selection.md#host-features)
gives the rules of an element marker, and this page gives the rules of an
instance marker and the rules that both share. Point and region annotations
are outside this contract. The viewer exposes no raw geometry, selectors or
portal target. The standalone shell of Serve and the static build renders no
marker layer.

## Public Contract

```ts
type ViewerMarker =
  | { id: string; instance: InstanceRef; content: ReactNode }
  | { id: string; element: ElementRef; content: ReactNode };
type MarkerStatus = "visible" | "hidden" | "unavailable";
type MarkerCause =
  "absent" | "other-view" | "comparison" | "pending" | "unknown";
interface MarkerState {
  id: string;
  status: MarkerStatus;
  /** For an `unavailable` marker only. */
  cause?: MarkerCause;
  /** For an element marker that is `visible` or `hidden` only. */
  match?: ElementMatch;
}
interface MoklyViewerProps {
  markers?: readonly ViewerMarker[];
  onMarkerChange?: (states: readonly MarkerState[]) => void;
}
interface MoklyViewerHandle {
  highlightInstances(instances: readonly InstanceRef[]): Promise<void>;
}
```

`markers` defaults to an empty list. Marker ids must be unique within the
current prop value. Duplicate ids render no markers and emit one
`onError({ code: "markers", ... })` for that invalid value. Replacing the prop
with valid markers recovers without remounting the viewer.

## Matching And States

Each marker matches its complete reference against the effective mounted view:
entry, flow step when present, viewport, effective scheme and instance key. A
component variant is addressed by its own entry path. A Dark selection that falls back to a light-only view
mounts Light, so a Light reference matches it. A host supplies separate markers
when one logical comment should appear on several views.

The viewer evaluates every marker to exactly one state:

- `visible`: a matching Current frame is mounted and ready with valid usage,
  the key is present, and at least one measured box remains visible after frame
  and stage clipping.
- `hidden`: the matching Current frame is mounted and ready, its usage contains
  the key, but measurement produces no visible box.
- `unavailable`: there is no exact current frame; the frame or usage is pending
  or unavailable; the key is absent; the entry is a page or document; the frame
  is showing a non-Current comparison; or boundary measurement fails.

A target with a missing field, or with a field of another type, is
`unavailable`, as a host can give back any value that it stored. An entry of
`markers` that is not an object, or whose `id` is not a string, has no id: it
is `unavailable`, and its state has an empty `id`.

While a measurement is pending, its marker keeps its last state and place, and
the other markers follow their own frames. The first states of a prop value
wait until every marker has one.

Unavailable markers do not cause navigation, scrolling or fallback to another
instance. Marker evaluation does not emit inspection,
selection or pick events.

`onMarkerChange` receives the complete ordered state list once after the first
evaluation of each valid prop value, including an empty list. Later evaluations
emit only when at least one status, `cause` or `match` changes; position-only
changes do not emit.
Callbacks use the marker prop order and never expose geometry. A measurement
failure reports at most one safe `markers` error for that refresh generation.

### Causes

Each `unavailable` state has one `cause`, so a host can say that a part is gone
only when it is:

- `absent`: the current catalogue does not hold the view, or the view's listed
  usage or elements do not hold the part. A view that the catalogue does not
  hold is an unknown entry, an entry without that viewport and scheme, or a
  step that no use case has.
- `other-view`: the catalogue holds the view, and the stage does not show it.
  Another entry is open, the Frames filter hides the view, or the compact layout
  shows another frame.
- `comparison`: a comparison, or its loading or failure state, takes the place
  of the view's Current frame.
- `pending`: the open entry waits for its details or for the mount of the view's
  frame, or the shown frame waits for its page, its usage or its list of
  elements. A later evaluation gives the final state.
- `unknown`: the viewer cannot tell. The entry's details, the page, the usage,
  the list or the measurement failed or is unavailable, the adapter lists no
  elements, or the marker's value names no target.

A view that the Frames filter hides reports `other-view` also during a
comparison. A page that failed to load reports `unknown` until a retry loads it.

## Placement

For every visible marker, the viewer renders its `content` inside an absolutely
positioned container equal to the union of the instance's visible boxes, in
viewer-stage coordinates. The boxes are the authenticated frame-relative boxes
of `MountedFrame.listInstanceBoundaries()` as the stage shows them, with the
frame chrome scale and the iframe border applied, clipped to the iframe's
visible box, the stage and the viewer root.

The union covers all visible roots/ranges for that key. Empty and fully clipped
boxes produce `hidden`. The container has `pointer-events: none`; marker content
may opt in with its own pointer-event style. Host interaction remains ordinary
React interaction and cannot start picking or synthesize instance events.

Marker content remains outside the frame and is never injected into consumer
HTML.

## Show A Marker

`showMarker(id)` of the [handle](./mokly-viewer-api.md) moves the stage to the
part of one marker of the current `markers`, such as when the host opens the
content that the marker stands for:

- The middle of the union of the part's boxes stands at the stage's centre, also
  when no pin shows because the part is clipped or outside the stage. The union
  counts here before any clip. The zoom stays.
- In the compact layout, that point stands midway between the entry bar and the
  panel sheet's compact top, whether the sheet is open or closed.
- When the middle is outside the part of the page that the frame shows, the
  viewer first scrolls the page to the part, as `scrollToInstance` and
  `scrollToElement` do. When the page cannot scroll there, the point of the frame
  nearest the part stands in the place.
- While the marker's measurement is pending, the move waits for it. A later call
  replaces a call that waits.
- An `unavailable` marker, and an id that `markers` does not hold, change
  nothing.

`onStageViewChange` reports the move with `reader` false. The call follows a
press of the reader, so it moves the stage also while a reader move waits for
its report.

Decision: a call by the marker's id, not a point that the host gets, because
marker geometry stays inside the viewer.

## Refresh And Scheduling

Placement, the highlight masks, and package-owned instance labels refresh
after:

- an authenticated in-frame `geometry` notification;
- capture-phase scrolling at the viewer root, including outer stage scrolling;
- a pan or a zoom of the [canvas](./mokly-shell-canvas-stage.md#pan-zoom-and-fit);
- resize of the viewer root, stage or a mounted frame;
- frame mount, replacement or disposal;
- validated usage/evidence adoption; and
- a `markers` prop change.

Refreshes are coalesced to at most one boundary measurement per animation frame
per frame session. A trigger that arrives while `listInstanceBoundaries()` is
unresolved causes one trailing read of the current session after that read
settles, so an asynchronous stale snapshot cannot lose a geometry wake-up.
Replacement or disposal cancels scheduled work and prevents late results,
errors or callbacks from reaching the host.

The element markers and the element highlight of a frame share one element
boundary read. When the frame rejects its list with `limit`, the viewer splits
the list and sends the parts one after the other, so the error reaches only
the markers and the highlight of an element that is over the limit itself. The
later reads for the same usage measure such an element in a list of its own,
until it fits.

Highlight masks, workspace inspection labels, host markers, and the outlines
of selected instances that take boundary boxes, those of other readers
included, share one instance boundary read when they target the same session
and answer the same change. A read that started before a `geometry`
notification never answers it. The outline of a hovered Layers row keeps its
own read. Decision: a pan, a zoom, an outer scroll, or a `markers` change
does not measure a selection outline again, because none of them moves an
instance in its frame.

Validated usage adoption supersedes unresolved work for the prior usage before
the refresh. A late old success or failure cannot
delay, replace or report against the fresh snapshot.

## Multi-Instance Highlight

`highlightInstances(refs)` highlights the exact union of all referenced Current
frame sessions. Each selected session receives only the keys whose complete
references match it. References may span viewports, schemes and flow steps.
Duplicate references have no additional effect.

The operation is atomic. Before changing the current presentation, the viewer
requires every reference to match a ready Current session with valid usage and
a present key. Any mismatch rejects with the frame adapter's
`missing-instance` error and leaves the prior highlight unchanged. The
viewer never guesses an entry, flow step, viewport, scheme or replacement key.

`highlightInstances([])` clears every highlight. `highlightInstance(ref)` is
single-reference sugar over this operation; `highlightInstance(null)` also
clears. The package masks, outlines, catalogue labels and accessible instance
lists of a single highlight are reused, and label text remains `Component · id`.

Picking temporarily owns the same presentation. A highlight that takes the
presentation from an active pick, a clear included, ends the pick once with
`reason: "cancelled"` during its call. A highlight that rejects before it
changes the presentation keeps the pick. Frame replacement, picking,
evidence changes and superseded async work follow the main
[viewer lifecycle](./mokly-viewer-selection.md#selection-events-and-imperative-use). If
ready evidence or any referenced key disappears, every mask and label in the
multi-frame highlight clears atomically; an active pick ends once with
`reason: "evidence"`. Unrelated evidence updates neither wait for nor redraw
the presentation.

## Errors And Lifecycle

Current marker/highlight failures emit one product-safe viewer error without
private paths, selectors or consumer text. User callback exceptions are not
reclassified. Source or adapter replacement disposes the old marker scheduler
before mounting the new runtime. Unmount removes observers, scroll listeners,
scheduled animation frames, marker containers and adapter subscriptions, and no
late marker state or error callback may fire.

Markers and multi-highlight compose the adapter's `list`, `highlight`, `geometry` and host-side
frame identity primitives described by the
[frame adapter protocol](./mokly-frame-adapter.md).
