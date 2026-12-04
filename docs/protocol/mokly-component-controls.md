# Component Controls

Status: The [select option builder](../../plans/follow-ups/select-option-builder.md) repairs duplicate or unusable select choices from Storybook and schema choices. The shell does not read the element map of a render response yet, until [Milestone 7 of the element inspection plan](../../plans/element-inspection.md#milestone-7-element-selection-in-the-viewer) reads it. The shell has no Browse tab yet, so Inspect alone shows the current frames while Changes holds a compare mode, until [Milestone 18](../../plans/element-inspection.md#milestone-18-browse-and-inspect-in-the-shell) adds the Browse tab.

## Scope And User Behaviour

Saved variants work in every catalogue. Serve renders temporary edits of
screen and component props through the catalogue render path, with the
[sidecar](./mokly-sidecar.md) for JavaScript entries. Static `build` output
shows saved props with read-only controls and
`Open this catalogue locally to edit props.`
as secondary text. Static frames add no interactive control or consumer
JavaScript runtime. The [live descriptor](./mokly-shell-delivery.md#live-descriptor)
grants this capability; an environment badge does not.

Props in the inspector lists controls derived from the
[entry prop schema](./mokly-entry-props.md#one-model): text for `string`, a toggle for
`boolean`, a number control for `number` and `integer` whose step is
`multipleOf` counted from zero, else 1 for `integer`, else none, and a select
for `enum` and `oneOf` of constants whose options are labelled by `title`,
else the string itself, else the JSON text of the value. A Storybook stories
file's argTypes enrich the derived controls under the
[Storybook stories contract](./mokly-storybook.md#controls).
`defineScreen` and `defineComponent` may declare `controls` to replace the
derived ones; a declared control must name a declared prop, and optionality
and types come only from the schema. A prop whose shape has no control is
shown but not editable. The read model carries the result as `controls`.

The [generated control type](../../packages/model/src/generated/catalogue/ComponentControl.ts)
defines its data shape.

Controls keep their explicit declaration order. Derived controls follow schema
property order. Inferred schemas use first-seen prop order: own props first,
then variant props in variant order. Uneditable properties are omitted.
Each visual entry's detail carries that order in `controlOrder`. Saved variants
inherit it. The viewer follows the detail's order instead of sorting prop names.
Until all route details arrive, Props shows `Loading props…` and no
fields, so the fields first appear in that order and never move. A current
component variant waits for its own detail and its parent's detail under the
[route delivery rules](./mokly-shell-delivery.md#fetch-and-fences). A failed
detail shows `Props couldn’t be loaded.` with `Try again` after all route
details settle.
Showing the index's fields at once was rejected: the index carries no order.

Text length is a non-negative integer of Unicode code points, as the schema's
`maxLength` counts; the shell checks it itself and never uses the input's
native `maxlength`, which counts UTF-16 code units, as the limit. Number bounds
are finite, ordered, and never negative zero; `step` is finite and positive
and counts from zero, with the first offered value the smallest multiple at
or above `minimum`. A number control offers only values the schema accepts.
Select options are non-empty, have non-empty labels, and unique values the
schema accepts. A declared `step` must be a multiple of schema `multipleOf`.
It must also be integral for an `integer` prop. An incompatible step fails the
build with `component-controls`, because it would offer invalid values.
The read model stores effective number limits for declared controls. Each
bound uses the control's own value, else the schema's `minimum` or `maximum`.
Step uses the control's own value, else the schema's `multipleOf`, else 1 for
an integer, else no step. Parents and saved variants carry the same limits.
Saved props or story args outside their controls produce `props-control-bounds`
build warnings. This includes Storybook hints and the
[complete props](./mokly-entry-props.md#one-model) of variants.
Each warning names the entry or the variant, including a Storybook story. Its
message is `saved prop <JSON-quoted-pointer> is outside its control bounds`,
with a JSON pointer to the top-level prop, such as `"/count"`. The pointer
form matches the [`props-unsafe-integer` messages](./mokly-entry-props.md#schema-inference).
The viewer accepts these saved values when they satisfy the prop schema.
The values still render. `--strict` makes the warnings fatal. Live validation
keeps the complete merged-props check so every accepted preview meets its bounds.

A control starts from the complete props of the entry that Props edits, updates
the preview after validation, and has a label from the control's `label`, else
the schema `title`, else the prop name. No invented sample value replaces a
missing value; an optional prop exposes its unset state, and `unset` removes
only an optional prop. Empty text stays a string. Reset restores that entry's
complete props. Navigating to another entry discards temporary edits, as does
a reload. Viewport and scheme changes keep validated edits and render them in
the new context. Temporary state is never written to a source, never encoded
in a URL, local storage, a comparison, or a Changes count, and never enters
the catalogue model.

Temporary edits operate on the current frames. The Changes controls say
[when a comparison shows](./mokly-changes-controls.md#changes-tab). While a
mode stays chosen there, the Browse tab and Inspect show the current frames,
so Props edits them and Highlight components works. When a comparison shows,
it discards the edit in progress and restores the saved props, and it
compares the base render with the current render of the saved props. A
return to Inspect starts Props again from the saved props. Decision: the edit
goes when a comparison shows, not when the tab changes alone, because a
comparison never shows temporary props, and the Browse tab and Inspect keep
their current frames whatever mode Changes holds.
A render response cannot overwrite a comparison, another entry, another
viewport or scheme, or a different page.
The [controls mockups](./mokly-component-controls-design.md) show the states.

## Rendering Boundary

Serve exposes the private route `POST /mokly-viewer/components/render`. The
request names the entry by path and carries the view axes, the installed
revision, a page id, and the overrides. It accepts no module path, source,
callback, resource path, or renderer selection.

```ts
interface RenderRequest {
  entryPath: string; // a screen, a component, or a variant of either
  viewport: Viewport;
  colorScheme: ColorScheme;
  revision: number; // the index revision the shell installed
  pageId: string;
  overrides: Readonly<
    Record<string, { kind: "set"; value: unknown } | { kind: "unset" }>
  >;
}

interface RenderSuccess {
  renderId: string;
  revision: number;
  previewUrl: string;
  props: ComponentWireProps; // the complete validated props
  usage: CatalogueUsage; // the rendered view's usage, status "ready"
  elements: ElementMapV1 | null; // the temporary document's element map
}
```

Serve resolves `entryPath` against the current catalogue model and merges the
overrides into the entry's props. It validates the complete merged props
against the entry's schema under the
[prop schema profile](./mokly-entry-props.md#prop-schema-profile), including
uneditable props and control bounds. A `set` value is JSON under the schema,
and the JSON `null` value is a value, not an unset sentinel. Serve then
renders the entry's view with the merged props, with the same composition,
collected styles, markers, link rewriting, document safety, and resource
validation as a catalogue render. Server-supplied context cannot be
overridden, and no second renderer or React resolution exists.

A successful response returns an opaque render id, the revision, a sandboxed
preview URL beneath `/mokly-viewer/components/renders/<render-id>/`, the
validated props, the view's usage from the composed tree, and the
[element map](./mokly-element-map.md) of the temporary document. The
`elements` field is null for a view without a map and when adding the map
would exceed the 32 MiB preview budget. Render resources resolve beneath the
preview URL prefix through the same adapter as Browse.
Malformed or expired ids are rejected. The response never enters the
catalogue model, the index, a detail, or a publication.

Preview documents stay script-disabled. The shell swaps only the matching
preview frame and uses the returned usage and element map for inspection,
element selection, and highlighting. No
client-side prop interpolation or arbitrary HTML execution substitutes for
the server render. A failed validation or render keeps the last valid
preview, shows an actionable error, and offers retry and reset.

Only the standalone shell that Serve delivers builds this capability; a
React host that embeds `MoklyViewer` and the static output have none, their
controls are read-only, and they open no event stream. The shell keeps the
render token in memory. The token never enters the index, a detail, a URL, or
local storage. The shell discards a render result whose route,
`deploymentId`, or `revision` differs from the installed ones. Navigation, a
sibling-variant change, a revision adoption, and unmount abort work in
flight. A response is accepted only when its revision equals the installed
one and its view matches the request; expiry checks cover only preview URLs
the shell received. When the
index's `live.generation` changes, the shell refetches the live descriptor,
replaces the capability, and rerenders the current validated props. No
client module, host marker, or host loader is live-only: the client bundle
is the same in Serve and in the static output, and a capability is behaviour
the shell builds in the browser from Serve JSON, never catalogue data.

## Request And Lifecycle Rules

The route exists only in local Serve; the static output has no route and
makes no background request. Serve accepts JSON POST only, caps request
bodies at 64 KiB, rejects unknown fields and an invalid entry, view, or
override combination, and validates `unset` against optional controlled props.
Structured error codes for invalid input, an unknown entry, a stale revision,
a render failure, and a temporary capacity limit map to 400, 404, 409, 422,
and 429; oversized bodies return 413, unsupported methods 405, and an expired
render id 410. A render failure's typed diagnostic is written to stderr through
the reporter; the response carries a generic failure message without resource
paths or other internal detail.

When controls are active, every Serve request requires `Host` to be exactly
`localhost:<port>` or `127.0.0.1:<port>`, where `<port>` contains only decimal
digits, has no leading zero, and is between 1 and 65535 inclusive. An explicit
port is required; other hostnames, IP spellings, IPv6, whitespace, suffixes,
and userinfo are rejected. A non-loopback `Host` returns 403 for the whole
catalogue, including ordinary pages and static assets. The `Host` port need
not equal the listening port, so forwarded local ports work. Serve binds only
`127.0.0.1`; IPv6 is out of scope. Forwarded headers (`x-forwarded-*`) grant
nothing and never repair `Host`, `Origin`, or authorization.

On a render POST, `Origin` must equal `http://` plus the accepted `Host`
exactly, including its explicit port, and `X-Mokly-Render-Token` must equal the
render token. No case folding, default-port removal, trailing slash, or scheme
substitution is allowed. Preview GET and HEAD require `Host` validation and the
authenticated render id, without `Origin` or the token. The token is a random
value chosen once per server process, delivered only in the render capability of
the live descriptor v3 as `render: { url: "/mokly-viewer/components/render",
token }`, and never present in the index, a detail, a document, or consumer
frames; a new server process means a new token. There is no permissive
cross-origin access: Serve sends no CORS header on any route, so a foreign page
cannot read the descriptor or call the route, and missing or invalid
authorization returns 403. Loading a foreign web page cannot cause consumer
render code to execute through this route.

Text and number edits are debounced by 150 ms; boolean and select edits
submit immediately. The shell creates one random 32-hex `pageId` per mounted
edit owner and viewport and scheme context and keeps it until navigation or
reload, so repeated edits for one visible context coalesce while
simultaneous contexts cannot supersede each other; it is a queue key, not
authority. Each edit owner has one active request and at most one latest
queued replacement; sequence and revision checks discard stale responses.
Obsolete requests are cancelled on a newer edit, navigation, reset, entry or
context change, or disconnect, and cancellation never leaves a loading state.

A control render does not block Serve from answering other requests. Serve
runs one active job per page and at most eight queued jobs server-wide. It
coalesces superseded jobs from one page. A job that passes ten seconds
fails with a render failure; a sidecar render that passes its own deadline
follows the [sidecar contract](./mokly-sidecar.md#cancellation-and-timeouts),
so a hanging consumer render cannot hang Browse or shutdown.

Preview document bundles, with usage, props, and resource bytes, live in a
process-local memory store behind opaque render ids; nothing is spilled to disk,
not to the cache directory, the OS temporary directory, or any root. Temporary
documents never enter the saved document cache, saved comparison inputs,
the watch set, or a publication. Content-addressed fragments may use the bounded
fragment cache. Reading public assets is allowed; generated asset bytes stay in
the same memory bundle as their document and are served through its render id.
At most sixteen bundles and 32 MiB of encoded document, metadata, and resource
bytes are kept. Serve rejects a result if its size still exceeds the budget
after Serve omits the map. A bundle expires after five minutes. A valid but
expired id returns 410 without an unbounded expired-id table. A malformed or
foreign id returns 404. Eviction never reuses an id, and a
page may re-render its current validated props after expiry. Every memory
response uses `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and
a fixed validated MIME type.

A publication with a new revision invalidates the old revision's requests: a
request that carries an older revision returns 409, and queued work of the old
state is discarded. On a 409 the shell keeps the preview pending, refreshes the
index once unless a refresh is loading, and retries with the installed revision
after it adopts the new state, also while the event stream is down; it shows the
failure only when that retry fails. The shell checks each field and the props as
a whole before it renders, so a 400 after those checks pass shows `These values
are not valid together.` Shutdown stops admission, rejects queued work, cancels
active renders, and releases the memory store. Controls cannot delay a watched
rebuild, a publication, or a comparison generation.
