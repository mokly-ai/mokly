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
hosts use the [cross-origin sandbox](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake).
Default local Browse and all comparison snapshot restrictions apply.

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

## Marked Link Activation

Mokly owns the activation of a marked catalogue link. A page's own click
handler cannot cancel it, so a page that calls `preventDefault()` on that click
still navigates the shell. A new or named browsing context for a marked link
opens only while the reader's last action on the page is within the browser's
user activation window, under the same rule as an
[external link](#external-links).

Decision: Mokly owns a marked link's activation, not the page, because the
author marks the link for Mokly navigation on purpose. Decision: a marked
link's new tab needs a recent reader action, because a script in a scripted
frame can send a navigation message without a click.

## External Links

An external link is an unmarked `<a>` or `<area>` of the immediate frame
document whose resolved `href` is an absolute `http` or `https` URL on another
origin than that document. A primary, modified, or middle activation of an
external link opens its URL in a new browser tab. The frame keeps its document.
A download link, an Alt activation, and a click that page script dispatches
stay frame-owned.

- Host-owned parent code opens the tab with `noopener` and `noreferrer`. The
  site gets no referrer, like any request from a Mokly Cloud publication. The
  frame never gains popup or top-navigation permission.
- The link's `target` does not change the result, so `_self`, `_top`,
  `_blank`, and named targets all open a new tab.
- Links in nested frames, same-origin links, and links of other schemes, such
  as `mailto:`, stay frame-owned.
- Both adapters report the activation as an `external-link` frame event with
  the normalized URL, at most 2,048 characters. `postMessageAdapter` drops a
  URL on the frame origin and reports `invalid-message`.
- An external link stays frame-owned while the mount has no listener, and on
  a page whose probe speaks wire version 5 or 4.
- A frame rule of [Forwarded Activations](#forwarded-activations) that takes
  an activation, such as an element pick, also takes an external link, so no
  tab opens.
- The viewer opens the tab only while the reader's last action on the page is
  within the browser's user activation window. A click inside a frame counts.
  A browser that does not report user activation leaves the choice to its
  popup blocker.

Decision: the host opens external links in a new tab, not in the frame,
because most sites refuse to load in a frame and the reader then sees a
broken preview. Decision: the host opens the tab, not the frame with
`allow-popups`, because the host checks each URL and always sets `noopener`.

Decision: a page whose scripts run, as in Mokly Cloud, can open one tab per
reader action to a URL that it chooses. Its scripts can read the session nonce
and send an `external-link` message, and a page can draw a page-sized real
link with the same effect. The viewer limits each tab to a recent reader
action, not to a confirmed click on that link, because no code in the frame
can prove which link the reader chose, and a confirmation step would add an
action to every external link.
