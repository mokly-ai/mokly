# Component Usage Records

Status: No receiver checks the usage records of an upload yet. The [receiver read-model validation item](../../plans/follow-ups/receiver-read-model-validation.md) adds that check to Mokly Cloud.

## Record Shapes

Usage records derive from the ownership regions of the composed trees under
the [comparison contract](./mokly-comparison.md#tree-model). A view's usage travels in the
[detail file](./mokly-entry-details.md#entries-and-views) of its family, in the
form of [Encoded Records](#encoded-records), and feeds the
[comparison records](./mokly-component-comparison-records.md). The generated
[`CatalogueUsage`](../../packages/model/src/generated/catalogue/CatalogueUsage.ts)
type and the record types that it imports define the decoded shapes.

References are local to one view except `componentId`, which names a
registered component parent by its path. The entry owner is the screen or
component entry whose view is recorded. The root component of a component
entry's own view is the entry owner and is not a used instance.

Instance and slot keys are lowercase 64-hex SHA-256 digests of UTF-8 JSON,
without a final LF. Their preimages are
`["mokly-instance-v1", owner.kind, owner.kind === "instance" ? owner.instanceKey : null, slotKey ?? null, id]`
and `["mokly-slot-v1", instanceKey, name]`. Those domain strings are permanent
protocol identifiers. Readers compute keys from their preimages and reject
conflicting duplicates. Keys are not entry paths, selectors, or file names.

An instance's `id` is its local id under the
[instance id rules](./mokly-instance-ids.md#ids). Its `props` carry data props
or the [recorded props](./mokly-story-component-uses.md#recorded-props) of a
story component use. `propsKey` is the canonical digest of the props. In
memory, the optional `source` records the file, line, and column of the HTML
component element or the location that the sidecar reports for a React
render. It never enters keys, props digests, or Changes. A detail file never
carries it.

## Ownership And Ordering

`owner` identifies whose inputs are compared: the entry for an instance that
the entry's own body renders, the enclosing instance for an instance that a
component renders. `slotKey` identifies the receiving slot. A forwarded slot
names its earlier record in `sourceSlotKey` and keeps the original owner; that
chain must end. Owner, slot-source, and range-parent graphs are acyclic and
complete.

In memory, instances sort by key, and `order` separately records contiguous
zero-based encounter order within each `(owner, slotKey)` scope. Local ids are unique in
a scope. Replaying a slot may place one logical instance several times, but
every placement agrees on props and owner. Slots sort by key and stay recorded
when supplied but not rendered.

Ranges are the regions of the composed tree: an instance region, a slot
region, or the root region. They sort in tree start order and take the ids
`r-0`, `r-1`, and so on. `parentId` is the nearest enclosing region.
Multi-root or text output is one region. A null render is an empty region.
Repeated placements use separate range ids without extra logical instance
keys.

Range ids, physical parents, and placement counts are inspection coordinates,
not input identity. Moving or duplicating unchanged slot material does not by
itself mark a caller changed. Logical id, order, props, and owner changes are
material under the
[component attribution contract](./mokly-component-changes.md).

## Encoded Records

A detail file holds each distinct instance, slot and range record of its
views once, in its record table, under the
[entry details](./mokly-entry-details.md#files). The table lists records in
the order in which the entries and their views first name them. A record holds
no `key`, `propsKey`, `order` or `source`. It names its owner instance, its
receiving slot, a slot's receiving instance and source slot, and a range's
target by the position of the first table record with that key. Each view
names its records by position. It lists its instances by ascending `order`,
then by key, so that each `(owner, slotKey)` scope keeps its encounter order,
its slots by key, and its ranges in tree order. A usage row keeps its
`instanceKey`, because that key names an instance in another file.

A reader decodes each view into the records above. It computes each instance
and slot key from its preimage, each `propsKey` from the props, and each
`order` from the place of the instance among the instances of its scope in
the view's list. Decision: a detail file stores no value that a reader can
compute, and no `source`, because the keys, the props digests and the orders
were about a third of the gzip bytes of the details, and no reader of a detail
uses `source`. Stored keys, also a list that holds each key once, were
rejected, because every reader already has the hash code.

A reader reads each JSON number as the nearest IEEE 754 binary64 value, as `JSON.parse` does. Decision: one number rule for every reader, because `JSON.parse` gives one value for each spelling of a number. A rule on the original number tokens was rejected, because the viewer would then need the raw text of each number. A record position is a JSON number whose value is a whole number from 0 to one below the length of
the list that it names: `records.instances`, `records.slots` or
`records.ranges`. Each spelling of such a number names the same record: `0`,
`0.0`, `0e0` and `-0` all name the first record. Any other value names no
record, also a whole number written as text. A position that names no record and a cycle of positions are invalid
data. Decision: a position written as text names no record. Accepting it was
rejected, because the core never writes it and a receiver refuses it, so a
viewer would accept a file that a receiver refuses.

## Root Output Boundary

Every view of a component entry has exactly one range whose target is
`{ kind: "root" }`. It is the region `r-0` that the core attaches to the root
component itself when it composes the page, with no marker. It has no
`parentId`; its component id is the entry's component path: the entry's own
path for a parent, `variantOf` for a variant. It wraps only the root render
result, including empty or multi-root output; the renderer's wrappers and head
content lie outside it, and nested regions name it as their parent.

The root is not an instance, slot, prop owner, or Used by occurrence. It is
containment proof for the [CSS rule contract](./mokly-css-attribution-rules.md)
and nothing else: it does not change which Review-ignore regions are allowed,
and an ignore region around the root output that encloses no instance or slot
region stays valid. Screens have no root range. A root range on a screen, or a
component view without one, is invalid data; the core never guesses a root
around the document. An absent view on one side of an added or removed entry
is valid and supplies no tree.

Readers accept the root target as a boundary without presenting it as a
nested component or adding an instance count. Public usage carries no DOM
elements.

## Style And Resource Ownership

Usage records carry no style ranges, no resource tables, and no stylesheet
provenance. Styles a [sidecar](./mokly-sidecar.md) render returned belong to
the rendered component by construction, and every other rule is attributed
through the [style ownership](./mokly-comparison.md#style-ownership) rule. A
resource reference takes the owner of the referencing element under the
[resources](./mokly-comparison.md#resources) rule, and resource owners exclude
CSS. The public form of a view's resource evidence is the `resourceEvidence`
of the entry detail.

## Validation

Every screen and component entry has one usage record per view, in the order
mobile/light, mobile/dark, desktop/light, desktop/dark. A view with no
instances has an explicit empty record. In a detail file a view's `usage`
is `ready`, `pending`, or `unavailable` and never omitted.

A receiver's [upload check](./mokly-upload-validation.md#catalogue-content)
rejects an invalid usage row `instanceKey`, positions that name no record,
missing references, cycles, incorrect ordering, conflicting duplicate records, and
owners absent from the view. It also rejects a slot whose receiving component
does not declare its name. An instance of a stories entry accepts every slot
name, because its [implicit slots](./mokly-story-component-uses.md#content)
take their names from its content. The
[`story` field](./mokly-storybook-links.md#the-story-field) of the component's
index record marks a stories entry. The check ignores unknown fields under the
[serialization contract](./mokly-catalogue-serialization.md#versions).
The viewer uses the usage records of a detail file of its version. A position
that names no record or a cycle of positions prevents decoding, and the route
shows the unavailable state of the
[shell fences](./mokly-shell-fences.md#fail-closed-rules).
