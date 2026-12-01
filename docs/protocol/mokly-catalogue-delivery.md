# Catalogue Projection And Delivery

Status: The fields that leave the index wait for [Milestone 3](../../plans/smaller-catalogue-json.md#milestone-3-index-version-10), and the family files and the historical files for [Milestone 7](../../plans/smaller-catalogue-json.md#milestone-7-one-file-for-each-family).

Continuation of the [public catalogue contract](./mokly-catalogue.md).

## Projection And Privacy

Serve and `build` project the catalogue model into two public forms: the
catalogue index and the [entry details](./mokly-entry-details.md), one family
file for each current family and one historical file for each removed entry,
at the versions of the [format inventory](./mokly-format-versions.md). The
[shell delivery contract](./mokly-shell-delivery.md) owns their routes, the
entry details contract owns the detail fields, and the
[catalogue contract](./mokly-catalogue.md) owns the record types. Public JSON carries only those fields. The projection reads the
validated catalogue model, the validated folder records, and, when Changes is
ready, the review result and the change snapshot of the
[comparison contract](./mokly-comparison.md).

The index carries every current entry record, the tree, the removed records,
`changesStatus`, `baseCommit`, and `comparisonUrl`, under the
[index records](./mokly-catalogue.md#index-records). A detail file carries the
prop schema, the controls and the control order of its family, and for each
entry its props, its display text, its document keys, its per-view usage,
review states, ignore ids, resource evidence, its base side's address, and its
workspace, with the usage lists under the
[placement rule](./mokly-entry-details.md#usage-lists). No third public
form exists: the review result v8 stays in memory. Serve projects both from one model
state in one publication, and `build` writes both for every family and every
removed entry.

- Screens and components emit one view per effective viewport and colour
  scheme, sorted mobile/light, mobile/dark, desktop/light, desktop/dark; the
  light-only fallback stays in the viewer. A component parent's views render
  its own props, and a variant's views render the merged props of the
  [entry props contract](./mokly-entry-props.md). Documents copy the
  catalogue's `colorSchemes` and have no views, and their detail carries one
  document key per scheme. A page's detail carries one document key; pages
  and use cases have no views and no usage, and a page's resource evidence is
  in its detail.
- A current entry's comparison state is never `removed`; that state is valid
  only inside `removedEntries`. A current entry whose aggregate state is
  `removed` because some of its views were removed projects as `changed`; its
  per-view states are unchanged. An entry that exists on both sides and only
  gains views (aggregate `added`) also projects as `changed`, with its
  per-view states kept.
- Use cases keep ordered steps by screen path; a reused frame adds no screen
  use and no duplicate instance record.
- Component parents carry their declared slot names in the index, and their
  family file carries `propSchema`, `controls` and each entry's own `props`.
  A component needs no variant. A current
  variant requires a current parent; a removed parent is kept even when every
  variant of it moved, without inventing variants. Variants follow their
  parent in authored order.
- Ready usage copies only the instance, slot, and root regions that the
  composed trees carry, with validated props and supplied slot names. A ready
  empty list means proven empty usage, never a failed
  or incomplete render; a view whose render is not complete is `pending`.
- Ready `resourceEvidence` on a view or a page copies only public evidence:
  rendered-resource paths, selectors, statuses, and owners. No match node, source path, declaration, or offset enters it. A
  root boundary creates no instance.
- The index's `details` keeps `sourcePath`, and the detail file carries the
  description, the rationale and the related docs that the inspector shows.
  `sourcePath` and the related-document paths are repository-relative
  metadata and never become source-serving URLs. Matched `relatedDocs` use
  validated `mock:<path>` references to current documents under the
  [document contract](./mokly-documents.md).

Never emit source file lists, declared or owned dependencies, `movedFrom`,
folder `exclude` globs, resolved dependency evidence, changed-path
inventories, source graphs, Git commands, render cache contents, any
render-graph key other than each `documentKey` of the details and the
`live.generation` of the index, content
digests of source inputs, style offsets, style or resource ownership
tables, absolute filesystem paths, credentials, or render-capability tokens.
No source bytes, HTML, runtime React values, or source maps belong in this
JSON. The rule applies recursively, including removed entries and extension
fields. `snapshotId` is a one-way digest, never a public commit or generation
inventory. Reject private filesystem paths in path fields; display strings
and props are data.

## Changes In The Projection

Per-entry Changes comes from the entry attribution of the comparison
contract, not from a count of visual comparisons. `included` is membership in
Changes: an affected consumer can have eligible comparisons while `included`
is false, and a paired moved entry is included even when it is unmodified.
Folder visibility aggregates descendants without extra counts. The
`preparing`, `pending`, `unavailable`, and `disabled` states never imply
unmodified or a zero count. The
[removal rule](./mokly-catalogue-changes.md#removal-selection-and-precedence)
owns selection and path reuse.

A removed record carries `folderTitles`, the titles its folders had at the
base commit from the top level down, as breadcrumb text, and a `snapshotId`
under the [serialization contract](./mokly-catalogue-serialization.md). A
removed variant carries `variantOf` and requires `parentTitle`, the nonempty
title of its parent at the base commit; readers reject a missing, empty, or
non-string `parentTitle` on a variant and its presence on a non-variant.
Parent resolution follows the
[branch-point lookup](./mokly-branch-point-lookup.md). The optional
`preview` field is the descriptor of
[removed previews](./mokly-removed-previews.md); readers tolerate its
absence. A removed entry's historical file is projected into the comparison
generation from the base render; a removed view whose base usage is not
available is `unavailable`, never an empty ready list.

`comparisonUrl` is `null` or `mokly-viewer/diffs/generations/<generation>/`,
the root of the generation that produced this state's evidence. Removed
details, previews and snapshots resolve against that root. `null` forbids a
fallback request to `/mokly-viewer/diffs/selection`. Comparison files load
only on selection.

## Serialization, Identity And Versions

Canonical bytes, snapshot identities, and reader versions follow the
[serialization contract](./mokly-catalogue-serialization.md). `deploymentId`
and `revision` follow the
[shell delivery identity rules](./mokly-shell-delivery.md#identity). Tree
validation follows the [catalogue tree](./mokly-catalogue-tree.md).

## Serve And Fetch Rules

Headers, caching, public paths, and the fetch rules of the shell follow the
[shell delivery contract](./mokly-shell-delivery.md#fetch-and-fences); publication follows the
[shell delivery updates](./mokly-shell-delivery.md#updates-in-serve).
