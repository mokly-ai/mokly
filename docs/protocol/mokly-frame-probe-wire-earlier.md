# Frame Probes Of Earlier Releases

Status: The version 11 `hello` and its sessions wait for Milestone 5 of the live screens plan (`plans/live-screens.md#milestone-5-frame-probe-and-adapter`).

This continues the [frame probe handshake and wire protocol](./mokly-frame-probe-wire.md).
It defines how the adapter runs a probe that speaks an earlier wire version,
and which probe rules a page of an earlier release keeps.

## Session Version

After the first load of a mount, the adapter sends `hello` for versions 11,
10, 9, 8, 7, 6, 5, 4, and 3 in that order, followed by the version 3 `dispose`. All use the
same nonce. A probe ignores messages of another version. Only a `ready` with
the mount's nonce, from the exact frame and origin, counts.

- A version 11 `ready` starts a session with every message, the
  [live start](./mokly-frame-probe-wire-v11.md#live-start) included.
- A version 10 `ready` starts a session with every message of version 10 and
  no live start, so its frame stays static. Its
  [key list](./mokly-frame-probe-wire-v10.md#key-list) sets which keydowns it reports.
- A version 9 `ready` starts a session with element inspection, the pointer
  report and [`scroll-by`](./mokly-frame-probe-wire-v9.md#scroll-by). It uses the
  [earlier keys](#earlier-keys), also when a version 10 probe answers its `hello`.
- A version 8 `ready` starts a session with element inspection and the
  [pointer report](./mokly-frame-probe-wire-v8.md#pointer), without `scrollBy`. It uses the
  earlier keys in the same way.
- A version 7 `ready` starts a session with element inspection.
- A version 6 `ready` starts a version 6 session with the Inspect state and
  external links, and without element inspection.
- A version 5 `ready` starts a version 5 session with canvas scroll and press.
  Its subscription omits `external-link`, so the page's external links stay
  frame-owned.
- A version 4 `ready` starts a version 4 session. Its subscription omits
  `canvas-scroll` and `canvas-press`, so the plain wheel scrolls the document.
- A version 3 `ready` rejects the pending mount with `version`. The version 3
  probe has already stopped its work, because the `dispose` follows its
  `hello`.

## Earlier Sessions

Every message after `ready` uses the version of that session. Versions 6, 5,
and 4 keep component inspection and omit the
[element methods](./mokly-frame-elements.md#public-interface). Hover and click
omit `element`. Each click has an instance key. Its subscription omits
`layers`.

A version 6 session keeps the list parts of version 6. In versions 5 and 4,
each list reply is one message under the message cap, and a list whose reply
does not fit rejects with `limit`.

Decision: a version 6 frame offers no element features, because its element
messages name elements by build numbers, which only an element map gives, and
Mokly writes no element maps. Component inspection goes on in such a frame.

The adapter omits the pointer report from subscriptions in versions 7, 6,
5, and 4. Every session before version 9 has no `scrollBy`. A version 4 session
also omits plain-wheel pan. The adapter
rejects a version 3 page and names it as built by an earlier Mokly,
because a version 3 session would lose measurement and canvas input.

## Earlier Keys

Versions 9, 8, 7, 6, 5 and 4 have no key list. The adapter sends them no
`canvas-keys` request, and their probe forwards six fixed `canvas-key`
values. The adapter delivers each value only while the mount's key list
holds a matching name in the table. A probe of these versions sends
`search` for `/` and for ⌘K or Ctrl+K alike. The shell maps both to the
search command, so `/` focuses search even while the off switch is off.
Earlier reports carry no repeat flag. The viewer treats each report as a
press, so a held Escape can act more than once.

| Input                                                 | `key` value | Key name       |
| ----------------------------------------------------- | ----------- | -------------- |
| Shift with code `Digit0`                              | `zoom-100`  | `Shift+0`      |
| Shift with code `Digit1`                              | `fit`       | `Shift+1`      |
| Key `+` or `=`                                        | `zoom-in`   | `+`            |
| Key `-`                                               | `zoom-out`  | `-`            |
| Key `Escape`                                          | `escape`    | `Escape`       |
| Key `/`                                               | `search`    | `Mod+k` or `/` |
| K with exactly one of Ctrl and Command, without Shift | `search`    | `Mod+k` or `/` |

Such a probe checks the Shift and digit combinations first. It forwards no
keydown with Alt held, and no zoom key, Escape or `/` with Ctrl or Command
held. It forwards no keydown whose target is an `input` of any type, a
`select`, a `textarea` or an element whose `isContentEditable` is true. Escape
and the search keys wait for the document's own handling, as the
[canvas input rules](./mokly-frame-canvas-input.md#keys) give. A forwarded
`search` cancels its default action, also on a repeat. So the other
keys of the shell do not act while focus is in such a frame.

The version 10 [matching rules](./mokly-frame-canvas-input.md#keys) apply to
version 10 sessions and same-origin mounts. A version 9 or 8 session keeps the
K rule of its version, also on a version 10 probe.

## Pages Of Earlier Releases

Static builds and catalogues served by React hosts keep the probe from the
CLI that built them. Such a page keeps the probe rules of its release, for
example where its probe listens and how it stops an input. A version 5 probe
listens for the press, the click, and the wheel on its document, in the
capture phase. It stops a forwarded plain wheel with the ordinary stop, so the
page's capture listeners on `window` and on its document can still hear that
wheel. A version 4 probe listens for the click and the zoom wheel on its
document, in the capture phase. Mokly Cloud serves the probe of its own deploy
to stored publications. See
Catalogue Hosting (`docs/protocol/cloud/catalogue-hosting.md#frame-probe`).

## Related Docs

- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probe wire protocol v6](./mokly-frame-probe-wire-v6.md)
- [Frame probe wire protocol v7](./mokly-frame-probe-wire-v7.md)
- [Frame probe wire protocol v9](./mokly-frame-probe-wire-v9.md)
- [Frame probe wire protocol v10](./mokly-frame-probe-wire-v10.md)
- [Frame probe wire protocol v11](./mokly-frame-probe-wire-v11.md)
- [Frame elements](./mokly-frame-elements.md)
- [Frame canvas input](./mokly-frame-canvas-input.md)
- Catalogue hosting (`docs/protocol/cloud/catalogue-hosting.md`)
