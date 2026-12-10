# Catalogue Serialization, Identity And Versions

Status: No receiver checks an upload under the lenient rule yet. The [receiver read-model validation item](../../plans/follow-ups/receiver-read-model-validation.md) adds that check to Mokly Cloud.

## Canonical Bytes

The catalogue index, every entry detail, and every detail inside a
comparison generation are canonical JSON. Sort object
keys recursively by UTF-16 code units; preserve authored `steps` and `tags`
order. Entry arrays sort by kind and path in UTF-16 order, which yields
`component`, `document`, `page`, `screen`, `use-case`; a parent's variants
instead follow it in authored order before the next entry. Navigation, the
details `Variants` row, and the entry children of the public tree use that
same sibling order.

Build `removedEntries` from the current entries and the entries of the base
commit. A removed parent appears at its kind and path position, immediately
followed by its removed variants in the authored order of the base commit;
removed variants of a surviving parent occupy that current parent's position
in the same order. Only a variant without an eligible current or removed
parent falls back to kind-then-path order. Instances and slots sort by key,
and regions by tree order. Tree siblings follow the
[folder order rule](./mokly-folders.md#order); entry-node variant children
keep authored order. Emit required empties, omit absent optionals, write no
whitespace between tokens, and end with one final LF. Identical inputs produce
identical bytes regardless of enumeration order, time, or output location, so a
detail's bytes change exactly when its content changes.

Every JSON file that a build or a publication exports is compact in the same
way: the index, the details, the removed previews, the deployment file, the
ownership marker, and the upload metadata. The decision in force is compact
JSON instead of two-space indentation, because indentation adds bytes to every
upload and every fetch, and no reader needs it.

Numbers retain their parsed JSON kind. Integers print as integers. Other
numbers print the shortest digits that read back as the same IEEE 754 double.
A magnitude from 0.00001 up to, but not including, 10^16 prints in positional
form, and an integral value keeps `.0`, such as `1.0`. Other magnitudes print
in exponent form with a signed exponent and no padding, such as `1e-6` and
`1.5e+16`. Negative zero prints as `-0.0`. Canonical writers use this
spelling, not JavaScript's `JSON.stringify` spelling.

## Snapshot Identity

`snapshotId` is the lowercase SHA-256 of the UTF-8 JSON, without LF, of
`["mokly-historical-snapshot-v3", catalogueIdentity, sourceKind,
sourceIdentity, entryKind, entryPath]`. `mokly-historical-snapshot-v3` is a
permanent hash namespace, not a format version. `sourceKind` is the literal
`base`; the comparison's base commit is the `sourceIdentity`, and every
comparison input of the state must agree on it. That identity takes
precedence over a generation, so a Changes completion does not invalidate a
selection. Without a base commit the projection omits the field instead of
deriving it from `revision`, `deploymentId`, metadata, time, or randomness.

Readers validate supplied snapshot ids and require uniqueness. They never
derive a missing id. A removed record with a non-null `comparisonUrl` must
supply `snapshotId`; its absence is invalid. Without a comparison URL the
field may be absent. Path-only selection of a removed record normalizes to its
identity when one exists. A different base commit or generation produces
different ids, so an unknown, stale, or cross-catalogue selection fails
closed rather than retargeting content. A removed entry's detail inside a
generation carries the same `snapshotId`, and the shell accepts it only when
it equals the index's record, under the
[shell delivery fences](./mokly-shell-delivery.md#fetch-and-fences).

## Detail Identity

Every current and removed entry record in the index carries a `detailId`.
`detailId` is 64 lowercase hexadecimal characters. It is the SHA-256 of the
detail's canonical JSON after setting `detailId` to 64 zeros and, for a
current detail, setting `revision` to `0`. A detail never hashes its own
final id. Equal detail content therefore has the same id in every build and
Serve publication.

The decision in force is to give each detail its own content id instead of a
deployment id. An unchanged detail therefore keeps its bytes from one
deployment to the next, and a content-addressed upload can skip it. The
rejected alternative put the deployment id in every detail, because any edit
then changed every detail.

A current detail requires `detailId` and `revision`. A removed detail requires
`detailId` and `snapshotId`.

## Deployment Identity And Revision

`deploymentId` is a 64-hex identity and `revision` one integer. The
[shell delivery contract](./mokly-shell-delivery.md#identity) owns both: how
`build` hashes the output with only the index's `deploymentId` zeroed, how
Serve chooses one id for the life of the process, and that a build writes
`revision: 0`. Every
other byte of the index and the details participates in the deployment hash
unchanged, under the
[deployment identity algorithm](./mokly-export-browser.md#deployment-identity).

## Versions

The index reader and the detail reader each require the version that the
[format inventory](./mokly-format-versions.md) gives. Each rejects an earlier
or unknown number before it reads any other field, under the
[rejection rule](./mokly-format-versions.md#rejection-before-interpretation).
Writers are allowlisted. Optional fields are additive. The removal of an
optional field keeps the number when every reader of published bytes ignores
the field. The strict Rust reader checks the current writer's output, so it
can reject such a removed field. Any other removal, a required addition, a
changed meaning, a new union discriminant, or an incompatible path requires a
new number. Decision: an ignored optional field goes without a new number,
because a new number makes the receiver refuse every released writer, and the
removal breaks no reader of published bytes. A path inside a comparison generation is the
exception, because the layout of a generation has no number of its own under
the [layout rule](./mokly-format-versions.md#comparison-generation-layout).
The detail's view `state`, `ignoredIds`, and `sameDocument` and its `before`
address are additive optional fields, so they keep the detail's number. The
review result stays in memory under the
[comparison contract](./mokly-comparison.md). The required `detailId` and the
current and removed detail shapes use the detail version in the
[format inventory](./mokly-format-versions.md). The generated
[`CatalogueReadModel`](../../packages/model/src/generated/catalogue/CatalogueReadModel.ts)
and [`EntryDetailV4`](../../packages/model/src/generated/catalogue/EntryDetailV4.ts)
types are the normative shapes.

A receiver checks the index and every entry detail of an upload against these
shapes with the core's index and detail readers, under the
[upload validation contract](./mokly-upload-validation.md#catalogue-content).
The check reads the fields that their version defines and ignores any other
field at every depth, so a receiver accepts a newer writer's additive optional
fields. A field that contradicts its own record's kind, such as ready evidence
on a pending state, stays invalid. A required field stays required when its
value can be null, so an index without `comparisonUrl` is invalid. The check
does not read the absence as null, because the viewer reads the stored bytes,
which still lack the field. The privacy rules still reject private
evidence anywhere, and `usage` or `resourceEvidence` anywhere in the index.

The viewer gates the index, the detail, and the
[live descriptor](./mokly-shell-delivery.md#live-descriptor) on their version.
In these documents, and in the render route's answer of the
[controls contract](./mokly-component-controls.md), which follows the live
descriptor's version, it reads the fields that the version defines and
ignores any other field at every depth, so an older viewer reads a newer
writer's additive optional fields. It checks no other rule of the content.
The render answer's revision, render id, and preview URL must still match the
request and the render route. That match is a delivery fence of the controls
contract, not a check of catalogue content.

## Tree Validation

The index reader requires `tree`; `[]` is valid when the catalogue has no
current entry. A nonempty tree follows the [path contract](./mokly-paths.md):
every entry node names a current entry exactly once, every folder node's
`path` is a proper prefix of each child's path, an `index` names a current
entry that is the folder's first child, no folder node is empty, and no
removed entry occurs. Entry-node `children` hold exactly the variants and
members the [tree rule](./mokly-catalogue-tree.md#shape) allows.
