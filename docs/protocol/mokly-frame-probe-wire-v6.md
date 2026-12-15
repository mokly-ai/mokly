# Frame Probe Wire Protocol v6

Status: `postMessageAdapter` still cannot return a layer list whose parts take more than the five-second reply limit, and the mount then ends with `timeout`, until the large layer list item (`plans/follow-ups/layer-lists-outrun-the-reply-limit.md`) decides how such a list ends.

This continues the
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md). It
defines version 6 of the wire: its Inspect state message, its external link
event, and its list replies in parts.

## Version 6

Version 6 keeps the messages and rules of
[version 5](./mokly-frame-probe-wire.md#wire-protocol-v5). Its envelope
carries `version: 6`.

Version 6 adds the `inspect` request, which turns the frame's
[Inspect state](./mokly-frame-inspect-state.md) on and off.

| Type      | Direction | Additional fields          |
| --------- | --------- | -------------------------- |
| `inspect` | H → F     | `requestId`, `on: boolean` |

`inspect` returns `ack`. The probe answers `inspect` also when its published
map is missing or reports an error, as it answers `measure-content`.

Version 6 also adds the `external-link` event. A `subscribe` request can name
it, and its list holds at most 13 unique names. The probe sends
`external-link` with one field, `url`, under the
[external link rules](./mokly-frame-link-navigation.md#external-links).

A version 6 probe also answers element requests that name elements by build
numbers. The adapter sends none of them, so a version 6 session has no element
features. [Version 7](./mokly-frame-probe-wire-v7.md) defines the element
messages.

## List Parts

`boundaries`, `element-boundaries`, and the version 7 `element-layers` accept
the field `more`, whose only
value is `true`. A list whose reply fits one message comes as one reply
without `more`. A list whose reply passes the 262,144-byte
[message cap of version 3](./mokly-frame-probe-wire.md#wire-protocol-v3)
comes in parts. Each part is one message within the message cap. The parts of
one list come from one state of the document.

Every part carries the `requestId` of its request. Each part except the last
carries `more: true`, and the last part has no `more`. The parts come in the
order of the list. Each part holds at least one entry of its list.

An instance boundary can continue in the next part. That part then starts
with a boundary of the same key, which holds the next ranges of that key. A
range and an element boundary never split. Each holds at most 64 boxes, and
64 boxes always fit one message.

## Joined List

The host joins the parts in order. A boundary that continues in the next part
joins with the first boundary of that part, and the joined boundary holds the
ranges of both in order. The joined list meets every rule that one reply of
its type meets. A part that breaks these rules, or a joined list that breaks a
rule of its type, fails the request with `invalid-message`.

A request stays pending until its last part comes. It counts among the 16
pending requests until then. The reply limit of five seconds runs from the
request to its last part. `postMessageAdapter` therefore returns every list
within the bounds of the wire, as `sameOriginAdapter` does.

Decision: a list that passes the message cap comes in parts, so both adapters
return the same lists. A larger message size was rejected, because the host
would parse a forged message of more than a megabyte before it knows its type.
A lower fixed total was rejected, because it refuses lists that Serve and the
static build inspect today. A byte rule was rejected, because one list could
pass at one zoom and fail at another.

Decision: one optional field, and whole ranges and element boundaries in each
part, because the usual reply stays as it is and the probe needs the fewest
bytes. Parts of one JSON text were rejected, because the host would then parse
JSON from inside a string.

## Related Docs

- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probe wire protocol v7](./mokly-frame-probe-wire-v7.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame elements](./mokly-frame-elements.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe](./mokly-frame-probe.md)
