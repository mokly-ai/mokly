# Combined Path And Output Format Versions

## Version Inventory

| Boundary                                | Version                   | Reason and reader                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------- | ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Public catalogue index                  | 11                        | The read model without per-view usage, resource evidence, prop schemas, props, controls, display text, and document keys, with `baseCommit`, the generation root and the `detailId` of each family and removed record. Entry nodes hold only their variants under the [tree shape](./mokly-catalogue-tree.md#shape). The reader requires 11.                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Entry detail                            | 5                         | One family file for each current family and one historical file for each removed entry, each with a head, a record table, and entries: per-view evidence, reasons, the family's prop schema, controls, and control order, the usage rows under the [placement rule](./mokly-entry-details.md#usage-lists), and content `detailId`; family files carry `revision`, historical files carry `snapshotId`; the reader requires 5.                                                                                                                                                                                                                                                                                                                                                     |
| Static deployment file                  | 1                         | `{deploymentId,schemaVersion}` at `mokly-viewer/deployment.json`; written by `build`, never by Serve.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Element map                             | 1                         | One [element map](./mokly-element-map.md) for each screen and component view at `mokly-viewer/elements/<document key>.json`, from Serve and `build`; the document key is in the view of the family file. The viewer requires 1; another version makes element details unavailable and is not a version failure.                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Review result                           | 8                         | In memory only: tree materiality, owner-attributed rule and resource evidence, moves; never written or read from a file.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Catalogue change snapshot               | 4                         | In memory only: current private path/move/removal evidence paired with review v8 and the base commit.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Live descriptor                         | 3                         | A Serve JSON route with the render capability only; the index carries the one revision and the render generation.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Serve build state                       | 1                         | A Serve JSON route with the newest rebuild, the failure of the newest finished rebuild, and the pending and failed views of the current catalogue under the [build state contract](./mokly-serve-build-state.md); the reader requires 1 and ignores unknown fields.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Frame probe wire envelope               | 6                         | The [frame probe wire](./mokly-frame-probe-wire.md#wire-protocol-v6) on channel `mokly-frame-probe`. Navigation carries `screenPath`. `measure` returns an instance's box model, and `measure-content` the document's content box. A subscribed frame forwards [canvas input](./mokly-frame-canvas-input.md), its focus, its presses and, on request, its plain wheel. The adapter also runs version 5 and 4 sessions without element inspection and rejects version 3 with `version`. See the [earlier probe rules](./mokly-frame-probe-wire.md#earlier-probes). The probe requires 6 before message fields. Version 6 carries the [element messages](./mokly-frame-elements.md#wire-messages) and the `inspect` request of the [Inspect state](./mokly-frame-inspect-state.md). |
| Removed page/document preview metadata  | 3                         | `{schemaVersion,baseRef,baseCommit,path}` shape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Export ownership                        | 3                         | Exact `{path,sha256,size}` inventory, bounds and namespace; written by `build`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Upload metadata                         | 3                         | Strict envelope without a comparison path; the Plan archive carries the index; Mokly Cloud implements it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| Plan response/exchange                  | 1                         | Content-delta fields, expiry and digest accounting; Mokly Cloud implements it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Navigation disclosure storage           | `mokly:nav-disclosure:v4` | Section and path-keyed folder storage.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Export transaction marker               | 2                         | `{schemaVersion,output}` basename ownership shape; written by `build`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Verification process-owner records      | 1                         | PID/token/process-lifetime shape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Browser module inventory                | 1                         | Exact module-path inventory shape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| Timing records and verification reports | 1                         | Timing/runner evidence shape.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| Bundle cache entry                      | 1                         | One [bundle cache](./mokly-base-cache.md#bundle-entries) entry. Its first line names this number, the writing Mokly version, and the payload SHA-256. The reader requires 1 and the running Mokly version before it reads the payload.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Render store entry                      | 2                         | One [render store](./mokly-render-store.md#entry-format) entry of documents with their records, including element maps. It names this number, the writing Mokly version, and the SHA-256 of its payload and of each document. The reader requires 2 and the running Mokly version first.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |

A format number changes only when the shape or the interpretation of its
format changes. Package 1.0.0 is the first release with a stable format
promise; before it, any release can change a number.

Before 1.0.0, a format takes at most one new number between two releases. The
first change after a release that needs a new number raises it. A later change
in the same release window keeps that number and adds its shape. A separate
raise for each change was rejected, because merge order would then set the
numbers, and each raise renames types and changes readers and docs for numbers
that no release ships. Static output includes its matching viewer, and a new Serve
process forces a page load.

The index and entry detail fixtures, such as `docs/protocol/fixtures/catalogue.json`
and `docs/protocol/fixtures/entry-details.json`, carry no format number in their
names, so a raise renames none of them. Decision: names without a number,
because each earlier raise renamed these fixtures by hand, and a reader that a
rename missed then broke.

The frame probe wire narrows this rule. In a release window, every change of
the frame messages merges into `main` together with the change that takes the
wire's new number. A later change of the frame messages waits for the next
release window. Decision: two message sets under one wire number were
rejected because a later probe with that number can meet an older adapter
that a desktop shell bundled at release time or an open tab kept across a
deploy. See [Screen Frames](./cloud/desktop-app.md#screen-frames).

The catalogue model has no version, because Mokly never writes it. The index
carries the deployment id, the revision, the base commit, the comparison
generation's root, and the detail id of each detail file. A detail file never
carries the deployment id. The review result and the change snapshot live in memory. A
page embeds no state. Both sides of a comparison render from sources.
Lock-holder files keep their PID/token identities; do not confuse tokens,
generation hashes, event revisions or package versions with format versions.

Root configuration, `_folder.json`, YAML front matter and Markdown front matter
are strict unversioned authoring schemas: new authoring inputs, not a second
interpretation of persisted catalogue data. No stored-state converter or
fallback exists for any boundary.

## Catalogue Model

Entries carry path-based fields for screens, pages, documents, use cases,
components and variants, including the HTML and YAML file kinds of the
[HTML screens contract](./mokly-html-screens.md). Usage records
derive their instance, slot and root regions from the composed trees under the
[comparison contract](./mokly-comparison.md) and carry no text offsets.
Resource owners exclude CSS. The read model, the index with its detail files, is the model's public form. The
[generated TypeScript types](../../packages/model/src/generated/catalogue/)
are the normative shapes.

## Rejection Before Interpretation

Reject versions before reading identity, route, resource or nested payload
fields. The index reader rejects catalogue v10 and below, and the detail
reader entry detail v4 and below; no manifest and no review file is read. Unknown newer versions are invalid.

Index, detail, and live descriptor readers use `MoklyVersionError` at their
version gates. An unreadable deployment file, including one with another
version, changes nothing. A map with another version makes element details
unavailable, and it is not a version failure. A frame probe rejects a mismatched
wire version before processing navigation. The adapter runs its own version and
supports sessions for versions 5 and 4. Unsupported payloads receive no field
renaming or path conversion.

A base commit is rendered from its sources by the current version, so no
earlier-format base exists. A base whose sources fail the current validation
makes Changes unavailable with those diagnostics, and that outcome is not
cached.

A receiver that does not support these versions answers HTTP 426, and the CLI
sends no Blob or Complete request and does not downgrade. The ownership and upload readers check their own
fields and namespace; catalogue readers independently enforce their payload
versions. Mokly Cloud reads upload metadata v3 and catalogue v11, and reads
Changes from the index. Its receiver parses no static deployment file, and
its embedded viewer reads entry detail v5 and element map v1.

## Comparison Generation Layout

The layout of a comparison generation has no number of its own. The layout is
the set of files that a generation holds and their paths under the
[artifact path contract](./mokly-artifact-paths.md#comparison-and-preview-paths).
A layout change keeps the numbers of the index, the entry detail, the upload
envelope, and the ownership marker, and a receiver keeps its version gates. A
viewer that does not know a layout can request a pane document that the layout
omits. It then shows the comparison failure of the
[pane lifecycle](./mokly-comparison-panes.md#lifecycle), not a version failure.
The viewer reads a catalogue that an earlier release built with the same index
and entry detail numbers. Its details carry no `sameDocument` marker, and its
generation holds every before snapshot. An earlier viewer that reads after
snapshots in pinned delivery requests one for each view that is not removed,
and a generation of `build` holds none. Its comparisons of removed components
and variants still load. They read only before snapshots, and a generation
keeps every before snapshot of a removed entry. An embedding host upgrades
`@mokly/viewer` together with the CLI, as the
[upgrade guide](../guides/start/upgrade.md) says.
Decision: a layout change raises no number. A new index or entry detail number
was rejected, because the viewer then rejects stored publications, and Mokly
Cloud refuses or cannot show uploads from released CLIs. A layout number of
its own was rejected, because it protects only the viewers that ship it.
