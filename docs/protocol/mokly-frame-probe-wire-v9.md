# Frame Probe Wire Protocol v9

Status: Not implemented yet. The keyboard shortcuts change (branch `calummoore/key-commands-shortcuts-anal`) builds version 9 in its Milestone 4. Today the probe speaks version 8.

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md).
Version 9 keeps the messages and rules of
[version 8](./mokly-frame-probe-wire-v8.md), except the field of `canvas-key`.
Its envelope carries `version: 9`. It adds the key list, so that the probe
forwards the keys that the shell asks for.

## Key List

| Type          | Direction | Additional fields             |
| ------------- | --------- | ----------------------------- |
| `canvas-keys` | H → F     | `requestId`, `keys: string[]` |
| `canvas-key`  | F → H     | `key: string`                 |

`canvas-keys` returns `ack`. It replaces the key list of the probe. Each item
of `keys` is a [key name](./mokly-shell-keys.md#key-names). The list holds at
most 64 unique names, and it can be empty. The probe rejects a list with a
name that is no key name, or with a second name of one key, as it rejects
other malformed requests. Until the first `canvas-keys` request, the probe
forwards the default list of the
[canvas input rules](./mokly-frame-canvas-input.md#keys). The probe answers
`canvas-keys` also when its published map is missing or reports an error, as
it answers `inspect`.

In version 9, the `key` of `canvas-key` is the name of one key of the newest
key list. The probe sends it under the
[canvas input rules](./mokly-frame-canvas-input.md#keys): it applies the
text-field rule and the modifier rule of the shell keys first. The host
ignores a `canvas-key` whose `key` is no key name, or which has an extra
field, as it ignores other malformed event messages. The probe sends key
events at once.

The key list is a state of the
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel): the
adapter sends at most one `canvas-keys` request at a time, and the newest
list when the reply comes.

Decision: the shell sends the list of key names, and the probe reports the
name of the key, not a command, because the probe then needs no knowledge of
the shell's commands, and a new key of the shell needs no new wire version.

## Related Docs

- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probe wire protocol v8](./mokly-frame-probe-wire-v8.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- [Shell keys](./mokly-shell-keys.md)
