# Sidecar Definition Transport

The [render sidecar](./mokly-sidecar.md) evaluates the entry modules and
stories of one bundle generation. Its `describe` result has `screens`,
`pages`, `useCases`, `folders`, `components`, `stories`, `diagnostics`, and
the optional [`storyRegistrations`](#story-registrations) and
[`repositoryLoads`](#repository-loads).
Each definition has a `handle`: the repository-relative file path, `#`, and
export name. Its optional `sourcePath` is the module that created the definition,
which can differ from the exporting module in the handle. Installed packages have no attributed
source path. The
[generated TypeScript modules](../../packages/mokly/src/generated/sidecar/)
define the wire fields.

## Schema Boundary

A definition's `propSchema` is authored JSON, including an invalid schema.
The transport does not decode it into a validated profile type. The core
validates it with the definition's module and export attribution.
Unsupported keywords, wrong schema types, and
missing component schemas therefore fail `component-schema`. They do not
fail `sidecar-protocol`, and they do not replace a healthy sidecar.

The core owns the one schema validator. The sidecar does not run a second
schema validator. The [component diagnostics](./mokly-components.md#diagnostics)
and [entry props](./mokly-entry-props.md#validation) contracts own the codes.

## Authoring Diagnostics

`diagnostics` is an ordered list of
`{ code, module, exportName?, variantSlug?, message }` records. A module is repository-relative.
An export name is present when the diagnostic concerns one export. The message
follows the owning authoring contract and keeps its source detail. A variant
slug lets the core attribute unknown fields after deriving the final parent
path. The source and final entry path stay separate from the exact message.
JavaScript diagnostics name the module and export without invented coordinates. A definition with valid identity metadata stays in the inventory when
an unknown field makes it invalid. Its data validation waits until its metadata
is valid, so dependent props do not add secondary errors.

The list accepts the codes of the
[entry module contract](./mokly-entry-modules.md#diagnostics):
`duplicate-export`, `empty-module`, `array-export`, `unknown-link-definition`,
`invalid-definition`, `invalid-moved-from`, `moved-from-current`, and
`duplicate-moved-from`. It also carries `invalid-field`, `invalid-variants`,
`invalid-folder`, and the component diagnostic codes when applicable.

An exported array that contains a definition adds `array-export`, naming the
module and export. Plain-data fixture arrays are ignored. A module
with no definition adds `empty-module`. The sidecar continues collecting
other module diagnostics. Any nonempty list fails the catalogue attempt as
`build-invalid` before a render or write, with each original code intact.
A direct error reply may carry the same typed authoring codes. Such a reply
leaves the session usable. A malformed frame or a `sidecar-protocol` reply
closes the session. A module evaluation failure keeps `bundle-failed` with
the module and diagnostic text.

## Declarative Metadata

Each record has typed entry metadata, controls, variants, and Storybook
control hints. The transport has no catch-all metadata map. Imported
entry references use `{ handle }`, distinct from authored path strings.
Each definition carries candidate control keys in `controlOrder`, preserving
declaration order independently of sorted JSON object keys. Explicit controls
take precedence over schema property order, then first-seen own and variant
prop keys. The core omits uneditable properties from the detail's order.
Definitions and variants also carry optional `excludedProps` lists of non-data
inference keys. The core emits their `props-not-data` warnings after it
derives each final entry path. For a stories file, these lists leave out the
args that the [Storybook stories contract](./mokly-storybook.md#args-and-props)
excludes without a warning.
Definitions and variants of a stories file also carry optional
`ignoredParameters` lists of `{ path, reason }` items, one for each malformed
value of the story's `mokly` parameter. The core emits their
`storybook-parameter-ignored` warnings after it derives each final entry path,
under the [Storybook stories contract](./mokly-storybook-setup.md#globals-for-views).
Saved React slot values remain inside the loaded generation and serialize
as slot-name to opaque handle records. Functions and React elements never
serialize as data props. The core builds the catalogue and component registry
from these definitions and the HTML definitions.

The component metadata includes its `element`, authored schema, own props,
slots, control overrides, and saved variants. Screen variants carry their
metadata overrides in authored order. The
[Storybook stories contract](./mokly-storybook.md#controls) defines the story
control hints. The component parent's `argTypes` carries the parent's hints,
and each story carries its own hints separately.

After registration the core installs the resolved
[handle table](./mokly-sidecar-render-records.md#resolved-bindings) before rendering.

## Story Registrations

`storyRegistrations` holds one record for each stories entry whose meta names
a [story component](./mokly-story-component-uses.md#story-components). The
list is absent when no stories entry names one. Each record has these fields:

- `handle`: the handle of the stories entry. The path and title of the entry
  come from the resolved handle table.
- `identity`: a digest that identifies the component across generations. It
  comes from the module and the name of each binding that defines the
  component or a component inside it through `memo` and `forwardRef`, with the
  position of the value for a `let` or `var` binding. It also comes from the
  export paths of these components outside stories files. An export path in an
  installed module that Node loads counts only together with another binding
  or path. A component without another one, such as one from an installed
  package, has the identity `opaque`. The core then takes the identity from
  the handle and from the
  closure of the stories file in the graph of that file: the stories file and
  each module that it imports, directly or through other modules. The closure
  counts with the module and resolution inputs of a
  [render input key](./mokly-watch.md#invalidation-through-the-render-graph).
- `contentSlots`: the
  [`contentSlots`](./mokly-storybook-setup.md#globals-for-views) value of the
  entry.
- `modules`: for each module graph that can reach the component, the modules
  of that graph that define or export it. For a component from an installed
  package, each graph other than the graph of the stories file lists the
  installed modules that its own modules import and that export the
  component. The graph of the stories file lists no installed module, because
  the closure covers them there. A graph can map to no module. An empty map
  means that no graph has a known module.

The lookup of a [story component use](./mokly-story-component-uses.md) reads
only these records and the resolved path of each handle. The core makes each
record an input of the
[render input keys](./mokly-watch.md#invalidation-through-the-render-graph).
Decision: one record serves the lookup and the render keys, so each change
that the lookup can see also moves the keys of the renders that can read it.
A shared input of every key was rejected, because each registration edit then
renders every entry again. Decision: the closure of the stories file gives an
`opaque` identity, because a retarget of the meta's `component` changes that
closure. The handle alone was rejected, because a retarget to another
installed component would then keep the record. The generation was rejected,
because each JavaScript edit would then move every render input key of the
graph.

## Repository Loads

`repositoryLoads` maps the graph name of each installed module that Node loaded
to the [repository files](./mokly-vite-adapter-installed-packages.md)
behind it, each with the SHA-256 digest of its bytes. Only a base under the Vite
adapter has the field, and only when Node loaded such a file. The core adds the
names and digests to the key record of the installed module. The list can also
name a file that Node only resolved, or one that another module of the same
package folder requires, because Node shares the lookup of a `require` there.
