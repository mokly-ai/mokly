# Frame Link Navigation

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
consumer hrefs or labels. Only an [external link](#external-links) carries a
URL. The host revalidates the
destination against its catalogue and owns the navigation action; the frame
probe never reads or changes `window.top` or `parent.location`. Cross-origin
hosts grant `allow-same-origin allow-scripts` only under that explicit
contract; default local Browse and all comparison snapshot restrictions apply.

## External Links

An external link is an unmarked `<a>` or `<area>` of the immediate frame
document whose resolved `href` is an absolute `http` or `https` URL on another
origin than that document. A primary, modified, or middle activation of an
external link opens its URL in a new browser tab. The frame keeps its document.
A download link and an Alt activation stay frame-owned.

- Host-owned parent code opens the tab with `noopener`. The frame never gains
  popup or top-navigation permission.
- The link's `target` does not change the result, so `_self`, `_top`,
  `_blank`, and named targets all open a new tab.
- Links in nested frames, same-origin links, and links of other schemes, such
  as `mailto:`, stay frame-owned.
- Both adapters report the activation as an `external-link` frame event with
  the normalized URL, at most 2,048 characters. `postMessageAdapter` drops a
  URL on the frame origin and reports `invalid-message`.
- An external link stays frame-owned while the mount has no listener, and on
  a page whose probe speaks wire version 5 or 4.

Decision: the host opens external links in a new tab, not in the frame,
because most sites refuse to load in a frame and the reader then sees a
broken preview. Decision: the host opens the tab, not the frame with
`allow-popups`, because that permission would let every consumer page open
tabs.
