# Frame Probe Wire Protocol v6

Status: The element inspection work also defines a version 6 and merges into `main` first. [Milestone 9: Frame pointer input on the element inspection wire](../../plans/live-presence-cursors.md#milestone-9-frame-pointer-input-on-the-element-inspection-wire) adds `canvas-pointer` to that version, or to version 7 if a release ships that version 6 first.

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md).
Version 6 adds the pointer of the
[canvas input rules](./mokly-frame-canvas-input.md#pointer).

## Messages

Version 6 keeps every rule of
[version 5](./mokly-frame-probe-wire.md#wire-protocol-v5). Its envelope
carries `version: 6`. Its `subscribe` request accepts one more event name,
`canvas-pointer`, and its list holds at most 13 unique names.

| Type             | Direction | Additional fields                                                              |
| ---------------- | --------- | ------------------------------------------------------------------------------ |
| `canvas-pointer` | F → H     | `x: number \| null`, `y: number \| null`, `scrollX: number`, `scrollY: number` |

`x`, `y`, `scrollX` and `scrollY` are finite numbers in
`[-1000000, 1000000]`. `x` and `y` are both numbers or both null. The host
ignores a pointer message with an invalid value or an extra field, as it
ignores other malformed event messages. The probe reports the pointer and the
scroll position under the
[canvas input rules](./mokly-frame-canvas-input.md#pointer). It sends at most
one pointer message per animation frame and at most 60 per second.

Decision: `canvas-pointer` starts version 6, not a new name in version 5,
because version 5 shipped in a release, and its probe refuses a subscription
that names an event that it does not know.

## Earlier Pages

A version 6 adapter also runs a version 5 and a version 4 session, and rejects
a version 3 page, under the
[earlier probe rules](./mokly-frame-probe-wire.md#earlier-probes). Neither
session reports the pointer.

## Related Docs

- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Frame probe](./mokly-frame-probe.md)
