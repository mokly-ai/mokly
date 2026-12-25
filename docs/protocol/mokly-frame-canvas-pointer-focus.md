# Frame Canvas Pointer And Focus

This continues the [frame canvas input](./mokly-frame-canvas-input.md). It
gives the reports of the document's state: the pointer with the scroll
position, and the focus. The
[events and adapters](./mokly-frame-canvas-input.md#events-and-adapters) rules
give their types and their subscription.

## Pointer

`canvas-pointer` reports the mouse or pen pointer over the document and the
document's scroll position. `scrollX` and `scrollY` give the scroll position in
CSS pixels. `x` and `y` give the pointer's point in the document: CSS pixels
from the top left of the document before host scaling, which is the viewport
point plus the scroll position. A drag that started in the document can keep
the pointer after it leaves the frame's viewport, such as while a control
captures it. While the document still receives the pointer's moves, the frame
reports the point, which can then lie outside the shown part of the document.
Otherwise, `x` and `y` are both null while no mouse or pen pointer is over the
document. A touch contact gives no point and changes none.

The frame reports when the pointer moves over the document, when it leaves the
document, and when the scroll position changes, so a scroll under a still
pointer moves the point. A new subscription that names `canvas-pointer`
reports the current state at the next animation frame. Each report carries the
latest state. The frame sends at most one pointer report per animation frame
and at most 60 per second. The pointer and the scroll keep their default
actions and their propagation. A cross-origin session reports
`canvas-pointer` from [version 8](./mokly-frame-probe-wire-v8.md#pointer).

Decision: document coordinates, not the viewport coordinates of the wheel and
the pinch, because another reader then sees the point on the same content
whatever the scroll of each reader, and the scroll position in the report
still lets the host map the point into the frame. Decision: one event carries
the pointer and the scroll position, not a separate scroll event, because the
host needs the scroll of each frame to place the points of other readers, also
while its own pointer is elsewhere, and one event name costs the fewest probe
bytes.

## Focus

`canvas-focus` reports that the document holds focus. Its boolean `visible`
reports whether the active element matches `:focus-visible`. `canvas-blur`
reports that the document no longer holds focus.

Decision: the frame reports its focus, not the host page, because the host
page matches no focus rule while the frame's document holds focus.
Decision: `visible` follows `:focus-visible`, not the probe's own record of
the last input, because the browser's rule also covers focus that arrives
by Tab from the host page. The frame's focus glow follows the same rule as
the viewer's focus rings. A text field focused by the pointer also counts
as visible.

The frame reports focus while the subscription names `canvas-focus`. It sends
`canvas-blur` only while the subscription also names `canvas-blur`. A new
`canvas-focus` subscription reports the current state at the next animation
frame when the subscription names that state's event.

The frame reports a focus change at the next animation frame, within the rate
limit. Later reports require a change in whether the document holds focus or
shows focus. A move between two elements can produce a single report for the
final state. The frame sends at most one focus or blur report per animation
frame and at most 60 combined per second.

Focus reporting leaves focus and its default actions intact. Disposal ends
reporting. The host clears its focus state when it disposes or replaces
the mount.

## Related Docs

- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Frame probe wire protocol v8](./mokly-frame-probe-wire-v8.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
