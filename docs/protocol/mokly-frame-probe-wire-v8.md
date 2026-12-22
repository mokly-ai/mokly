# Frame Probe Wire Protocol v8

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md).
Version 8 keeps the messages and rules of
[version 7](./mokly-frame-probe-wire-v7.md). Its envelope carries
`version: 8`.

## Pointer

A `subscribe` request can also name `canvas-pointer`. The list holds at
most 15 unique names.

| Type             | Direction | Additional fields                                                              |
| ---------------- | --------- | ------------------------------------------------------------------------------ |
| `canvas-pointer` | F → H     | `x: number \| null`, `y: number \| null`, `scrollX: number`, `scrollY: number` |

`x`, `y`, `scrollX`, and `scrollY` are finite numbers in
`[-1000000, 1000000]`. `x` and `y` are both numbers or both null.
The host ignores a pointer message with an invalid value or an extra field.
The probe reports the pointer and the scroll position under the
[canvas pointer rules](./mokly-frame-canvas-pointer-focus.md#pointer).
It sends at most one pointer message per animation frame and at most
60 per second.

## Related Docs

- [Frame probe wire protocol v7](./mokly-frame-probe-wire-v7.md)
- [Frame probe wire protocol v9](./mokly-frame-probe-wire-v9.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame canvas pointer and focus](./mokly-frame-canvas-pointer-focus.md)
