# Cross-Origin Frame Adapter

Status: The key list is not implemented yet; the keyboard shortcuts change (branch `calummoore/key-commands-shortcuts-anal`) builds it in its Milestone 4. A newer clear that replaces a waiting clear can still go out after an `inspect` call that came later, until the state channel order item (`plans/follow-ups/state-channel-no-message-step-order.md`) keeps the place of the replaced call.

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md).
It defines how `postMessageAdapter` mounts a frame on a separate origin, and
how it sends the state changes of a mount.

## Mount And Wire

`postMessageAdapter` mounts a frame on a separate origin. The
[frame probe handshake and wire protocol](./mokly-frame-probe-wire.md) define
its mount, its handshake with the frame probe, its wire protocol, and its
[handling of earlier versions](./mokly-frame-probe-wire.md#earlier-probes). The
[frame probe contract](./mokly-frame-probe.md) defines the frame probe script
that the static build injects.

## State Channel

The state channel of a mount holds five kinds of state: the instance
highlight, the element pick, the subscription, the
[Inspect state](./mokly-frame-inspect-state.md), and the
[key list](./mokly-frame-canvas-input.md#keys). `highlight`, `pickElements`,
`inspect`, `updateUsage`, `canvasScroll`, `canvasKeys`, and each listener
change send their state changes through the channel. `sameOriginAdapter` applies each state
change at once, so it has no channel.

The channel sends at most one request of each kind at a time. While a request
of a kind is out, a later call of that kind waits. A call that a newer call of
the same kind replaces before its request goes out resolves at once, with no
request. When the reply comes, the channel sends the newest waiting state of
that kind, also when it equals the state of that reply.

Each call whose request goes out settles with the reply to that request. The
frame applies the state of a request before it replies with `ack`. So such a
call resolves only after the frame applies its state.

A state request waits for a free slot under the
[limit of pending requests](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake),
so a state change never rejects with `limit`. States that wait for a slot go
out in the order of their calls. While the mount has no listener, a
`canvasScroll` call sends no request and resolves at once. A `canvasKeys` call
on a session of version 8 or earlier sends no request and resolves at once,
because such a probe has no key list. A subscription
request carries the newest event set when it goes out. That set follows the
newest listeners, usage, and `canvasScroll` choice. When the mount is disposed
or times out, each waiting call rejects with `disposed` or `timeout`, as the
pending requests do.

Decision: one request of each kind and the newest state, because a burst then
sends at most two requests of a kind, and every clear reaches the frame.
Reserved slots were rejected, because they reject reads earlier. Slots above
16 were rejected, because they change the wire's limit.

Decision: a replaced call resolves, because the newer call carries the newest
state and gets the outcome. A replaced call does not reject, because a
rejection would report an error for a valid call.

A usage update sends its stop, its highlight, and its subscription in that
order. The stop ends the element pick, and the highlight sets the instance
highlight `off`. The order holds also while the stop waits for the reply to a
pick request. A newer call that replaces one of these waiting calls takes over
its place. So such a newer call can go out before older calls of other kinds
that wait for a slot. This is an exception to the call order of the slots.

Decision by Cal on 2026-12-04: a newer call takes over the place of the call
of a usage update that it replaces, because the frame then gets the update in
its own order, whichever call a newer call replaces. Dropping the order across
kinds was rejected, because the highlight and the subscription could then
reach the frame before the stop. A wire message for a usage update was
rejected, because `updateUsage` stays a host-side method, and such a message
adds probe bytes.

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame usage](./mokly-frame-usage.md)
- [Frame elements](./mokly-frame-elements.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
