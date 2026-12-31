# Frame Canvas Input

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md).

## Events And Adapters

A host sets `canvasInput: true` for each mount whose canvas needs these
events. Decision: the host opts in for each mount, not always, because a
non-passive wheel listener can delay scrolling, and a host without a canvas
keeps the browser's own zoom.

```ts
type CanvasInputEvent =
  | {
      type: "canvas-wheel";
      deltaY: number;
      deltaMode: 0 | 1 | 2;
      x: number;
      y: number;
    }
  | { type: "canvas-pinch"; scale: number; x: number; y: number }
  | {
      type: "canvas-scroll";
      deltaX: number;
      deltaY: number;
      deltaMode: 0 | 1 | 2;
    }
  | { type: "canvas-press" }
  | {
      type: "canvas-pointer";
      x: number | null;
      y: number | null;
      scrollX: number;
      scrollY: number;
    }
  | {
      type: "canvas-key";
      key: string;
      code: string;
      shift: boolean;
      mod: "ctrl" | "meta" | null;
      repeat: boolean;
    }
  | { type: "canvas-focus"; visible: boolean }
  | { type: "canvas-blur" };
```

Both built-in adapters forward the same events while a listener is subscribed.
The events need no instance usage. The cross-origin adapter forwards them
through the [wire protocol](./mokly-frame-probe-wire-v6.md).
Decision: forward the input, not a zoom value, because the canvas owns its
zoom, its limits and its speed.

The [pointer and focus rules](./mokly-frame-canvas-pointer-focus.md) give
the reports of the document's state: `canvas-pointer`, `canvas-focus` and
`canvas-blur`.

`FrameMount.canvasScroll: true` asks a mount with `canvasInput` to forward
`canvas-scroll` from the start. `MountedFrame.canvasScroll(forward)` turns the
forwarding on or off for a mounted frame. In `postMessageAdapter`, a call
settles under the rules of its
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel).
Without `canvasInput`, both are ignored. A mount of a version 4 probe never
forwards `canvas-scroll`, and its `canvasScroll` resolves without a change.
Decision: the host turns the scroll forwarding on and off, not the frame
itself, because only the host knows which frame is active.

The frame holds no wheel or gesture listener while the subscription names
none of `canvas-wheel`, `canvas-pinch` and `canvas-scroll`. A wheel or gesture
listener runs while its event is named. Unsubscribing removes that listener and
discards its pending input. Disposal removes the listeners and cancels pending
reports.

## Wheel And Pinch

`canvas-wheel` reports a wheel event with Ctrl or Command held. Most desktop
browsers also send a trackpad pinch as Ctrl with the wheel. A plain wheel
keeps its normal scrolling unless the subscription names `canvas-scroll`, as
[Scroll And Press](#scroll-and-press) says. Each forwarded wheel cancels its
default action.

`deltaY` adds the signed vertical deltas of consecutive wheel events with
the same `deltaMode`. Mode 0 measures pixels, mode 1 measures lines, and mode
2 measures pages. When the mode changes, the earlier batch goes out first.
A batch whose sum is zero sends no event.

`canvas-pinch` reports the WebKit `gesturestart`, `gesturechange` and
`gestureend` events. They cover a trackpad pinch in Safari and a two-finger
pinch on iOS. While subscribed, the frame cancels the default action of each
gesture event. Each wheel or gesture continues to propagate.

WebKit's scale is cumulative from the start of the gesture. A gesture start
sets the baseline to its own scale. Each later event contributes its scale
divided by the preceding scale. The report's `scale` is the product of
those factors since the last report. A factor of exactly 1 sends no event.

Both reports carry `x` and `y` from the `clientX` and `clientY` of the last
input event in the batch. The coordinates are CSS pixels from the top left
of the frame's visible content viewport before host scaling. This matches
the coordinate space of instance boundary boxes. Decision: viewport
coordinates, not document coordinates, because the host cannot read a
cross-origin frame's scroll position. It maps a viewport point as it maps a
box.

The frame sends at most one wheel and one pinch report per animation frame,
with no cap per second. Decision: no cap per second, unlike the hover and the
pointer reports, because the canvas moves with these reports. A cap of 60 per
second skipped the reports of every other frame on a 120 Hz display and of
some frames at 60 Hz, so the canvas stalled and then jumped.

## Scroll By

`MountedFrame.scrollBy(deltaY)` scrolls the document's own viewport down by
`deltaY` CSS pixels, or up for a negative value, at once and without a smooth
scroll. The browser clamps it at either end. It needs no `canvasInput` and no
usage. In `postMessageAdapter`, it resolves when the message is sent, and a
session before version 9 has no `scrollBy`. Decision: the wheel around a
[fixed document](./mokly-shell-canvas-stage.md#fixed-document) needs it, because
only the frame can scroll its document across origins.

## Scroll And Press

While the subscription names `canvas-scroll`, the frame cancels each wheel
without Ctrl or Command and reports it as `canvas-scroll`. The frame also stops
the propagation of that wheel, so the page's own wheel listeners do not hear
it, except as the [input listeners](#input-listeners) say. Decision: an
inactive frame hides the wheel from its document, not only its scroll, because
a map or a carousel in the page would otherwise move while the canvas pans.

`deltaX` and `deltaY` add the signed deltas of consecutive wheel events with
the same `deltaMode`, as `canvas-wheel` does. When the mode changes, the
earlier batch goes out first. A batch whose two sums are zero sends no event.
A wheel with Shift held and a horizontal delta of zero counts its vertical
delta as horizontal, as the canvas's own wheel does. The frame sends at most
one scroll report per animation frame, with no cap per second, for the reason
that [Wheel And Pinch](#wheel-and-pinch) gives.

`canvas-press` reports each `pointerdown` in the document of the primary
button, or of any touch or pen contact. The frame hears it before every
listener of the document, under the [input listeners](#input-listeners), and
sends it immediately. Sending the report changes neither the press's default
action nor its propagation. The frame sends no press while the subscription
does not name `canvas-press`.

While the [Inspect state](./mokly-frame-inspect-state.md#presses-and-clicks)
is on, the frame stops the default action and the propagation of each
unmodified primary press. The press still reaches the canvas as
`canvas-press` where the subscription names it. While the state is off, and
on a mount without `inspect`, the press keeps its default action and its
propagation.

### Input Listeners

The frame listens for the press, the click, and the wheel on its `window`, in
the capture phase. A frame on a separate origin adds its press and click
listeners at the
[handshake](./mokly-frame-probe-wire.md#cross-origin-mount-and-handshake). A
same-origin mount adds them when its readiness installs inspection over its
[authenticated document](./mokly-frame-adapter-same-origin.md#document-authentication).
The wheel listener runs while the subscription names `canvas-wheel` or
`canvas-scroll`, as [Events And Adapters](#events-and-adapters) says. Each stop
of the propagation of such an input is the immediate stop, so no later
listener hears it, also on `window`.

So a listener of the page hears such an input before the frame only when it is
a capture listener on `window` that the page added before the frame began to
listen for that input. Such a listener keeps the frame from hearing the input
only when it stops the immediate propagation. The frame then neither stops
nor reports that input. Consumer scripts stay disabled in a same-origin
document, under its
[sandbox rule](./mokly-frame-adapter-same-origin.md#sandbox-and-viewer-owned-documents),
so no listener of its page comes first.

Decision by Cal on 2026-12-04: the frame listens on `window` in the capture
phase, from the handshake on, and stops these inputs with the immediate stop,
because the wheel rule and the press rule then hold for every listener of the
document, with no wire change. Listeners on the document, with their limits
stated on the pages, were rejected, because each gap would stay. A probe that
starts first in the page's head and listens before the handshake was rejected,
because it breaks the rule that the probe is inert before the handshake, and a
page that was built earlier keeps its order until it is built again.

A page that an earlier release built keeps the input rules of its release, under
the [earlier probe rules](./mokly-frame-probe-wire-earlier.md#pages-of-earlier-releases).

## Keys

`FrameMount.canvasKeys` lists the keys that a mount with `canvasInput`
forwards, each a [key name](./mokly-shell-keys.md#key-names).
`MountedFrame.canvasKeys(keys)` replaces the list of a mounted frame. In
`postMessageAdapter`, a call settles under the rules of its
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel).
Without `canvasInput`, both are ignored. A cross-origin session needs
[wire version 10](./mokly-frame-probe-wire-v10.md#key-list) to apply the list in the probe.

The default list holds `+`, `=`, `-`, `Shift+0`, `Shift+1`, `Escape`, `/`
and `Mod+k`. An empty list forwards no key. The adapter keeps the first valid name of each key. Its host can change the list with the [off switch](./mokly-shell-keys.md#off-switch).

`canvas-key` reports the matching keydown fields at once, including repeats.
It uses the shared [key matching](./mokly-shell-keys.md#key-matching) rules.
An unmodified digit name also matches that typed digit with Shift.

A keydown during the composition of an input method does not qualify. A
keydown in a text field, under the
[text-field rule](./mokly-shell-keys.md#text-fields), does not qualify, also
for `Mod+k`, `F6`, `Shift+F6` and `Ctrl+Shift+?`. Decision: no key qualifies
in a text field of the page, not the keys that act in a text field of the
shell, because the frame cannot tell whether the page binds them in its own
fields.

The target is the first node of the event's composed path, or the event
target if the path is empty. Enter and Space stay with an activation control
under the [text-field and activation rules](./mokly-shell-keys.md#text-fields).

The zoom keys, `+`, `=`, `-`, `Shift+0` and `Shift+1`, qualify as the frame
hears them. Every other key also needs the document to leave the keydown
unhandled: no listener in the document cancels it or stops its propagation
before it reaches the frame's window. Decision: these keys wait for the
document's own handling, not precede it, because a page's own dialog, menu or
command palette can use the same keys. While a highlight or a pick is active
in the frame, Escape ends it under the
[pick rule](./mokly-frame-adapter.md#public-interface), and the frame sends
no `canvas-key` for it.

A forwarded zoom key, Escape or repeat keeps its default action. Every other
forwarded key cancels it, such as the browser's find bar for `/`. Decision: a
repeat keeps it, because the frame cannot tell whether the host runs it again.
Without a `canvas-key` subscription, the frame forwards and cancels no key.

The viewer treats a forwarded key from any canvas frame as the same key
pressed in the shell, under the
[canvas frames](./mokly-shell-keys.md#canvas-frames) rules of the shell keys.
A session of version 9 or earlier uses the
[earlier keys](./mokly-frame-probe-wire-earlier.md#earlier-keys), also on a newer probe.

The viewer treats a forwarded `escape` or `search` from any canvas frame as the
same key pressed in the shell, under the
[canvas selection](./mokly-viewer-selection-canvas.md#clicks-by-tab) and the
[search keys](./mokly-shell-design-search.md#search-keys).

## Related Docs

- [Viewer frame adapter](./mokly-frame-adapter.md)
- [Frame probe handshake and wire protocol](./mokly-frame-probe-wire.md)
- [Frame probe wire protocol v6](./mokly-frame-probe-wire-v6.md)
- [Frame probe wire protocol v10](./mokly-frame-probe-wire-v10.md)
- [Shell keys](./mokly-shell-keys.md)
- [Frame canvas pointer and focus](./mokly-frame-canvas-pointer-focus.md)
- [Frame Inspect state](./mokly-frame-inspect-state.md)
- [Canvas pan, zoom and fit](./mokly-shell-canvas-stage.md#pan-zoom-and-fit)
