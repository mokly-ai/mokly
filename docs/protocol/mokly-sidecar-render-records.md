# Sidecar Render Records

This page defines resolved bindings, render inputs, and usage drafts for the
[sidecar contract](./mokly-sidecar.md). The
[generated modules](../../packages/mokly/src/generated/sidecar/) define the
exact wire shapes.

## Results

A fragment result is `{ html, styles, markers, resources, instances, slots }`.
Styles keep first-appearance order. Resources are the non-CSS public seeds
that the wrapping renderer declares. Instance and slot drafts describe actual
usage.

A collected style keeps its original `css` bytes and delivery owner grouping.
Its optional `attribution` list holds rendered CSS with registered component
owners for comparison. When this list is present, comparison uses it instead
of the delivery grouping. Without it, the style's owners apply to its whole
text. Empty comparison owners use selector attribution. Consumer HTML cannot
create these trusted records.

Styled-components and Emotion registry rules name the component whose render
used each rule, in component and whole-screen renders. A supplier's slot rules
keep the supplier owner. A rule used by several owners keeps all those owners,
even when the styling library emits it only once. Ownership does not depend on
render order or Suspense scheduling. Collection keeps HTML, class names, CSS
text, rule order, and style-block grouping identical. Inline styles retain
the component or slot supplier whose output produced them. Persistent native
registries keep selector attribution and their delivery grouping.
Comparison uses the shared [style ownership](./mokly-comparison.md#style-ownership)
and evidence reduction rules.

`markers` is the ordered list of authenticated API placements in the output.
Each record has `id`, optional `parentId`, and `payload`. The payload is one
of `{ kind: "instance", key }`, `{ kind: "slot", key }`,
`{ kind: "ignore", materialKey? }`, `{ kind: "link", to }`, or
`{ kind: "output" }`.
`parentId` names the nearest generated enclosing marker, including ignore
and link markers. The sidecar captures these records only from its private
API boundary tokens. It rejects consumer-authored reserved comments.

Each placement has a start token and an end token. When neither token of a
placement reaches the output, the placement has no records, under the
[unrendered branch rule](./mokly-instances.md#ownership-regions). It has no
marker record. An instance placement also has no instance draft, and the slots
that it receives have no slot drafts. A slot placement also has no entry in
the `regionIds` of its slot draft. This rule holds for each kind of
placement, such as the placements of story component uses, of
`defineComponent` wrappers and their slots, and of `MockLink asChild` links.
When only one token of a placement reaches the output, the render fails. A
token that reaches the output as text, also as numeric character references,
fails the render. The core checks
payloads, physical parents, and the consumption of every listed record before
grafting. The [rendering boundary](./mokly-rendering.md#rendering-boundary)
uses this same shape.

An output placement marks the adapter result before consumer renderer wrappers.
Its private pair is `mokly-output:start id="…"` and `mokly-output:end id="…"`.
The core consumes it on an HTML invocation. On the component's own view, the
core uses it to attach the one root range around only the adapter output.
A renderer that omits its input node, or renders it only in a branch that the
render replaces, supplies an empty output placement.
No output marker reaches served bytes, and no sidecar emits `mokly-root`.
Generated placement ids avoid collisions with authored ignore ids. Root output
must satisfy the [root-range rules](./mokly-component-usage-records.md#root-output-boundary).

`renderPage` runs a synchronous `definePage` callback. It returns
`{ html, resources }`, with a complete document and no styles.
Under the Vite adapter, each of these results, a failed story, and the error of a
base that throws can also have `repositoryLoads`. It maps each repository file that
Node loaded for the modules of the render to the SHA-256 digest of its bytes, under
the rules for
[loads during a render](./mokly-vite-adapter-installed-packages.md#loads-during-a-render).
When a module of `NODE_OPTIONS` is a file of the repository, it also maps each
repository file that Node loaded
[after the start](./mokly-sidecar-preloads.md#render-keys) of the process, and under
the Vite adapter before the start of Vite.
On a base, it also holds the [files that decide](./mokly-base-repository-files.md#evidence)
about a load. A failed story and an error of a base map each file in whose place the
base got its own code, or an error, to an empty digest.
The sidecar permits authored ignore wrappers in `renderPage` HTML for the
core page rules. The core converts them into ignore regions. Other reserved
`<mokly-…>` elements remain rejected, and component or screen output must use
the authenticated comments emitted by the authoring API.
The core applies the [page rules](./mokly-pages.md) to the document.

## Resolved Bindings

After `describe`, the core resolves the catalogue paths and titles. It sends
`bindings` with the generation and `entries`, a complete map from each
described definition handle to `{ path, title }`. This includes the parent
entry that a stories file gives under the
[Storybook stories contract](./mokly-storybook.md#the-entry-and-its-variants).
A variant has no handle and is not in this table.

The table supplies component paths and default instance ids, definition link
targets, and parent identity. The core can replace the complete table when
catalogue paths or titles change. The pool replays the latest table after
class maps and `describe`, before a render on a replacement process.

`renderScreen` and `renderComponent` also carry `entry: { path, title }`.
These are the effective path and title of the rendered entry, including a
variant. The renderer that wraps the render receives this entry, rather than
the parent's metadata.

## Instance Drafts

A fragment result includes `instances` and `slots` beside its HTML, styles,
and resources. The core reconciles the drafts with the markers and builds the
[usage records](./mokly-component-usage-records.md). Drafts do not authorize
registration of a definition or bypass core schema validation.

Each instance placement has these fields:

- `regionId`: its fragment-local instance marker id.
- `key`, `id`, `componentPath`, `owner`, optional `slotKey`, `order`,
  `props`, and `propsKey`: the logical inputs under the
  [instance contract](./mokly-instances.md). `componentPath` is the resolved
  parent component path. Props use the canonical tagged
  [wire form](./mokly-component-props.md#canonical-wire-props).
- Optional `source`: the JSX invocation's repository-relative path and
  one-based line and column. It never enters identity or prop digests.
- Optional `numbered`: `true` when the id took a number that gives a warning
  under the [numbered id rules](./mokly-instance-ids.md#numbered-ids). The core
  then raises the `instance-numbered` warning.

Repeated placement of one input instance returns one draft per region. Each
placement agrees on the logical inputs. Encounter order is zero-based within
each input owner and original receiving slot. Nested slot providers share
that scope's encounter counter, and repeated placement of the same input
keeps its first order. An instance without a draft takes no order, so the
orders of each scope stay contiguous. The component root of its own
entry is not a used instance and has no instance draft.

## Slot Drafts And Inputs

A supplied React slot has `key`, `instanceKey`, `name`, `owner`, optional
`sourceSlotKey`, `instanceRegionId`, and `regionIds`. The first five fields
follow the usage record rules. `instanceRegionId` names its receiver's
placement. `regionIds` lists every rendered placement of the slot and is
empty for an unused supplied slot. Forwarding preserves the original input
owner and records the earlier receiving slot in `sourceSlotKey`.

Each slot placement has its own region id. Its marker is
`<!--mokly-slot:start id="r-4" instance="r-3" name="children"-->`, closed by
`<!--mokly-slot:end id="r-4"-->`. The receiving instance is `r-3`.
The core remaps fragment-local region ids into document order when it
composes the document. Physical placement never changes a logical key.

`renderComponent.slots` is a map of slot names to tagged inputs:

- `{ kind: "placeholder", token }` supplies HTML content owned by the core.
  The sidecar returns the placeholder and its effective ignore scope.
- `{ kind: "saved", handle }` selects a React value that `describe` saved for
  this generation. The saved value can be null.

A placeholder token never selects a saved React value. Slots remain separate
from data props, their encoding, and their material digest.
