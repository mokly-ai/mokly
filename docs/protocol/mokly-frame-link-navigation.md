# Frame Link Navigation

Status: The Inspect state rule of Forwarded Activations is not built. [Milestone 20 of the element inspection plan](../../plans/element-inspection.md#milestone-20-the-frames-inspect-state) adds it.

This continues the [navigation contract](./mokly-navigation.md).

`sameOriginAdapter` preserves this behavior. The viewer package exposes the
same boundary. Public markup and adapter mounts apply the same logical fragment
scope: standalone views receive the fragment; flows apply it only to step zero,
including across scheme and viewport changes. Every adapter keeps the logical
target parsing, marker validation, modifier/target classification, canonical
routes and safe degradation of the navigation contract. No adapter gains
nested-frame access. The optional `postMessageAdapter` requires a separate,
nonopaque frame origin and the
[frame probe handshake](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake).
It carries bounded logical paths/fragments and activation/target states, never
consumer hrefs, labels or arbitrary navigation URLs. The host revalidates the
destination against its catalogue and owns the navigation action; the frame
probe never reads or changes `window.top` or `parent.location`. Cross-origin
hosts grant `allow-same-origin allow-scripts` only under that explicit
contract; default local Browse and all comparison snapshot restrictions apply.

## Forwarded Activations

A frame has a receiver while its mount has a listener, from `onEvent` or from
`subscribe`. While it has a receiver, a frame forwards each valid marked
activation that no frame rule takes. It stops the default action of that
activation, and it sends `navigation` with the activation and target states.
The host then acts on that `navigation` under the
[navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).

A frame sends no `navigation` for an activation that one of these frame rules
takes:

- the frame mode, under the [adapter contract](./mokly-frame-adapter.md#public-interface)
- an [element pick](./mokly-frame-elements.md#element-pick)
- the [Inspect state](./mokly-frame-inspect-state.md#presses-and-clicks)

Without a receiver, a frame forwards no activation. A marked link that no
frame rule takes then stays frame-owned under the
[navigation contract](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).
