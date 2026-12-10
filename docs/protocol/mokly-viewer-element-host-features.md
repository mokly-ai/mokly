# Element Host Features

Status: While an instance pick restores after a usage update, a click in the updated frame still picks, and its other frames leave mode `pick`, until the [instance pick restore item](../../plans/follow-ups/instance-pick-takes-clicks-while-restoring.md) holds the click. A Layers row's outline that stays after its row goes from under a resting pointer hides the pick's hover outline, until [the follow-up item for the row outline](../../plans/follow-ups/layers-row-outline-outlives-row.md) ends it. An element highlight still clears at its frame's first measurement error, where its instance form keeps its presentation, until [the measurement error item](../../plans/follow-ups/element-highlight-clears-at-measurement-error.md) keeps it. An element highlight that a failed check dropped while another highlight call was pending draws again after a later check passes, until [the pending call item](../../plans/follow-ups/element-highlight-returns-after-pending-call.md) clears it for good. The labels of an element highlight still take hover and click from the page, until [the label pointer item](../../plans/follow-ups/element-highlight-labels-take-the-pointer.md) lets them pass. An element pick that starts while the pointer rests on a frame shows its hover outline only after the next pointer move, until [the pick outline item](../../plans/follow-ups/element-pick-outline-waits-for-pointer.md) draws it at once. A page change during the start of an element pick can still escape the runtime check of the pick, and one frame that rejects its start still rejects the whole call, until [the pick start item](../../plans/follow-ups/page-changes-escape-element-pick-start.md) checks each frame.

This continues the [element selection contract](./mokly-viewer-element-selection.md#host-features).
It defines the element features of a host.

## Features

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

The standalone shell of Serve and of the static build has no host, so it
shows no host markers and runs no alignment of references.

## Events

`onInstanceHover` and `onInstanceClick` carry `element` beside `instance`.
`element` is the reference of the element number that the frame's `hover` or
`click` event carries, under
[Element Under The Pointer](./mokly-frame-elements.md#element-under-the-pointer).
It is null when that event carries no number. The
[map rules](./mokly-viewer-element-selection.md#maps) say when the viewer runs
the runtime check of a frame in each tab, also while a host listens to these
events. The events keep the rules of the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use),
so a click event still has an instance. A host gets an element outside every
component through the element pick.

## Element Pick

`startPick("element")` starts a pick of an element on an inspectable Current
view, and reads the map of each Current frame. While it is active, in every
tab, the [hover outline](./mokly-viewer-selection-presentation.md#hover-outline)
shows the element under the pointer, also over the selection, and the outline
of what a click selects does not show. An instance pick keeps its own
presentation and draws no hover outline. The compact layout draws no hover
outline during a pick. The first accepted click on an element emits
`onInstanceClick` when an instance is under the pointer, ends the pick, and
emits `onPickEnd({ reason: "selected", element })`. The click's default action
does not run, under the frame's
[pick rules](./mokly-frame-elements.md#element-pick), so a link in the page
does not navigate. The other rules of the instance pick apply: activation,
`onPickStart`, Escape, cancellation, and the end reasons. Concurrent calls with
the same target share one activation. A call with the other target cancels the
pending or active pick, as `cancelPick` does, before it starts. A frame without
element details offers no element to pick.

Decision of the element inspection orchestrator on 2026-12-08: the pick draws
the outline of the element under the pointer in every tab, because a pick
takes the click in every tab, so the outline of what an Inspect click selects
would show a click that the pick takes. That outline during a pick was
rejected. An outline during a pick in the compact layout was rejected too,
because the rule that a phone draws no hover has no exception.

Before the pick starts, the viewer runs the runtime check of a frame again
when a `geometry` event of that frame came after its last check. A frame whose
check then fails is a frame without element details, which offers no element
to pick. While the pick is active, the viewer also runs the runtime check of
each frame again under the
[map rules](./mokly-viewer-element-selection.md#maps). A failed runtime check,
the first or a later one, ends an active element pick once with
`reason: "evidence"`.

Another inspection owner, such as a host highlight of either target, ends an
active element pick once with `reason: "cancelled"`, as it ends an instance
pick under the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use).

A usage update of a frame of an active element pick ends the frame's own pick
without an event, under the frame's
[pick rules](./mokly-frame-elements.md#element-pick). When the new usage is
not ready or not valid, the pick ends once with `reason: "evidence"` at once.
Otherwise the viewer waits for the map and the new runtime check of that
frame, as before a pick starts. When the check passes, the viewer starts the
element pick of the frame again, and the host gets no end event. When the frame
has no element details for its new usage, such as after a failed check, a map
that does not match the new usage, or a usage update that the frame rejected,
the pick ends once with `reason: "evidence"`. When the frame rejects a request
of that restart, the pick ends once with `reason: "error"` and one viewer
error. A click in that frame between the update and the restart picks nothing,
as for an instance pick, and a click in another frame of the pick still picks.
Decision: a frame without element details for its new usage ends the pick, not
a pick that goes on without that frame, because the host would not learn that
the frame dropped out.

Decision by Cal on 2026-12-04: during a pick, the viewer checks each frame
again after each `geometry` event, and a failed check ends the pick with
`evidence`, because hosts already handle that reason, no frame message
changes, and Inspect runs the same check again. These options were rejected:
a pick that stays active while each click on a numbered element loses its
default action and sends no event; a pick that lets a click with no element
run its default action, so that a link leaves the page; a flag in the version
6 click event; and element numbers that the frame binds at the first check, or
that the published page carries.

Decision by Cal on 2026-12-05: the viewer checks a frame again when it shows
in Inspect again, and before an element pick starts, only after a `geometry`
event of that frame since its last check, because the viewer then checks only
a page that changed since that check, with the `geometry` events that it
already gets in every tab. These options were rejected: a check at each switch
to Inspect and at each pick start, which sends a request also for a page that
did not change; no check until the next `geometry` event in Inspect or during
a pick, which lets an element click select nothing until the page changes
again; and a check after each `geometry` event in every tab, which sends a
request after each scroll, also where no element feature is used.

## Markers, Highlights, And Scroll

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
of their instance forms.

## Related Docs

- [Element selection](./mokly-viewer-element-selection.md)
- [Embeddable viewer API](./mokly-viewer-api.md)
- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Element references](./mokly-element-references.md)
- [Element map](./mokly-element-map.md)
- [Frame elements](./mokly-frame-elements.md)
