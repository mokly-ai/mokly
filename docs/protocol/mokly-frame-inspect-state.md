# Frame Inspect State

Status: Not built yet. [Milestone 20 of the element inspection plan](../../plans/element-inspection.md#milestone-20-the-frames-inspect-state) adds the Inspect state to both built-in adapters and to the frame probe.

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md#inspect-state).
It defines the Inspect state of a mounted frame. The state lets the viewer
select in a frame, and the page does not act on that selecting press or
click.

## State

`MountedFrame.inspect(true)` turns the state on, and `inspect(false)` turns it
off. A call resolves when the frame applies the state. Each mount starts with
the state off. Disposal ends the state.

The state needs no instance usage and no passed runtime check. A usage update
keeps the state. Escape does not end the state.

The viewer turns the state on in the frames of its canvas while the Inspect
tab is selected. It turns the state off while the Browse tab or the Changes
tab is selected. The [clicks by tab](./mokly-viewer-selection-canvas.md#clicks-by-tab)
say what a click selects in each tab.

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

The state changes no rule of the `hover` and `click` events. The frame still
reports a stopped click as a `click` event where those rules report it. A
stopped click sends no `navigation`. The
[press rules](./mokly-frame-canvas-input.md#scroll-and-press) say how a
stopped press still reaches the canvas.

The state stops no other press and no other click. So a modified or a middle
click on a marked link still sends `navigation` with its activation, and the
host opens the destination in a new tab. The state stops no keydown, no
wheel, no pinch, and no touch scroll. Escape still reaches the canvas as
`canvas-key` under the [key rules](./mokly-frame-canvas-input.md#keys).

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
`inspect`. `sameOriginAdapter` applies the state at once. In
`postMessageAdapter`, the state is a kind of its own in the
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel), and an
`inspect` call settles under the rules of that channel. Its wire message is
the version 6 [`inspect` request](./mokly-frame-elements.md#wire-messages).

A mount of a version 5 or 4 session has no `inspect`, because those wire
versions have no message for it. A custom adapter can omit `inspect`. A mount
without `inspect` keeps the default action of each press and click, under the
rules of its frame mode.

Decision by Cal on 2026-12-03: an optional method with one wire message turns
the state on and off, because custom adapters and pages that earlier Mokly
versions built keep working, and the state stays apart from highlights and
picks, which set the frame mode. A fourth frame mode, such as `inspect`, was
rejected, because a custom adapter can get a mode that it does not know, and
the viewer must set the mode again after each highlight or pick. A shell layer
over the frames that takes every pointer event was rejected, because it needs
a new point request, a round trip for each hover, and separate paths for focus
and the wheel.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Frame elements](./mokly-frame-elements.md)
- [Cross-origin frame adapter](./mokly-frame-adapter-cross-origin.md)
- [Frame link navigation](./mokly-frame-link-navigation.md)
- [Canvas selection](./mokly-viewer-selection-canvas.md)
