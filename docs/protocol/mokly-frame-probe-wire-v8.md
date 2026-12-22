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

## Scroll By

| Type        | Direction | Additional fields |
| ----------- | --------- | ----------------- |
| `scroll-by` | H → F     | `deltaY: number`  |

`deltaY` is a finite number in `[-1000000, 1000000]`. The probe scrolls its
document under the [scroll by rules](./mokly-frame-canvas-input.md#scroll-by).
The message has no `requestId` and gets no reply. The probe ignores a message
with an invalid value or an extra field. A version 8 probe of an earlier
release does not know the message and ignores it.

Decision: a message in version 8, not a new version, because a probe that
ignores it only leaves the document where it is. A reply was rejected, because
the host sends one message for each wheel event and acts on no result.

## Related Docs

- [Frame probe wire protocol v7](./mokly-frame-probe-wire-v7.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame canvas pointer and focus](./mokly-frame-canvas-pointer-focus.md)
