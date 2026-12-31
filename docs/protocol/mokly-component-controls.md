# Component Controls

Status: The select option builder (`plans/follow-ups/select-option-builder.md`) repairs duplicate or unusable select choices from Storybook and schema choices. Live screens in the Browse tab wait for Milestone 6 of the live screens plan (`plans/live-screens.md#milestone-6-viewer-and-frames`).

## Scope And User Behaviour

Saved variants work in every catalogue. The [rendering boundary](#rendering-boundary)
defines when Props offers temporary edits.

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
a reload, and as does a publication that no longer lists the entry. While the
file of the entry loads again after a publication, or failed to load, the edits
wait. They render when the file arrives. Viewport and scheme changes keep
validated edits and render them in the new context. Temporary state is never
written to a source, never encoded in a URL, local storage, a comparison, or a
Changes count, and never enters the catalogue model.

Temporary edits operate on the current frames. The Changes controls say
[when a comparison shows](./mokly-changes-controls.md#changes-section). While a
mode stays chosen there, Inspect shows the current frames, so Props edits them.
When a comparison shows, it discards the edit in progress and restores the
saved props, and it compares the base render with the current render of the
saved props. A return to Inspect starts Props again from the saved props.
Decision: the edit goes when a comparison shows, not when the tab changes
alone, because a comparison never shows temporary props, and Inspect keeps its
current frames whatever mode the Browse tab holds. A render response cannot
overwrite a comparison, another entry, another viewport or scheme, or a
different page. The [controls mockups](./mokly-component-controls-design.md)
show the states.

## Rendering Boundary

Props edits the current frames of a screen, a component, or a
[component instance](./mokly-component-instance-edits.md). A removed entry
and a prop without an editable control stay read-only. An instance also
needs a current component with at least one editable control.

The [live descriptor](./mokly-shell-delivery.md#live-descriptor) grants the
render capability, not an environment badge. Serve gives it to its own
shell and to embedded live viewers whose
[host origin](./mokly-serve-host.md) it admits. Instance editing requires
`instances: true` once the descriptor installs. The form can show while the
descriptor loads, or with a retry when it fails. A host can offer the form
over stored frames with [live start](./mokly-viewer-live.md#live-start-over-a-stored-source).
Stored frames without a live start show saved props read-only, with
`Open this catalogue locally to edit props.` when there are controls.
Static frames add no interactive control or consumer JavaScript runtime. A
[live screen](./mokly-live-screens.md) of the Browse tab runs the team's code
from its saved props, and it offers no props edit. Props edits the static
frames of Inspect only, and a live screen never shows temporary props.
Decision: no props edit in a live screen, because no client-side prop
interpolation takes the place of the server render.

An edit renders the view of each shown frame of the edited screen or row.
Each render request carries one view and all edits of the page.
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
  overrides: Overrides;
  instances?: Readonly<
    Record<string, { componentPath: string; overrides: Overrides }> // by instance key
  >;
}

type Overrides = Readonly<
  Record<string, { kind: "set"; value: unknown } | { kind: "unset" }>
>;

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
uneditable props and control bounds. The
[instance edits contract](./mokly-component-instance-edits.md) gives the rules
of `instances`, the edits of the components inside the view. A `set` value is JSON under the schema,
and the JSON `null` value is a value, not an unset sentinel. Serve then
renders the entry's view with the merged props, with the same composition,
collected styles, markers, link rewriting, document safety, and resource
validation as a catalogue render, with the [sidecar](./mokly-sidecar.md) for
JavaScript entries. Server-supplied context cannot be
overridden, and no second renderer or React resolution exists.

A successful response returns an opaque render id, the revision, a sandboxed
preview URL beneath `/mokly-viewer/components/renders/<render-id>/`, the
validated props, and the view's usage from the composed tree. Render resources
resolve beneath the preview URL prefix through the same adapter as Browse.
Malformed or expired ids are rejected. The response never enters the
catalogue model, the index, a detail, or a publication.

A control render writes no element data. Its bundle and its response hold
no element file. The viewer lists the
[element layers](./mokly-frame-elements.md#element-layers) of the preview's
frame, as it lists them for every other frame. Decision: the frame reports the
layers of the live preview, so the classes of a prop edit show at once, and a
preview needs no element path or response field.

Same-origin preview documents stay script-disabled. A preview on another
origin runs scripts so the frame probe can complete its handshake.
[Frame Probe](./mokly-serve-host.md#frame-probe)

The shell swaps only the matching preview frame. It uses the returned usage
and the frame's element layers for inspection, element selection, and
highlighting. No client-side prop interpolation or arbitrary HTML execution
substitutes for the server render. A failed validation or render keeps the
last valid preview of that view and deployment, shows an actionable error,
and offers retry and reset. A new deployment discards all temporary previews,
including hidden ones, and cancels the old render work. It keeps the edits.

An embedded viewer passes the render POST to the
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
