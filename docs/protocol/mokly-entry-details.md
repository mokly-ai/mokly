# Entry Details

Status: No receiver checks the placement of the usage lists yet, until the receiver read-model validation item (`plans/follow-ups/receiver-read-model-validation.md`) adds that check to Mokly Cloud. The `relatedComponents` of a component can still name a changed component that it renders only inside another entry's view, until the enclosing component rows item (`plans/follow-ups/enclosing-component-rows-borrow-other-uses.md`) settles which uses the list counts. The `live` marker of a view waits for Milestone 4 of the live screens plan (`plans/live-screens.md#milestone-4-static-build-and-publish`).

This page supplements the [shell delivery contract](./mokly-shell-delivery.md)
with the detail files that the
[catalogue index](./mokly-shell-delivery.md#catalogue-index) names. A detail
file carries what only the routed entry reads.

## Files

A family is a parent entry and its variants. An entry without variants is a
family of one. Each current family has one family file at
`mokly-viewer/entries/<family path>.json`, where `<family path>` is the path
of the family's parent. Each removed entry has one historical file at
`entries/<entry path>.json` inside the comparison generation that records it.
A historical file is a family of one, also for a removed variant. Both files
have the entry detail version of the
[format inventory](./mokly-format-versions.md), they are canonical JSON, and
the [generated types](../../packages/model/src/generated/catalogue/) define
their shapes.

Each file has a head, a record table and its entries:

- The head holds `schemaVersion`, `identity`, `detailId`, `kind` and `path`
  once. A family file adds `revision`. A historical file adds `snapshotId`
  and has no `revision`, because the files of a generation never change. No
  file carries `deploymentId` or `generation`. The
  [serialization contract](./mokly-catalogue-serialization.md#detail-identity)
  gives the `detailId`.
- The head of a screen or component file also holds `propSchema`, `controls`
  and `controlOrder` once, under the
  [family schema rule](./mokly-catalogue-serialization.md#family-schema).
  `controlOrder` lists every editable property exactly once in the
  [control declaration order](./mokly-component-controls.md). Files of other
  kinds omit the three fields.
- The head of a screen or component file holds the usage lists of the file,
  under [Usage Lists](#usage-lists).
- `records` holds the record table: `instances`, `slots` and `ranges`. The
  [usage records contract](./mokly-component-usage-records.md#encoded-records)
  gives their encoded form and their order.
- `entries` holds the parent, then its variants in authored order, or the one
  removed entry of a historical file.

## Entries And Views

Each entry carries its `path` and its `details`: the description, which the
[index records](./mokly-catalogue.md#index-records) do not carry. A screen or
component entry also carries its [complete props](./mokly-entry-props.md#one-model)
as `props`, in the shape of the
[canonical wire props](./mokly-component-props.md#canonical-wire-props). It
carries one view for each view of its index record, in the same order. A
current component variant carries its own `controls` only when they differ
from its parent's, under the
[family schema rule](./mokly-catalogue-serialization.md#family-schema). Their
keys are exactly the keys of the head's `controlOrder`, and the core's readers
reject a file whose variant controls name other keys. No other entry carries
`controls`.
Each view carries the `documentKey` of its document and its usage, which names
records of the table. A page entry carries the document key of its page, and a
document entry the key of each colour scheme. The
[document key rules](./mokly-shell-delivery.md#document-keys) define each key.

`RuleEvidence` and `ResourceEvidence` are the per-view records of the
[comparison contract](./mokly-comparison.md#review-result-v8-and-snapshot-v4),
present only while Changes is `ready` under
[CSS attribution membership](./mokly-css-attribution-membership.md). The
decoded usage of a view has the shape of the
[usage records](./mokly-component-usage-records.md#record-shapes). A screen or
component view carries its review `state` and its sorted unique `ignoredIds`
exactly when it carries `resourceEvidence`. A page entry carries the
`resourceEvidence` of its page. A ready current screen or component that has a
base side carries `before`, the base side's path, title, saved props and, on a
component, supplied slots, under the
[component comparison records](./mokly-component-comparison-records.md#sides-and-pairing).
The before side of a comparison uses that path, so a moved or case-renamed
entry finds its base documents.

`reasons` carries classification reasons in the review v8 `EntryChangeReason`
shape and sorted unique order, under the same reason policy. Pages and
documents have no review record. Their entries carry the classification's
direct reasons under this policy. Ready included current and removed entries
carry `reasons`. A pure move carries `[]`. Other entries omit the field.
Reasons are independent of the workspace and remain available before usage is
proven. In Serve a view's usage is `pending` until its first render completes
and the next publication replaces the file. `build` renders every view before
it writes the entry details, so a built file carries no `pending` view.

### Same Document

In a detail that `build` or `publish` writes, a view of a current screen or
component carries `sameDocument: true` exactly when three facts hold. Its entry
has the same path on both sides. The view exists on both sides. Its before
snapshot bytes equal its current document without the
[frame probe](./mokly-frame-probe.md#publication-boundary) script, template, and
link attributes, and without the
[live nodes](./mokly-live-screens-frame.md#the-live-map). Serve never writes the marker. A reader accepts the marker on
any view and checks none of the three facts. The marker is an
[additive optional field](./mokly-catalogue-serialization.md#versions), so it keeps the detail version. Decision: the marker states a fact about the view,
not that the build skipped a before snapshot, so it stays true whatever a later
rule keeps or skips. Reading the review state `unchanged` in place of the marker
was rejected, because a screen keeps that state when only the inner markup of a
component changed. A fallback to the current document on a 404 answer was
rejected, because a host that answers 403 or serves a fallback page then breaks
the comparison. A list file of these views in the generation was rejected,
because it adds a request and a second source.

### Live Views

A view of a current screen or component carries `live: true` exactly when it
is a [live view](./mokly-live-screens.md#which-views-run-live). Serve writes the
marker for each view of a live entry before it compiles the part, and a
historical file never carries it. The marker is an additive optional field, so
it keeps the detail version. A reader accepts it on any view of a current
entry.

## Usage Lists

`usedBy` lists the current uses of a component, and `affected` the consumers
that a changed component affects, each as the
[usage rows](./mokly-live-evidence.md#usage-rows) of its consumer groups. The
head of a screen or component file holds both lists once. A reader puts them
on the parent of a current component family, on each screen entry of a screen
family, and on the one entry of a historical file. A current component variant
holds no lists, and its page reads its parent's lists. Decision: the head
holds the one pair of lists of each file, because the lists of each entry are
those of its family's parent. Copies on each entry were rejected, because they
repeat the same usage data.

Each screen or component entry also carries its workspace:
`comparisonEligible`, `relatedComponents`, and `inputChanges`.
`comparisonEligible` is the comparison flag of the entry, which the
[flag rule](./mokly-changes-controls.md#screen-controls) sets.
`relatedComponents` lists the changed components that affect the entry's
own views. `inputChanges` lists the instances whose props differ from the
base render.
The affected evidence keys
each changed component by the entry whose views it names, so a component
variant names the changed components that its own views use, and a parent only
those of the parent's own views. The entry's change state is the index's
`changes.kind`.

Until every input of the lists is proven, the head omits both lists and each
entry omits its workspace. Pending or unavailable consumer usage cannot prove
a complete list. The head of a screen or component file carries both lists
exactly when its entries carry their workspace, and a file of another kind
carries neither list. A receiver's
[upload check](./mokly-upload-validation.md#catalogue-content) rejects a file
that breaks this rule, under the
[misplaced-field rule](./mokly-catalogue-serialization.md#versions).
