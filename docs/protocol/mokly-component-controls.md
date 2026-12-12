# Component Controls

Status: The [select option builder](../../plans/follow-ups/select-option-builder.md) repairs duplicate or unusable select choices from Storybook and schema choices.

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
shown but not editable. The detail file of each screen or component family
carries the result as `controls`, once for the family, and a component variant
whose result differs carries its own, under the
[entry details](./mokly-entry-details.md#files).

The [generated control type](../../packages/model/src/generated/catalogue/ComponentControl.ts)
defines its data shape.

Controls keep their explicit declaration order. Derived controls follow schema
property order. Inferred schemas use first-seen prop order: own props first,
then variant props in variant order. Uneditable properties are omitted.
The detail file of each screen or component family carries that order once in
`controlOrder`, beside the prop schema and the controls, and its saved
variants use it. A historical file carries those of its one entry. The viewer
follows the file's order instead of sorting prop names.
Until all route details arrive, Props shows `Loading props…` and no
fields, so the fields first appear in that order and never move. A variant
waits for its family file, which holds its parent too, under the
[route delivery rules](./mokly-shell-fences.md#fetch-and-fences). A failed
file shows `Props couldn’t be loaded.` with `Try again` after all route
details settle.
Decision: each screen family file holds its own prop schema, controls and
control order, as a component family does, so that a route fetches one file
and makes no request that waits for another. Schema files that screens share
were rejected, because a route then waits for its family file, or for an index
field, before it can request the schema.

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
an integer, else no step. The controls that each entry uses carry these
effective limits. Saved props or story args outside their controls produce
`props-control-bounds` build warnings. This includes Storybook hints and the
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
validated props, and the view's usage from the composed tree. Render resources
resolve beneath the preview URL prefix through the same adapter as Browse.
Malformed or expired ids are rejected. The response never enters the
catalogue model, the index, a detail, or a publication.

A control render keeps the [element map](./mokly-element-map.md) of its
temporary document as a file of its preview bundle, at the path of a control
render's map that the [element map routes](./mokly-element-map-routes.md)
give, and its response carries no map. That path lies outside the paths of the
bundle's other files, so no other file of the bundle can take it. The bundle
holds no map file for a view without a map, and none when adding the map would
exceed the 32 MiB preview budget. A GET of the map's path then answers 404.

Decision of the element inspection orchestrator on 2026-12-02: the map is a
file of the bundle, not a field of the response, so that the viewer reads the
map of a preview as it reads every other map. A response then never carries a
map that the viewer does not read.

Decision by Cal on 2026-12-04: a preview's map has one path under its render
id, because the map then has one address and one identity, from the render id
that Serve already issues. These options were rejected: a map URL in the
render response, which adds a field and a check; a document key for each
preview, which would then not come only from the catalogue index; the map back
in the render response, which gives the viewer a second way to read a map; and
the saved view's map, whose old classes would show after a prop edit, because
the runtime check does not see a class.

Same-origin preview documents stay script-disabled. A preview on another
origin runs scripts so the frame probe can complete its handshake.
[Frame Probe](./mokly-serve-host.md#frame-probe)

The shell swaps only the matching preview frame. It uses the returned usage
and the map file for inspection, element selection, and highlighting. No
client-side prop interpolation or arbitrary HTML execution substitutes for
the server render. A failed validation or render keeps the last valid
preview, shows an actionable error, and offers retry and reset.

The standalone shell that Serve delivers builds this capability. An embedded
viewer with a [live source](./mokly-viewer-live.md) builds it too, when the
Serve of that source admits the host page's origin as its
[host origin](./mokly-serve-host.md). An embedded viewer without a live source
and the static output have no capability. Their controls are read-only, and
they open no event stream. An embedded viewer passes the render POST to the
[host transport](./mokly-shell-fences.md#host-transport) when the host supplies
it. The transport sends the method, headers, and body from the viewer. The
viewer checks the response's final URL against the render route. The
standalone shell uses HEAD for preview expiry checks, and the embedded live
viewer uses GET. The shell keeps the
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

The [control requests contract](./mokly-component-control-requests.md#request-and-lifecycle-rules)
defines the request, security, queue, memory, and revision rules of the render
route.
