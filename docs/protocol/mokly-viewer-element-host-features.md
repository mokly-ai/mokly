# Element Host Features

Status: While an instance pick restores after a usage update, a click in the updated frame still picks, and its other frames leave mode `pick`, until the instance pick restore item (`plans/follow-ups/instance-pick-takes-clicks-while-restoring.md`) holds the click. An element highlight still clears when a new list holds its elements and the measurement of the new match fails, until the stored match item (`plans/follow-ups/element-highlight-stores-matches.md`) keeps it.

This continues the [element selection contract](./mokly-viewer-element-selection.md#host-features).
It defines the element features of a host.

## Features

A host gets element events, an element pick, element markers, element
highlights, and scroll to an element. They follow the contracts of the
instance features. An `ElementRef` describes one element, as the
[element references contract](./mokly-element-references.md#element-reference)
defines, and the [viewer API](./mokly-viewer-api.md) gives the types. Decision:
the host features come with the selection, because a host could otherwise add
them only with a later release and a new build of each catalogue.

The host features keep their rules in the Browse tab and in Inspect, except a
host's instance highlight in the Browse tab. In the Browse
tab, every highlight only draws its masks and its labels: a host's instance
highlight, an element highlight, and Highlight components. The frames then
stay in [mode `off`](./mokly-frame-adapter.md#public-interface), so links
follow, and hover and click report any component, under the
[highlight rule](./mokly-viewer-selection.md#selection-events-and-imperative-use)
of the selection contract, which records this decision. Element markers show
in the Browse tab too, so a host's markers stay on the page while the reader
browses.

The standalone shell of Serve and of the static build has no host, so it
shows no host markers and matches no references.

## Events

`onInstanceHover` and `onInstanceClick` carry `element` beside `instance`.
`element` is the [description](./mokly-element-references.md#making-a-description)
of the element whose session id the frame's `hover` or `click` event carries,
under
[Element Under The Pointer](./mokly-frame-elements.md#element-under-the-pointer).
It is null when that event carries no session id, or when the frame has no
element details. The
[layer reads](./mokly-viewer-element-selection.md#layer-reads) say when the
viewer lists the layers of a frame in each tab, also while a host listens to
these events. The events keep the rules of the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use),
so a click event still has an instance. A host gets an element outside every
component through the element pick.

## Element Pick

`startPick("element")` starts a pick of an element on an inspectable Current
view, and lists the layers of each Current frame. While it is active, in every
tab, the [hover outline](./mokly-viewer-selection-presentation.md#hover-outline)
shows the element under the pointer, at the start of the pick also under a
pointer that rests, and also over the selection, and the outline
of what a click selects does not show. An instance pick keeps its own
presentation and draws no hover outline. The compact layout draws no hover
outline during a pick. The first accepted click on an element emits
`onInstanceClick` when an instance is under the pointer, ends the pick, and
emits `onPickEnd({ reason: "selected", element })` with the element's
description. The click's default action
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

A frame whose list of layers fails is a frame without element details, which
offers no element to pick. Until `onPickStart`, a frame whose list fails, or
that rejects the start of its pick or its clear before that start, leaves only
itself out: the viewer stops the pick in that frame, and the other frames start
without it. The frame then stays out of the pick until the pick ends. The call
rejects when no frame is left, with the error of the first frame that rejected
a request, or with `unavailable`. A frame that shows an earlier highlight and
rejects its clear fails the call, under the
[frame modes](./mokly-viewer-selection.md#frame-modes), because its old mode
would answer beside the pick. While the pick is active, the viewer lists the
layers of each frame again under the
[layer reads](./mokly-viewer-element-selection.md#layer-reads). A later list
that fails ends an active element pick once with `reason: "evidence"`.

Another inspection owner, such as a host highlight of either target, ends an
active element pick once with `reason: "cancelled"`, as it ends an instance
pick under the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use).

A usage update of a frame of an active element pick ends the frame's own pick
without an event, under the frame's
[pick rules](./mokly-frame-elements.md#element-pick). When the new usage is
not ready or not valid, the pick ends once with `reason: "evidence"` at once.
Otherwise the viewer waits for a new list of the frame's layers, as before a
pick starts. When the list succeeds, the viewer starts the element pick of the
frame again, and the host gets no end event. When the frame has no element
details for its new usage, such as after a failed list or a usage update that
the frame rejected, the pick ends once with `reason: "evidence"`. When the frame rejects a request
of that restart, the pick ends once with `reason: "error"` and one viewer
error. A click in that frame between the update and the restart picks nothing,
as for an instance pick, and a click in another frame of the pick still picks.
Decision: a frame without element details for its new usage ends the pick, not
a pick that goes on without that frame, because the host would not learn that
the frame dropped out.

Decision: a pick needs no check of the page before a click, because the frame
names the clicked element by its session id, which stays bound to that
element. A failed list still ends the pick with `evidence`, because hosts
already handle that reason.

## Markers, Highlights, And Scroll

A [marker](./mokly-viewer-markers.md) can name an element. An element marker
matches its description against the effective mounted view, under the
[matching rules](./mokly-element-references.md#matching). Its state
is `visible` when the match finds an element and at least one box of that
element stays visible after clipping, `hidden` when no box stays visible, and
`unavailable` when the match finds no element. A `visible` or `hidden` state
carries `match`, `exact` or `guess`. Its container covers the union of the
element's visible boxes. A measurement that the frame answers with
`missing-instance`, because the page removed a matched element, is no
measurement error of a marker or a shown highlight. Each keeps its state and
its boxes until the frame's next list matches it again, under the
[stale rule](./mokly-element-references.md#matching).

`highlightElements(elements)` highlights the union of the matched elements, with the atomic rule of `highlightInstances`. A highlight label
gives the element's name. One highlight shows at a time: a call of either
method replaces the highlight of the other, and an empty list clears every
highlight. An element highlight draws masks and labels only, and it does not
change which instance or element hover and click report.
`scrollToElement(element)` scrolls the element into view, as
`scrollToInstance` scrolls an instance.

`highlightElements` and `scrollToElement` use the match of each description,
an exact match or a guess. They reject with the frame adapter's error codes
and change nothing. A description that matches no mounted Current frame of
its scope, or no element of that frame, rejects with `missing-instance`. A
frame without element details rejects with `unavailable`.
A call whose frame answers `missing-instance` for a matched element, because
the page replaced the element during the call, waits for the frame's next
list and matches again under the stale rule. It waits at most 5 seconds for
that list, and then rejects with `missing-instance`. Decision: a limit,
because the host waits for the call and a frame can send no `layers` event,
and 5 seconds, the time that a mount gives a load. When the frame's latest
list failed, the call rejects with `unavailable` and starts no other list. A
list that a newer `layers` event has started since is the latest one, so the
call waits for it. Decision: no other list in the middle of a call, because it
can turn an unavailable element into a success with no new event of the frame.
A scroll also rejects with `unavailable` when its frame has no element details
any more, such as after a failed list, and this ends a pick or a highlight
beside it. Any other end of that pick or highlight rejects the scroll with
`disposed`. So does a newer call that takes the inspection at any moment of the
scroll, and the frame then gets no later request of it. Decision: also between
two steps of the scroll, because an old scroll must not move the page under a
newer pick or highlight.
A highlight that already shows waits for the next list with no limit, because
the next list or a new call ends the wait.
Element highlights, element markers, and an element pick follow the lifecycle
of their instance forms. The `onError` message of a failed element operation,
of an element pick, or of a shown element highlight names an element, not an
instance.

## Related Docs

- [Element selection](./mokly-viewer-element-selection.md)
- [Embeddable viewer API](./mokly-viewer-api.md)
- [Viewer selection, events and imperative use](./mokly-viewer-selection.md)
- [Viewer markers and multi-instance highlights](./mokly-viewer-markers.md)
- [Element references](./mokly-element-references.md)
- [Frame elements](./mokly-frame-elements.md)
