# Live Screen Frames

This continues the [live screens contract](./mokly-live-screens.md). It
defines the live nodes of a live document, the module that the probe starts,
the links of a live document, and the adapter interface of a start. The
[frame probe wire protocol v11](./mokly-frame-probe-wire-v11.md) defines the
messages.

## The Live Map

The current document of a live view holds two live nodes in its head:

- `<meta http-equiv="Content-Security-Policy" content="form-action 'none'">`;
- one inert `template[data-mokly-live-map]`, directly before the
  [probe map](./mokly-frame-probe.md#publication-boundary).

The template holds JSON of at most 262,144 UTF-8 bytes, with exactly these
fields:

```ts
interface LiveMap {
  version: 1;
  module: string;
  data: Record<string, unknown>;
}
```

- `version` is the version of the live map. A probe starts each version that
  its release or an earlier release writes, and it refuses every other
  version.
- `module` is a URL with a relative or root-relative path, without a scheme
  or authority. Against the document's URL, not an authored `<base>`, it
  resolves to a file under `/static/mokly-generated/mokly.live/` of the
  document's own origin. The probe refuses every other value.
- `data` is the input of the live runtime. It holds only data that the entry
  details already publish: the entry's path and title, the saved props, the
  view axes, the saved slot content, and the story id, args and globals.
  It names the [link table](#the-link-table) for those view axes. It holds no
  absolute file path, source text, source inventory, or credential.

A view whose live map passes the limit is not a live view, under the
[`live-unavailable` warning](./mokly-live-screens-build.md#the-warning).
Consumer markup that holds `data-mokly-live-map` fails as a reserved frame
probe attribute does. The live nodes leave the child positions of `body`
unchanged. Neither node is a script.

Decision: each live document carries `form-action 'none'` itself, because a
static host or a host program does not always send that header, and the
decision on forms holds for every delivery. A policy in the document adds a
second policy, so it narrows an authored or a host policy and widens none.

The [same document marker](./mokly-entry-details.md#same-document) ignores
the live nodes as it ignores the probe nodes. No comparison snapshot, removed
preview, or render route preview holds live nodes.

## The Live Runtime Module

`module` names an ES module. At an accepted start, the probe imports it once
and calls its export `start`:

```ts
interface LiveStart {
  /** The `data` of the live map. */
  data: Record<string, unknown>;
  /** Reports a failure that ends the live render after `ready`. */
  failed(): void;
}
export function start(input: LiveStart): Promise<void>;
```

- `start` resolves after the runtime replaced the content of `body`, and the
  probe then reports `ready`.
- `start` rejects when the runtime cannot render, and the probe then reports
  `failed`. The runtime puts the static content of `body` back first.
- A failure that ends the live render after `ready` puts the static content of
  `body` back and calls `failed`, and the probe then reports `failed`.
- A module that does not load or has no `start` function gives `failed`.

Decision: the probe imports the runtime only at the start, so a frame that no
host starts runs no live code and requests no live file. A loader script in
each document was rejected, because it runs in every frame with scripts, such
as an Inspect frame of Mokly Cloud. Mokly Cloud serves the probe of its own
deploy to every stored publication. So this interface keeps its shape across
releases, and a change of it raises the map's `version`.

## The Link Table

The runtime reads `data.linkTable` at the accepted start, before it sets up a
story or renders a view. The value is relative to the document URL, not an
authored `<base>`. It names `links.{viewport}.{scheme}.json` in the same
`/static/mokly-generated/mokly.live/` directory as the module. The runtime
accepts only the table for the view's viewport and colour scheme. The names
stay fixed, so adding a link target does not change the live maps.

The runtime asks the browser to revalidate the table. It follows no redirect.
It accepts version 1 of [`LiveLinkTable`](../../packages/mokly/src/generated/sidecar/LiveLinkTable.ts),
with a `routes` map from full catalogue paths to current document routes inside
the generated namespace. The runtime makes each route relative to the current
document. It does not select another viewport or colour scheme. If the table
is missing or invalid, `start` rejects and leaves the static body in place.
The table version is independent of the live map version. The data of each map
is read by the module that the same publication wrote for it, not by the probe.

## The Probe In A Live Document

Before the start, the probe of a live document answers every request as in a
static document. After an accepted start, the session is a live session until
it ends, also after a failure. The
[live session rules](./mokly-frame-probe-wire-v11.md#a-live-session) give each
answer:

- Catalogue links, external links, canvas input, focus, the content box,
  `scroll-by`, and the Inspect state work as in a static session.
- Instance inspection and element inspection answer `unavailable`, because the
  live DOM holds no region markers and no element of the static render.

A host that needs inspection after a start mounts the document again without
a start.

## Links In A Live Document

The live runtime renders each catalogue link as the static build renders the
same link: the same portable `href`, and the same path, fragment, and target.
This holds also for a link that shows only after a state change. A
`MockLink asChild` control becomes the
[one adapted element](./mokly-link-controls.md#adaptation) that the static
build makes of the native root of the child's output. An output with no one
native root, such as a list or an unsupported element after a state change,
fails the static build. The live runtime then keeps that output in one anchor
whose content is inert. The probe reports the activation of such a link as
`navigation`, under the
[navigation rules](./mokly-frame-probe-wire.md#wire-protocol-v3) and their
grammar. A link whose path, fragment, or target fails that grammar keeps its
portable `href`. The probe of a live session takes the identity of a link from
the live runtime, not from the probe map.

The runtime writes `data-mokly-link="path/to/entry#Section"` on the native
link, without the `mock:` scheme. It uses the full catalogue path and omits
`#Section` when there is no fragment. It writes the effective target in
`data-mokly-target`: `_self`, `_parent`, `_top`, `_blank`, or a name from the
target grammar. It can omit `data-mokly-target` for `_self`. It leaves the
portable `href` in place and does not write a `data-mokly-frame-probe-link`
index. The probe uses the same markers if a failure restores the static body.

Decision: the team's code runs in the same document as the probe, so a link
identity there proves no authorship. The host checks each path against its
catalogue, as it does for every navigation, so a false identity can open only
another catalogue entry.

External links follow the
[external link rules](./mokly-frame-link-navigation.md#external-links).

## The Adapter

The [frame adapter interface](./mokly-frame-adapter.md#public-interface) adds
these members:

```ts
interface FrameOpening {
  sandbox:
    | "allow-same-origin allow-scripts"
    | "allow-same-origin allow-scripts allow-forms";
  src: string;
}
interface FrameAdapter {
  opening?(
    url: URL,
    hostOrigin: string,
    options?: { live?: boolean },
  ): FrameOpening | undefined;
}
interface MountedFrame {
  startLive?(): Promise<void>;
}
type FrameEvent = { type: "live"; state: "ready" | "failed" };
```

- `postMessageAdapter.opening` with `live: true` gives the live sandbox,
  `allow-same-origin allow-scripts allow-forms`. Every other opening keeps
  `allow-same-origin allow-scripts`. Decision: the host chooses the live
  sandbox in the opening, because a frame takes its sandbox at its first load.
- `startLive()` sends `live-start` once in a version 11 session. It resolves
  at the `ack`. It rejects with `unavailable` in an earlier session, at a
  refusal of the frame, and at a second call on the same mount.
- After the `ack`, each accepted `live-state` message reaches the listeners
  as a `live` event, under the [wire rules](./mokly-frame-probe-wire-v11.md#live-start).
- The start limit is 15,000 ms from the `ack` to the first `live-state`. At
  the limit, the adapter sends a `live` event with `failed` and ends the mount
  as disposal does. Decision: 15,000 ms, the budget of the
  [timings contract](./mokly-timings.md) for a React catalogue in Serve to
  become usable, because the first start in Serve waits for a compile.
- `sameOriginAdapter` has no `startLive`, so a frame on the viewer's origin
  never starts.

## Related Docs

- [Live screens](./mokly-live-screens.md)
- [Frame probe wire protocol v11](./mokly-frame-probe-wire-v11.md)
- [Frame probe](./mokly-frame-probe.md)
- [Viewer frame adapter](./mokly-frame-adapter.md)
