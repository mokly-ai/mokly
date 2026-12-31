# Frame Probe Handshake And Wire Protocol

Status: The live sandbox and version 11 wait for Milestone 5 of the live screens plan (`plans/live-screens.md#milestone-5-frame-probe-and-adapter`).

This continues the [viewer frame adapter contract](./mokly-frame-adapter.md).
It defines how `postMessageAdapter` mounts a frame on a separate origin and
exchanges messages with the [frame probe](./mokly-frame-probe.md), whose contract
defines its script delivery, inert metadata, presentation, and size budget.

## Cross-Origin Mount And Handshake

`frameOrigin` is required: a canonical serialized HTTP(S) origin with no path,
query, fragment, userinfo, or opaque `"null"` value. It must differ from the
app origin and equal the view URL's origin. The app origin is the host
origin. It is a serialized origin of any scheme with an authority, such as
an application shell's own scheme. An opaque `"null"` origin and a `file:`
origin are not host origins. Decision: a host on its own scheme mounts
frames, because a desktop shell serves the viewer from such an origin; an
HTTP(S)-only host rule was rejected, because it blocked every frame there. Reject `file:`, `data:`, `srcdoc`,
opaque frames and redirects to another origin. Set exactly `sandbox="allow-same-origin allow-scripts"`,
or for the frame of a [live view](./mokly-live-screens-frame.md#the-adapter) exactly `sandbox="allow-same-origin allow-scripts allow-forms"`;
grant no popups, downloads or top-navigation token. The frame must be hosted on a separate origin from
the app. `allow-scripts` enables document scripts as a browser capability; it cannot selectively
authorize only Mokly's script. The local adapter never adopts this policy. Content hosting/isolation
remains the host's responsibility.

On each mount, generate 128 random bits using `crypto.getRandomValues` and
encode them as 32 lowercase hex characters. Set one `mokly-host` query parameter
to the app's exact serialized origin, using URL query encoding; preserve the
view's validated hash and other approved parameters. The frame probe requires
exactly one valid host-origin parameter distinct from its own origin.
The static host must ignore queries for file lookup. Never derive trust from
`document.referrer`, a message-supplied origin, or a wildcard.

After load, the adapter sends `hello` to the exact `frameOrigin`. The frame
probe accepts it only from `event.source === window.parent` and
`event.origin === expectedHostOrigin`; it pins the first accepted nonce for that
document and replies `ready` to that exact origin, again at each later hello of
that nonce, such as after a [cached return](./mokly-frame-mount-lifecycle.md#kept-host-pages).
Another nonce cannot replace the session. The adapter
accepts replies only when `event.source === frame.contentWindow`,
`event.origin === frameOrigin`, and channel, version and nonce match its active
mount. Both sides use exact `targetOrigin` for every `postMessage`, never `"*"`.
No `window.top` or `parent.location` reads/writes occur. The frame probe is
inert without handshake: no navigation interception, geometry collection or
outgoing messages. Only its bounded handshake listener exists before
activation.

The load of the document has no time limit. Ready must arrive within five
seconds after hello, and each reply within five seconds after its request.
A timeout disposes the session without retries.
Disposal, or a page that the browser drops, clears all work; a fresh mount uses
a new nonce and a document that no earlier nonce reached, under the
[opening rules](./mokly-frame-mount-lifecycle.md#opening).
At most 16 requests are pending. While 16 wait, a state request of the
[state channel](./mokly-frame-adapter-cross-origin.md#state-channel) waits for
the next reply that frees a slot, and it takes that slot before any other
request. Every other request rejects with `limit` while 16 wait.

## Wire Protocol v3

Every message is a JSON string of at most 262,144 UTF-8 bytes; reject nonstrings
or oversized strings before JSON parsing. The exact envelope is
`{ channel: "mokly-frame-probe", version: 3, nonce, type, ...fields }`.
All objects must be plain JSON objects with exactly the fields for their
discriminant; reject unknown keys recursively, unsupported versions/types,
duplicates in key/range arrays, invalid numbers and broken references. Do not
coerce strings to numbers or accept DOM nodes, transferable ports or binary data.

All types/fields follow; `H` is the host adapter, `F` the immediate frame probe.

| Type         | Direction | Additional fields                                                                                         |
| ------------ | --------- | --------------------------------------------------------------------------------------------------------- |
| `hello`      | H → F     | none                                                                                                      |
| `ready`      | F → H     | none                                                                                                      |
| `list`       | H → F     | `requestId`                                                                                               |
| `boundaries` | F → H     | `requestId`, `boundaries: InstanceBoundary[]`                                                             |
| `highlight`  | H → F     | `requestId`, `keys: string[]`, `mode: "off" \| "highlight" \| "pick"`                                     |
| `scroll-to`  | H → F     | `requestId`, `key`                                                                                        |
| `subscribe`  | H → F     | `requestId`, `events: ("hover" \| "click" \| "navigation" \| "pick-end" \| "geometry")[]`                 |
| `ack`        | F → H     | `requestId`                                                                                               |
| `hover`      | F → H     | `key: string \| null`, `boxes: Box[]`                                                                     |
| `click`      | F → H     | `key`, `boxes: Box[]`                                                                                     |
| `navigation` | F → H     | `navigation: FrameNavigation`                                                                             |
| `pick-end`   | F → H     | `reason: "escape"`                                                                                        |
| `geometry`   | F → H     | none                                                                                                      |
| `error`      | F → H     | `requestId: number \| null`, `code: "unavailable" \| "invalid-boundary" \| "limit" \| "missing-instance"` |
| `dispose`    | H → F     | none                                                                                                      |

`list` returns boundaries; highlight/scroll-to/subscribe return ack or error.
Subscribe replaces the event set; empty unsubscribes. Event messages require
an active subscription. Request ids are strictly increasing positive safe
integers within a mount; replies must match the outstanding request and expected
response type. Ignore wrong-origin/source/nonce and malformed messages without
reply. An authenticated invalid response fails its host operation; frame probe
errors describe only valid requests it could not fulfill. No free-form errors
cross the frame boundary.

Keys must match `/^[a-f0-9]{64}$/`; range ids match `/^r-[0-9]+$/`, at most 16
characters. Maximum per mount/list: 1,024 instance keys, 4,096 ranges and 8,192
boxes, with at most 64 boxes per range or pointer event. Coordinates are finite
numbers in `[-1000000, 1000000]`; width/height in `[0, 1000000]`. Boundaries sort
by key and their ranges by recorded DOM order. Empty highlight keys select no
regions; off requires an empty list. Every requested/returned key and range must
belong to that mount's validated usage. Never silently truncate lists or boxes;
limit overflow reports unavailable inspection via `limit`, leaving content usable.

Navigation paths follow the [path grammar](./mokly-paths.md), at most 256 ASCII
characters; wire fragments match `/^[A-Za-z][A-Za-z0-9_:.-]*$/`, at most 256
characters. Named targets use the [target grammar](./mokly-navigation.md#link-targets) and the same limit;
all other target objects contain only `kind`. Navigation contains no URL, href,
label or HTML. The frame probe classifies only authenticated immediate
native-link activations; the host revalidates paths against its catalogue and
resolves URLs. Primary versus modified/middle activation follows the
[enhanced navigation rules](./mokly-navigation.md#enhanced-navigation-and-safe-degradation).
The host owns navigation/new-context actions, using `noopener`; the frame probe
never navigates a top window. Ordinary unmarked and download links stay
frame-owned. External links follow [version 6](#wire-protocol-v6). Asynchronous popup restrictions fail safely without granting the
frame popup permission. Cross-origin inspection is not permission to inspect
nested documents or trust arbitrary messages from consumer scripts.

`hover` and `click` name instances under the hover rule of the
[selection contract](./mokly-viewer-selection.md#selection-events-and-imperative-use),
for the keys and the mode of the latest `highlight`.
Hover/geometry updates coalesce to one of each per animation frame, at most
60 of each per second; pointer exit reports `key: null, boxes: []`. Re-measure
after geometry events. `hover` and `click` use the result of the last
measurement, its boxes or its error, until the next geometry event, `list`, or
`highlight`. So a style change that raises no geometry event keeps the earlier
result. Decision: reuse, not a new measurement for each pointer frame, because
one measurement of a page with many instances can take longer than a frame.

Inspection data contains keys and boxes only, plus range
ids and the bounded control/navigation metadata above: never consumer text,
HTML, prop values, source paths, selectors, or arbitrary attributes. The
element layers of version 7 add the tags, the `id` and `class` values, and the
text digests of the
[frame elements trust rule](./mokly-frame-elements.md#trust-rule). Labels come
from the catalogue in the host, not DOM text. Host validation rejects unknown
keys even after a valid handshake; the nonce binds a mount, not content honesty.
The viewer uses the same `geometry` notification and `list` response to redraw
the highlight mask and the package labels and to refresh host marker placement.

## Wire Protocol v4

Version 4 keeps every rule of [version 3](#wire-protocol-v3), and its
`subscribe` request accepts five more event names. It adds requests for the
box model of an instance and the content box of a document. Its envelope
carries `version: 4`. [Version 5](#wire-protocol-v5) keeps these messages.

| Type              | Direction | Additional fields                                                             |
| ----------------- | --------- | ----------------------------------------------------------------------------- |
| `measure`         | H → F     | `requestId`, `key`                                                            |
| `box-model`       | F → H     | `requestId`, `boxModel: InstanceBoxModel \| null`                             |
| `measure-content` | H → F     | `requestId`                                                                   |
| `content-box`     | F → H     | `requestId`, `contentBox: Box \| null`                                        |
| `canvas-wheel`    | F → H     | `deltaY: number`, `deltaMode: 0 \| 1 \| 2`, `x: number`, `y: number`          |
| `canvas-pinch`    | F → H     | `scale: number`, `x: number`, `y: number`                                     |
| `canvas-key`      | F → H     | `key: "zoom-in" \| "zoom-out" \| "zoom-100" \| "fit" \| "escape" \| "search"` |
| `canvas-focus`    | F → H     | `visible: boolean`                                                            |
| `canvas-blur`     | F → H     | none                                                                          |

`measure` returns `box-model` or `error`. `InstanceBoxModel` has exactly the
fields `box`, `border` and `padding`. `border` and `padding` each have exactly
the fields `top`, `right`, `bottom` and `left`. `box` follows the box bounds of
version 3, and each side is a finite number from 0 to 1,000,000. A null
`boxModel` means that the instance has no box model. The
[box model rules](./mokly-frame-box-model.md) define every value. A key
outside the mount's validated usage gets `error` with `missing-instance`, and a
measurement outside the bounds gets `error` with `limit`. The reply carries
numbers only. The host measures again after a `geometry` event, as it lists
boundaries again.

`measure-content` returns `content-box` or `error`. `contentBox` holds null or
one box within the version 3 bounds. The
[content box rules](./mokly-frame-content-box.md) define the measurement. The
probe answers even if its published map is missing or reports an error. An
out-of-bounds measurement returns `error` with `limit`.

`subscribe.events` also accepts `canvas-wheel`, `canvas-pinch`, `canvas-key`,
`canvas-focus` and `canvas-blur`. The list holds at most ten unique names.
Until the subscription names `canvas-wheel` or `canvas-pinch`, the probe holds
no wheel or gesture listener. The probe uses the
[canvas input rules](./mokly-frame-canvas-input.md) to report input and focus.

`deltaY`, `x` and `y` are finite numbers in `[-1000000, 1000000]`. `scale` is
a finite number greater than 0 and at most 1,000,000. `deltaMode`, `key` and
`visible` accept only the values in the table. The host ignores a canvas event
with an invalid value or an extra field, as it ignores other malformed event
messages.

The probe sends at most one wheel, one pinch, and one focus or blur message per
animation frame. It sends at most 60 wheel messages, 60 pinch messages, and
60 focus or blur messages combined per second. It sends key events immediately.

## Wire Protocol v5

Version 5 keeps every rule of [version 4](#wire-protocol-v4). Its envelope
carries `version: 5`. Its `subscribe` request accepts two more event names,
`canvas-scroll` and `canvas-press`, and its list holds at most 12 unique
names.

| Type            | Direction | Additional fields                                            |
| --------------- | --------- | ------------------------------------------------------------ |
| `canvas-scroll` | F → H     | `deltaX: number`, `deltaY: number`, `deltaMode: 0 \| 1 \| 2` |
| `canvas-press`  | F → H     | none                                                         |

`deltaX` and `deltaY` are finite numbers in `[-1000000, 1000000]`. The probe
reports both events under the
[canvas input rules](./mokly-frame-canvas-input.md#scroll-and-press). It sends
at most one scroll message per animation frame, with no cap per second. It
sends a press message immediately.

## Wire Protocol v6

Version 6 keeps the messages and rules of [version 5](#wire-protocol-v5). The
[frame probe wire protocol v6](./mokly-frame-probe-wire-v6.md) defines what it
adds.

## Wire Protocol v7

Version 7 keeps the messages and rules of [version 6](#wire-protocol-v6),
except its element messages. The
[frame probe wire protocol v7](./mokly-frame-probe-wire-v7.md) defines the
element layers, the element messages, and the `layers` event.

## Wire Protocol v9 To v11

[Version 9](./mokly-frame-probe-wire-v9.md) adds `scroll-by` to
[version 8](./mokly-frame-probe-wire-v8.md). [Version 10](./mokly-frame-probe-wire-v10.md) adds the key list,
the keydown report, and the sessions of [earlier viewers](./mokly-frame-probe-wire-v10.md#earlier-viewers).
[Version 11](./mokly-frame-probe-wire-v11.md) adds the start of a live screen.

## Earlier Probes

The [frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
page defines how the adapter runs a probe of an earlier wire version, and which
probe rules a page of an earlier release keeps.

## Related Docs

- Frame probe wire protocol [v6](./mokly-frame-probe-wire-v6.md), [v7](./mokly-frame-probe-wire-v7.md),
  [v8](./mokly-frame-probe-wire-v8.md), [v9](./mokly-frame-probe-wire-v9.md),
  [v10](./mokly-frame-probe-wire-v10.md), and [v11](./mokly-frame-probe-wire-v11.md)
- [Live screen frames](./mokly-live-screens-frame.md)
- [Frame probes of earlier releases](./mokly-frame-probe-wire-earlier.md)
- [Frame package](./mokly-frame-package.md)
- [Frame link navigation](./mokly-frame-link-navigation.md)
