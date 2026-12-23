# Frame Probe Wire Protocol v9

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md).
Version 9 keeps the messages and rules of
[version 8](./mokly-frame-probe-wire-v8.md) and adds `scroll-by`. Its envelope
carries `version: 9`.

## Scroll By

| Type        | Direction | Additional fields |
| ----------- | --------- | ----------------- |
| `scroll-by` | H → F     | `deltaY: number`  |

`deltaY` is a finite number in `[-1000000, 1000000]`. The probe scrolls its
document under the [scroll by rules](./mokly-frame-canvas-input.md#scroll-by).
The message has no `requestId` and gets no reply. The probe ignores a message
with an invalid value or an extra field.

Decision: no reply, because the host sends one message for each wheel event and
acts on no result.

## Version 8 Viewers

The probe also answers a version 8 `hello`. The first `hello` that it accepts
sets the version of the session, and the probe then ignores each message of
the other version. A version 8 session has every message of version 8 and
ignores `scroll-by`.

Decision: the probe answers the version before its own, because a desktop shell
bundles its adapter at release time, and a tab can stay open across a deploy.
A probe of version 9 alone was rejected, because every frame in those viewers
would fail until they update.

## Related Docs

- [Frame probe wire protocol v8](./mokly-frame-probe-wire-v8.md)
- [Frame probe wire protocol v10](./mokly-frame-probe-wire-v10.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
