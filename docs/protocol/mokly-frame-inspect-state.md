# Frame Inspect State

Status: Not built yet. [Milestone 20 of the element inspection plan](../../plans/element-inspection.md#milestone-20-the-frames-inspect-state) adds the Inspect state to both built-in adapters and to the frame probe. [Milestone 18](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the viewer rule that keeps a frame's page from taking input in Inspect until the frame's newest `inspect` call has applied the state.

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md#inspect-state).
It defines the Inspect state of a mounted frame. The state lets the viewer
select in a frame. [Presses And Clicks](#presses-and-clicks) says what the
state stops.

## State

`MountedFrame.inspect(true)` turns the state on, and `inspect(false)` turns it
off. Each mount starts with the state off. Disposal ends the state.

The state needs no instance usage and no passed runtime check. A usage update
keeps the state. Escape does not end the state.

The [clicks by tab](./mokly-viewer-selection-canvas.md#clicks-by-tab) say in
which tab the viewer turns the state on. They also say what keeps a frame's
page from taking input in Inspect before the state applies.

## Presses And Clicks

While the state is on, the frame stops the default action of each unmodified
primary press and click. A primary press is a `pointerdown` that
[`canvas-press`](./mokly-frame-canvas-input.md#scroll-and-press) counts: a
press of the primary button, or a touch or pen contact. A primary click is a
`click` event, also one that Enter or Space fires on a focused control. A
press or a click is unmodified when none of Meta, Ctrl, and Shift is held.
These are the keys of a
[modified activation](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).

So a press does not focus a text field, open a `select`, or drag a range. A
click does not follow a link, and it does not toggle a checkbox or a
disclosure. The stop holds for each target, also where no instance and no
element is under the pointer. It holds whatever the subscription names.

The frame also stops the propagation of each press and click that the state
stops. So listeners on the page's elements, bubble listeners on the document
and on `window`, and capture listeners that the page added to the document
after the frame began to listen do not hear it. A capture listener on
`window`, and a capture listener that the page added to the document before
the frame began to listen, hear it first. The frame does not stop the
propagation of any other event of the gesture, such as `pointerup` or
`dblclick`.

Decision by Cal on 2026-12-04: the frame also stops the propagation, because a
page script, such as a toggle or a drag, would otherwise act on the page while
the click selects. Keeping the propagation was rejected for that reason.
Stopping the other events of the gesture too was rejected, because most
toggles and drags of a page act on a press or a click, and each other event
adds probe bytes.

The state changes no rule of the `hover` and `click` events. The frame still
reports a stopped click as a `click` event where those rules report it. A
stopped click sends no `navigation`. The
[press rules](./mokly-frame-canvas-input.md#scroll-and-press) say how a
stopped press still reaches the canvas.

The state stops no other press and no other click. So a modified or a middle
click on a marked link still sends `navigation` with its activation. The host
opens the destination under the
[navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).
The state stops no keydown, no wheel, no pinch, and no touch scroll. Escape
still reaches the canvas as `canvas-key` under the
[key rules](./mokly-frame-canvas-input.md#keys).

## Frame Mode

The state is apart from the frame mode that `highlight(keys, mode)` sets. A
`highlight` call, an element pick, and the end of each do not change the
state. The state does not change the frame mode or an element pick. Each keeps
its own rules. While more than one applies, a press or a click runs its
default action only when none of them stops it. The
[element pick rules](./mokly-frame-elements.md#element-pick) say which clicks
a pick stops.

## Adapters

`sameOriginAdapter` and version 6 `postMessageAdapter` mounts implement
`inspect`. In `postMessageAdapter`, the state is a kind of its own in the
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel), and an
`inspect` call settles under the rules of that channel. Its wire message is
the version 6 [`inspect` request](./mokly-frame-elements.md#wire-messages).

A mount of a version 5 or 4 session has no `inspect`, because those wire
versions have no message for it. A custom adapter can omit `inspect`. A mount
without `inspect` keeps the default action of each press and click, under the
rules of its frame mode.

Decision by Cal on 2026-12-03: an optional method with one wire message turns
the state on and off. With an optional method, custom adapters and pages that
earlier Mokly versions built keep working. The state also stays apart from
highlights and picks, which set the frame mode.

A fourth frame mode, such as `inspect`, was rejected, because a custom adapter
can get a mode that it does not know. With such a mode, each highlight or pick
sets its own mode, so the viewer must set `inspect` again after each one. A
shell layer over the frames that takes every pointer event was rejected. Such
a layer needs a new point request, a round trip for each hover, and separate
paths for focus and the wheel.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Frame elements](./mokly-frame-elements.md)
- [Cross-origin frame adapter](./mokly-frame-adapter-cross-origin.md)
- [Frame link navigation](./mokly-frame-link-navigation.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
