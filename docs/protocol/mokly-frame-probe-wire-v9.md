# Frame Probe Wire Protocol v9

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md).
Version 9 keeps the messages and rules of
[version 8](./mokly-frame-probe-wire-v8.md) and adds `scroll-by`. Its envelope
carries `version: 9`. Version 9 also adds a key list and reports the keydown fields in `canvas-key`.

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
ignores `scroll-by`. It also ignores `canvas-keys` and reports the six
[fixed key values](./mokly-frame-probe-wire-earlier.md#earlier-keys).

Decision: the probe answers the version before its own, because a desktop shell
bundles its adapter at release time, and a tab can stay open across a deploy.
A probe of version 9 alone was rejected, because every frame in those viewers
would fail until they update.

## Key List

| Type          | Direction | Additional fields                                                                                   |
| ------------- | --------- | --------------------------------------------------------------------------------------------------- |
| `canvas-keys` | H → F     | `requestId`, `keys: string[]`                                                                       |
| `canvas-key`  | F → H     | `key: string`, `code: string`, `shift: boolean`, `mod: "ctrl" \| "meta" \| null`, `repeat: boolean` |

`canvas-keys` returns `ack`. It replaces the key list of the probe. Each item
of `keys` is a [key name](./mokly-shell-keys.md#key-names). The list can be
empty or have one name for each distinct key that version 9 accepts. The
names with `Ctrl` and `Mod` are distinct because `Mod` also matches Command.
The probe discards a request with an invalid name or a second name for the
same key without a reply. Until the first `canvas-keys` request, the probe
forwards the default list of the
[canvas input rules](./mokly-frame-canvas-input.md#keys). The probe answers
`canvas-keys` also when its published map is missing or reports an error, as
it answers `inspect`.

The probe sends `canvas-key` at once for a keydown that matches its newest
list under the [canvas input rules](./mokly-frame-canvas-input.md#keys).
The report carries the keydown's typed `key`, physical `code`, Shift state,
and repeat flag. The `mod` field is `"ctrl"` for Control, `"meta"` for Command
or the Meta key, and `null` when neither is held. The host ignores an event
with a missing or extra field, an invalid field value, or a keydown that
matches no name in the host's newest list.

The key list is a state of the
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel): the
adapter sends at most one `canvas-keys` request at a time, and the newest
list when the reply comes.

The list gives the probe the names of the keys to forward. The keydown
fields let the shell apply its own command priority and repeat rules.

## Related Docs

- [Frame probe wire protocol v8](./mokly-frame-probe-wire-v8.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Shell keys](./mokly-shell-keys.md)
