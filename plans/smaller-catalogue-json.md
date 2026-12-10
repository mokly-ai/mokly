# Smaller Catalogue JSON

Status: Active, on the branch `calummoore/json-optimisation-plan-4bg8`. No pull request is open yet. The pull request that completes the work deletes this plan, as the `plans` skill says. The user answered items 1 to 5, 7, 8 and 10 on 2026-11-30, items 6 and 9 on 2026-12-01, item 12 on 2026-12-03, and item 11 on 2026-12-05. The milestones follow the answers. The user approved the implementation on 2026-12-01: "impl". Every decision item of this plan has its answer. On 2026-12-09 the user updated the shared skills and asked to merge into `main` once no finding blocks the merge: "once you have no blocking findings you can merge into main". The same day the user answered six review items, which Milestone 14 builds, and set item 17 aside: "don't worry about 17 for now then". On 2026-12-10 the user approved the deletion of the unused public items of `mokly-model`: "1 = A". This plan uses catalogue index 11 and entry detail 5.

Mokly writes one catalogue index, `mokly-viewer/index.json`, and one entry detail for each entry, `mokly-viewer/entries/{path}.json`. On `main` the catalogue of `Firna-AI/conductive` has 433.9 MB of this JSON. Its 20.8 MB index has 2,157,574 JSON nodes, and every page load and every Serve publication parses all of it. Most of the bytes repeat other bytes. Each variant copies its parent's prop schema into the index, each view repeats the usage records of the other views, and each usage link repeats its consumer.

Compact JSON (#610) and the raised upload limits (#615) let this catalogue publish since 2026-11-29. So this plan does not fit a quota. It cuts the bytes that each page load, Serve refresh, upload, cloud read and stored publication pays. It also keeps the index far below the 64 MiB file ceiling as catalogues grow.

On 2026-11-30 the user asked for one change: "we discussed these seperately, but I think its better to make the change as one, given the format detail change". So every format change of this plan ships with one index version, 11, one entry detail version, 5, one release and one cutover. The plan joins the research of four workspaces: "combined optimisations" (W-404), "mokly output json types" (W-409), "entries.json optimisations" (W-419) and "index duplication check" (W-428).

On 2026-11-30 the user chose option B of item 1: "1 = B". So this plan also carries the pull-request snapshot change of W-404, and the plan of W-404, `plans/large-catalogue-publication.md` on the branch `calummoore/catalogue-size-plan-to-fit-the-upload-pjqr`, closes without a pull request. On that day the snapshot change was to add one index field, so it shared the one format change. On 2026-12-02 #667 built most of the snapshot change on `main`, and release 0.25.0 ships it with index 10 and no index field: no build writes an after snapshot, and a view whose before bytes equal its current page gets no before snapshot. On 2026-12-03 the user answered item 12 with C: Milestone 9 builds only the case where nothing compares, and the rest of answer 5 C is follow-up work. Neither needs a format number, as the design call on answer 5 C says. The plan carries these answers of the user from the plan of W-404:

- Item 4 F, 2026-11-28: "prop schema for components should be in their own component file, avoid duplicating things into multiple files, if we need to do multiple fetches after the initial fetch, that's okay". The answer 6 E of 2026-12-01 sets the no-copies part aside for screen schemas.
- Item 5 C, 2026-11-28: a pull-request build writes snapshots only for the documents that a reader can open, and `mokly publish` writes no after side. `mokly build` keeps its after side for generic hosts, and Serve keeps its own.
- Item 10 D, 2026-11-28: `usedBy` and `affected` hold one row for each consumer group that the viewer shows. A component page still lists every consumer, as the user checked before the answer.
- Items 6 A, 7 A, 8 A and 9 A, 2026-11-28, "we're not live yet": the required smoke publishes with the workspace CLI until the release, old publications stay, one pull request comes before one release, and no build time target applies.

Apart from the snapshots of pull-request builds, the plan does not change the other 448.0 MB of conductive's output: the rendered HTML and CSS, the viewer bundle, the fonts and the other files. It leaves out the work that other workspaces own, as [Work Elsewhere](#work-elsewhere) says.

Contract owners:

- [Catalogue serialization](../docs/protocol/mokly-catalogue-serialization.md), [format versions](../docs/protocol/mokly-format-versions.md), [catalogue](../docs/protocol/mokly-catalogue.md), [catalogue delivery](../docs/protocol/mokly-catalogue-delivery.md), [viewer namespace](../docs/protocol/mokly-viewer-namespace.md) and [export delivery](../docs/protocol/mokly-export-delivery.md).
- [Shell delivery](../docs/protocol/mokly-shell-delivery.md), [shell fences](../docs/protocol/mokly-shell-fences.md), [viewer API](../docs/protocol/mokly-viewer-api.md), [component controls](../docs/protocol/mokly-component-controls.md), [component inspector design](../docs/protocol/mokly-component-inspector-design.md), [variants](../docs/protocol/mokly-variants.md) and [removed previews](../docs/protocol/mokly-removed-previews.md).
- [Component usage records](../docs/protocol/mokly-component-usage-records.md), [instances](../docs/protocol/mokly-instances.md) and [live evidence](../docs/protocol/mokly-live-evidence.md).
- [Changes serving](../docs/protocol/mokly-changes-serving.md), [comparison panes](../docs/protocol/mokly-comparison-panes.md), [comparison serving](../docs/protocol/mokly-comparison-serving.md), [selected comparisons](../docs/protocol/mokly-selected-comparisons.md), [artifact paths](../docs/protocol/mokly-artifact-paths.md) and [upload exchange](../docs/protocol/mokly-upload-exchange.md).
- The cloud pages [artifact compatibility](../docs/protocol/cloud/mokly-artifact-compatibility.md), [catalogue hosting](../docs/protocol/cloud/catalogue-hosting.md), [viewer catalogue](../docs/protocol/cloud/viewer-catalogue.md), [viewer read model](../docs/protocol/cloud/viewer-read-model.md), [changes check](../docs/protocol/cloud/changes-check.md) and [fixture regeneration](../docs/protocol/cloud/mokly-fixture-regeneration.md).
- The READMEs of [mokly-model](../crates/mokly-model/README.md), [mokly-static](../crates/mokly-static/README.md), [mokly-compare](../crates/mokly-compare/README.md), [mokly-server](../crates/mokly-server/README.md), [mkc-mokly-contract](../crates/mkc-mokly-contract/README.md), [@mokly/model](../packages/model/README.md), [@mokly/viewer](../packages/viewer/README.md) and [the app](../packages/app/README.md), the [publish smoke runbook](../docs/ops/publish-smoke.md) and the [upgrade guide](../docs/guides/start/upgrade.md).

Replaced ways:

- Index records carry `propSchema`, `props` and `controls` → the family file carries them. Consumers: `visual` in `crates/mokly-model/src/projection_records.rs`, `usage_schemas.rs`, `detail_context.rs`, the base projections of `mokly-compare`, the viewer's control readers and shell model, the reader fixtures and the generated types. Moved and deleted in Milestone 3.
- Index records carry the description, the rationale, the related docs and the document keys → the entry detail carries them. Consumers: `metadata` in `crates/mokly-model/src/projection_records.rs`, the join of `packages/viewer/src/catalogue/shell_model.ts`, and the viewer's `inspect_head.tsx`, `target_panel.tsx`, `canvas_use_case_frames.ts`, `frame_source_hook.ts`, `stage_sources.ts` and `document_stage_frame.tsx`. Moved and deleted in Milestones 3 and 4.
- Version literals in the capture and smoke tools, and fixture names with a format number → versions that the tools read from the Plan fixture `crates/mkc-mokly-contract/fixtures/plan.tar.gz`, and names without a number, as the plan of W-404 lists them. Moved and deleted in Milestone 3, and in the fix branch of the final review.
- One `usedBy` or `affected` link for each instance and view → one usage row for each consumer group. Consumers: `crates/mokly-model/src/projection_usage.rs`, Serve's `changes_detail.rs`, `crates/mokly-compare/src/projection_workspace.rs` and `projection_removed.rs`, and the viewer's `workspace_usage.tsx`, `workspace_panel.tsx`, `public_workspace.ts` and `workspace_data.ts`. Moved and deleted in Milestone 6.
- A full usage record in each view, in one file for each entry → one file for each family, with one record table. Consumers: the detail writers of `build` and Serve, the Rust and viewer detail readers, `packages/viewer/src/catalogue/delivery_paths.ts`, `detail_fences.ts`, `packages/viewer/src/shell/data_requests.ts`, the `detail` source of the viewer API and `packages/app/src/viewer/catalogue-source.web.ts`. Moved and deleted in Milestone 7.
- Records that carry `key`, `propsKey`, `order` and `source`, and that name each other by key → records that name each other by position, and readers that compute the keys. Consumers: the detail encoder, the Rust and viewer detail readers, and the key functions of `packages/viewer/src/components/keys.ts`. Moved and deleted in Milestone 8.
- The Rust readers return one `EntryDetail` for each entry, with a copy of each record in each view that names it → one `DetailFileRead` for each file. Consumers: `FamilyValidation` in `crates/mokly-model/src/family_validation.rs`, the receiver example of `crates/mokly-model/README.md`, and each test that calls `readers::detail`, `readers::detail_lenient` or `detail_context::read`. Moved in Milestone 8. `detail_expansion::expand` and `ViewInstance::to_record` are a converter for four test callers: `expand` turns a `DetailFileRead` back into `EntryDetail` values for the fixture loaders of `crates/mokly-model/src/_tests_/reader_fixtures.rs` and `crates/mokly-server/src/_tests_/publication_support.rs`, and for the output checks of `crates/mokly-static/src/_tests_/assembly_view_usage_tests.rs` and `crates/mokly-server/src/_tests_/publication_sequence/slot_tests.rs`. Milestone 13 deletes the converter, under the design call of 2026-12-09.
- After snapshots in the comparison generation → current documents for the after pane of a pinned comparison. #667 made this change on `main` for `mokly build` and `mokly publish`, with its consumers: `crates/mokly-static/src/comparison_files.rs` and `comparison_output.rs`, the viewer's pane loader, the comparison browser specs, `scripts/cloud/viewer_index_smoke.py` and the static tests. Serve keeps its own after side. `build` and `publish` write the same files, so `verifyExport` in `xtask/scripts/mokly-fixture-artifacts.mjs`, `_served_build` in `scripts/cloud/publication_smoke_cli.py` and the cloud app's `packages/app/src/_tests_/viewer/retained-fixture.ts` keep using the `build` output. The pages that say that the upload equals the standalone build stay correct. The private-comparison step of `packages/app/src/_tests_/viewer/access.spec.ts` does not wait for the after read yet. Milestone 9 records that wait as a follow-up item, as a design call of 2026-12-03 says.
- Before snapshots, before resources and viewer faces in a pull-request build where nothing compares → no file in the comparison generation. #667 already skips each before snapshot that repeats its current page, apart from the cases that its rule keeps. Consumers: `Output::append` and `faces` in `crates/mokly-static/src/comparison_output.rs`, `BeforeFiles::close_empty` in `crates/mokly-static/src/comparison_pass_files.rs`, their tests, the contract fixtures, the before side rule of `docs/protocol/mokly-comparison-serving.md` and the status lines that link Milestone 9. Moved and deleted in Milestone 9. #734 deleted `write_before` in `crates/mokly-static/src/comparison_files.rs`, the consumer before the view pass. When some rows compare, the rest of item 5 C stays follow-up work in `plans/follow-ups/unread-comparison-snapshots.md`, which writes fewer before files that no reader opens, in a build that keeps a generation.

## Measurements

On 2026-11-30 this workspace built conductive at `154b2fe26` with its pinned `@mokly/mokly` 0.21.0: 5 min 40 s, 4.12 GB peak RSS, 1,740.8 MB in 11,006 files. A script re-encoded the real index and details into each shape below, with the canonical key order and no whitespace. The evidence is in `.context/smaller-catalogue-json/results/summary.md`. For row 7, a second script decoded every family back into today's records and found 0 differences in 6,868 views. For row 8, a third script added the schema fields to each screen family head of row 7. MB means 1,000,000 bytes, and gzip is level 6 for each file.

Each row adds one change to the row above it, under the answers of 2026-11-30 and 2026-12-01. Rows 6 and 7 come from the options check of 2026-11-30, so they follow row 5 in the order of the measurement. Row 8 applies the answer 6 E of 2026-12-01 to row 7. A page is one screen or component route, with the files that it fetches. A use-case page also fetches the family file of each step screen. A parse time varies by about 1 ms from run to run.

| #   | Change                                                                                                         | Source and state                   | JSON after |    Saves | Saves with gzip | Other effect                                                                                     |
| --- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------- | ---------: | -------: | --------------: | ------------------------------------------------------------------------------------------------ |
| 0   | `main` today: compact JSON                                                                                     | #610, merged on 2026-11-29         |   433.9 MB | 856.6 MB |         40.1 MB | Index 20.8 MB, 2,157,574 nodes, 60.6 ms parse, 53.8 MB heap. A page: 2.13 requests, 49.9 KB gzip |
| 1   | Props, prop schemas and controls leave the index. A component keeps its own, and screens share 33 schema files | W-404 item 4 F, decided            |   417.5 MB |  16.4 MB |          2.1 MB | Index 2.85 MB, 150,353 nodes, 5.3 ms, 4.4 MB heap. A screen page fetches one more file           |
| 2   | The description, the rationale and the related docs leave the index                                            | W-428, item 4 D, decided           |   417.5 MB |     0 MB |         −0.2 MB | Index 1.96 MB, 140,938 nodes, 4.2 ms, 3.4 MB heap                                                |
| 3   | `usedBy` and `affected` hold one row for each consumer group                                                   | W-404 item 10 D, decided           |   344.9 MB |  72.7 MB |          2.7 MB | The largest detail falls from 12.19 to 2.90 MB                                                   |
| 4   | One file for a parent and its variants, with one table of distinct usage records                               | W-419, item 2 D, decided           |   105.1 MB | 239.7 MB |         46.2 MB | Detail files 1,746 → 751. A page: 1.56 requests                                                  |
| 5   | Instance records without `propsKey`, `order` and `source`, and each key once in each file                      | W-419 and W-404, item 5 E, decided |    78.5 MB |  26.6 MB |          7.9 MB | A page: 16.9 KB gzip on average                                                                  |
| 6   | The document keys of the views leave the index                                                                 | Options check, item 4 D, decided   |    78.5 MB |     0 MB |            0 MB | Index 1.33 MB, 0.09 MB gzip, 125,212 nodes, 3.1 ms, 2.7 MB heap. A page: 17.5 KB gzip            |
| 7   | Records hold no instance or slot keys, and readers compute them                                                | Options check, item 5 E, decided   |    72.5 MB |   6.0 MB |          3.6 MB | A page: 12.4 KB gzip on average                                                                  |
| 8   | Each screen family file holds its own schema, not one of the 33 schema files of row 1                          | Item 6 E, decided                  |    78.6 MB |  −6.2 MB |         −1.1 MB | A page: 1 request, 12.5 KB gzip on average. A use-case page: 12.5 KB more                        |
|     | Rows 1 to 8                                                                                                    |                                    |    78.6 MB | 355.3 MB |         61.2 MB | The JSON falls by 82%, and by 88% with gzip                                                      |

Row 0 compares `main` with the 0.21.0 output. Each other row compares with the row above it. Rows 1 to 8 together save these costs on conductive:

- **Page load and Serve refresh:** the index falls from 3.09 to 0.09 MB with gzip. In Node 24 its parse falls from 60.6 to 3.1 ms, and its heap from 53.8 to 2.7 MB. Serve refetches the index at each publication, and W-428 counted five publications while Serve starts.
- **Page open:** a page fetches 12.5 KB with gzip in one request on average, not 49.9 KB in 2.13 requests. The 95th percentile falls from 113.1 to 32.7 KB, and the largest page from 1,829.6 to 74.2 KB. A use-case page carries 12.5 KB more than under row 7, 28% more, because the family file of each step screen holds its schema.
- **Upload and storage:** the cloud stores 355.3 MB less for each new catalogue, because each receiver stores decoded bytes. A first publication to Mokly Cloud, which lists gzip Blob bodies since #622, sends about 61.2 MB less, about 5 s at 100 Mbit/s. A receiver without that listing gets about 339 MB less, about 27.1 s, because the Plan request carries the index in a gzip archive in both cases. Both sent figures are estimates, and the post-merge follow-up measures them.
- **Cloud reads:** the screens API and the check render parse 94% fewer index bytes. The receiver counts 125,212 index nodes, not 2,157,574.
- **Growth:** the 64 MiB file ceiling holds about 88,000 index records, not about 5,600.
- **Detail parsing:** all details hold 9.8 million JSON nodes, not 36.1 million.
- **Build:** each pass over the output handles 355 MB less JSON. This machine hashes at 2.0 GB/s and writes at 1.35 GB/s, so each pass saves about 0.44 s of a 340 s build. Before #629 the build held every output file in memory, so the smaller output would have lowered its peak RSS by about 355 MB. Since #629 the build writes each output file to its stage as it makes it, so the plan saves no peak RSS there.

The snapshot change of item 5 C of W-404 saves bytes and files in pull-request builds only. W-404 measured the state before #667 on conductive at `3371d05f` with 0.21.0. #667 built most of the change on `main`, under the user decision of 2026-11-30. Under the answer C to item 12, Milestone 9 builds the case where nothing compares. The figures of conductive's pull request #709 come from the checks of #662 and #671, at another conductive commit:

| Pull-request build                        | Before #667, measured by W-404                                     | On `main` since #667                                                                                                                                                                                                     | After Milestone 9                                                                               |
| ----------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------- |
| No view that a reader can compare         | 2,580.5 MB in 26,070 files, with 823.5 MB in 15,040 snapshot files | No after file, and no before document that repeats its current page, apart from the cases that its rule keeps. Conductive's #709: 11,645 output files, not 26,017, and a generation of 638 files with no before document | No file in the comparison generation: no before document, no before resource and no viewer face |
| A change of every view                    | Both full sides: 7,520 before files and 7,520 after files          | About 7,520 before files, about 412 MB, and no after file, by the rules of #667. Not measured                                                                                                                            | The same as on `main`, because every view compares                                              |
| Build time and memory, 2 sidecars, 4 vCPU | 56 min 2 s, 5.27 GB peak RSS                                       | Not measured                                                                                                                                                                                                             | 5 min 48 s, 2.09 GB peak RSS of the CLI, 4.70 GB of its process tree, with 4 sidecars, not 2    |

## Work Elsewhere

The plan repeats none of this work.

| Work                                                               | Where                                                                 | State on 2026-12-01, or on the date given                                             |
| ------------------------------------------------------------------ | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Compact JSON for every exported JSON file                          | #610                                                                  | Merged                                                                                |
| Upload limits for large catalogues, and API memory at those limits | #615                                                                  | Merged                                                                                |
| Build template, attempt deadline and swap                          | #611, #616 and #614                                                   | Merged                                                                                |
| Gzip Blob uploads                                                  | W-431 "compression file uploads", #620 and #622                       | Merged: every Mokly Cloud environment lists gzip Blob bodies                          |
| Spool usage records and output bytes to disk during assembly       | W-403 "write to disk to save memory"                                  | Archived on 2026-11-30 without a pull request                                         |
| Stream the output to the stage, and publish from disk              | W-434 "stream output", #629                                           | Merged on 2026-11-30                                                                  |
| Render each view once                                              | W-432 "cpu performance issue", #639                                   | Merged on 2026-12-01 as `d2155653a`. It changed `crates/mokly-static/src/assembly.rs` |
| Swap in the build template                                         | W-433 "mokly cloud build swapfile", #631                              | Merged on 2026-12-01                                                                  |
| A table of the open performance follow-up items                    | W-436 "perf follow ups"                                               | Idle                                                                                  |
| No after snapshot, and no before snapshot that repeats its page    | #667, from the user decision of 2026-11-30 in W-440 "json data views" | Merged on 2026-12-02. Some Milestone 9 TODOs repeat it and wait for the user          |
| Skip the snapshot renders that the comparison already proved       | #671                                                                  | Merged on 2026-12-02. It changes the before writer, not the output bytes              |

These approaches stay out of the plan:

- A props table for each file or for the catalogue. W-404 measured 4.1 MB after view sharing, and W-419 found no gzip gain.
- Separate tables for instance identities and props. W-419 found no gzip gain.
- An index split by folder. On 2026-11-28 the user chose option C of item 1 of W-404 over this option E.
- An ownership marker of arrays. The marker is 1.73 MB, and #615 gives it room.
- Select option lists that a reader can rebuild from the schema, option G of item 6. On 2026-12-01 the user chose E, without this rule. The rule would save 4.21 MB, or 0.60 MB with gzip.
- The HTML repeats that Mokly adds, about 110 MB of marker attributes, frame probe templates and style blocks. They are not JSON.

## Terms

- **Family:** a parent entry and its variants. An entry without variants is a family of one.
- **Record table:** one list of the distinct instance, slot and range records of a file. Each view names its records by their position in the list.
- **Page:** one screen or component route of the viewer, with the files that it fetches.
- **Usage row:** one item of `usedBy` or `affected` for each consumer group, with its counts and its first link.

## Design

The design follows the answers of 2026-11-30 and 2026-12-01 and the plan review of 2026-11-30.

**Index version 11**

- A record keeps `kind`, `path`, `title`, `tags`, `variantOf`, `previousPath`, `changes`, `colorSchemes`, `views`, `details.sourcePath` and the other fields of its kind. Each view keeps `viewport`, `colorScheme` and `comparison`.
- `propSchema`, `props`, `controls`, `description`, `rationale` and `relatedDocs` leave each record, and so does each `documentKey` of a view, a page or a document.
- A current variant record has no `detailId`, because its parent's family file serves it. A removed record keeps its `detailId` and its `snapshotId`, because its historical file is its own. The rule for `snapshotId` stays: a removed record needs it when the index has a `comparisonUrl`.
- No index field names the after source of a comparison. Since #667 the viewer picks it from the delivery mode, and under the user decision of 2026-12-01 a layout change takes no format number, as the design call on answer 5 C says.
- Mokly Cloud reads only `path`, `title`, `previousPath`, `changes` and the screen view axes, in `crates/mkc-mokly-contract/src/index_document.rs:14-49`. So only its version gate changes.

Entry detail version 5 has two shapes, one current and one historical. Both share the record table and the entries.

- **Current family file:** one file for each family, at `mokly-viewer/entries/{parent path}.json`. The head holds `schemaVersion`, `identity`, `detailId`, `revision`, `kind` and `path` once. A component family and a screen family add `propSchema`, `controls` and `controlOrder` once, as item 4 F of W-404 and item 6 E chose. A variant uses the schema of its parent. Serve fills `revision` at delivery.
- **The file ceiling:** a current family file must fit the 64 MiB ceiling of `build`, `publish`, the upload and the receiver, as item 8 D chose. Serve warns and still delivers a larger file. The shared encoder warns in `build` and in Serve when a family file passes half the ceiling. The build error names the family and the fix: move variants to another entry, or pass less nested data.
- **Historical file:** one file for each removed entry, a family of one, at `entries/{path}.json` inside its comparison generation. The head holds `schemaVersion`, `identity`, `detailId`, `snapshotId`, `kind` and `path`, and no `revision`, because the files of a generation never change. It carries its own `propSchema`, `controls` and `controlOrder`, as a current family file does, also for a variant.
- `records` holds the record table: `instances`, `slots` and `ranges`, each in first-seen order.
- `entries` holds the parent, then the variants in authored order, or the one removed entry. Each entry has `path`, `props`, `details`, `before`, `reasons`, `resourceEvidence` and `views`, and the workspace fields `comparisonEligible`, `relatedComponents` and `inputChanges`. Each view holds its document key, and it names its records by position.
- The head of each file holds `usedBy` and `affected` once, as usage rows, because each file has at most one pair of lists. A reader puts them where they are today: on the component parent of a current component family, on each screen entry of a screen family, and on the one entry of a historical file. A current component variant holds no lists, and its page reads them from its parent, as today. A usage row keeps its `instanceKey`, because that key names an instance in another file.
- Records hold no `key`, `propsKey`, `order` or `source`. A record names its owner instance, its receiving slot, a slot's receiving instance and source slot, and a range's target by the position of the first table record with that key. Each view lists its instance references by ascending saved `order`, then by key, so that each owner-and-slot scope keeps its input order and identical inputs give identical bytes.
- The viewer's `decodeEntryDetail` decodes a file into today's in-memory types, with one full `CatalogueUsage` for each view. The Rust readers keep the record table and the head of a file once in their result, give the records of a view only when a caller reads that view, and check each record once, under the answer C of 2026-12-05 to `plans/follow-ups/detail-readers-copy-shared-records.md`. Each decoder computes each instance and slot key from its preimage, each `propsKey` from the props, and each `order` from the list of the view. It resolves positions without recursion, with its own stack, and it stops with today's `UsageReference` error on a position outside its table and with `UsageCycle` on a cycle. The viewer throws in both cases, and the route shows its failed state.

Fetches and fences:

- A page fetches one family file, which holds everything that its Props panel reads. A use case also fetches the family file of each step screen.
- The shell checks a current family file by `revision`, then `detailId`, then identity, then `path` and `kind`, once for each file. It checks a historical file by identity, `path`, `kind`, `snapshotId` and `detailId`, and the file has no `revision`.
- A frame reloads when its document key in the refreshed details changes. Every stage frame shows the routed entry, its variant set or a use case step, and the page already fetches their details.
- The shell model joins the moved fields onto every routed kind, current and removed: screens, components, pages, documents and use cases. Each moved field has an `omitted` state until its detail holds it, and the type requires it, so a kind that the join skips fails the typecheck.
- The inspector head shows the title, the status and the Details rows of the index at once. While the moved fields are omitted, one line stands where the description goes: a waiting line, or a failed line with its action after a failed route. The rationale section and the Related docs row show only when the detail arrives. The viewer container `EntryInspectHead` reads the route state with `useRouteDelivery()`, so no panel gets a new prop.

Serve reuse:

- Serve skips the encode of a family file whose content did not change. A family keeps its `detailId` and its encoded payload when its members, their order, its head and each entry are equal, apart from `detailId` and `revision`. Serve decides this before any encode.
- The two reuse layers of today move from the entry to the family: the shared inputs of #472 and the typed equality of #305. `RevisionFile` still adds the active `revision` to each current family file at delivery.

Pull-request snapshots, item 5 C of W-404:

- Later user decisions replace three parts of item 5 C, as the design call on answer 5 C says. #667 built the rules below for the after side, the equal before documents and the pane roots on `main`. Milestone 9 builds the case where nothing compares, under the answer C to item 12 of 2026-12-03.
- No build writes an after snapshot, `mokly build` included, under the user decision of 2026-11-30. Serve keeps its own after side.
- A view whose before bytes equal its current page gets no before snapshot, and its detail carries `sameDocument: true`, so its before pane in pinned delivery fetches the current document. A current page or Markdown document at the same path on both sides gets no before snapshot either when its before bytes equal its current page. Embedded documents, the documents that the preview of a removed entry reads, and moved or renamed entries keep their before snapshots. #667 kept every before resource and both viewer faces. The before side rule of `docs/protocol/mokly-comparison-serving.md` now states the rest of item 5 C: a generation that holds a file keeps both faces and only the before files that a reader opens. `plans/follow-ups/unread-comparison-snapshots.md` builds that rest.
- The upload exchange requires a receiver to keep each publication at an origin whose files never change, because the after pane reads the current document. Mokly Cloud already does.
- Each pane side has one root, which gives both the address of a pane document and the rule that admits it. The before root is `snapshots/before/` of the generation. In pinned delivery, which is a static build, Mokly Cloud and an embedded viewer, the after root is `static/mokly-generated/` of the source origin. In Serve's live delivery it is `snapshots/after/` of the selected generation. The delivery mode picks the after root, so no index field names it. The pane loader admits an address beneath the root of its side, on the source origin, with its response checks and the script-disabled `srcdoc` presentation.
- When nothing compares and no entry is removed, no reader opens a file of the comparison generation, so Milestone 9 lets the build write no file into it, under the answer C to item 12. "Before Side Of A Build" of `docs/protocol/mokly-comparison-serving.md` gives the exact checks, and the design call of 2026-12-03 on the index flags gives the reason that the checks read them. The index still names the generation in `comparisonUrl`, so the viewer still knows that the build has a comparison, as a design call of 2026-12-03 says. The design call of 2026-12-08 says how the build keeps this rule on the view pass of #734.
- When some rows compare, the rest of item 5 C stays follow-up work in `plans/follow-ups/unread-comparison-snapshots.md`: in a build that keeps a generation, it writes fewer before files that no reader opens. It needs no format number, so it can ship after this plan.

Static hosts, item 10 B:

- A static host that serves the catalogue to another origin sends `Access-Control-Allow-Origin` with the exact app origin, `Vary: Origin` and `nosniff` on every response of the dedicated catalogue origin. The host rule names no list of paths, so a later public file needs no host change.

Old publications, items 3 E and 7 B:

- The shared stored-index read keeps an older index version apart from invalid data. The screens list answers 503 `operation-unavailable` for an older version, and an internal error for invalid data, as today.
- The check render gives an older version the neutral result of a current-only publication, at a rerequest, at a Ready event that arrives after the deploy, and at a build check. Invalid data keeps today's permanent failure.
- Complete answers an older version with HTTP 426 `upload-unsupported-version`, as Plan does, and closes the refused attempt with the failure `unsupported-version`, as item 7 B chose. Invalid data keeps today's HTTP 500.
- When the screens list answers `operation-unavailable`, the Share panel hides its Screen group, as it does for a publication without a comparison. It shows no new state. Any other failure still shows "Screens couldn’t load" with **Try again**.

## Decisions

The user answered items 1 to 5, 7, 8 and 10 on 2026-11-30, items 6 and 9 on 2026-12-01, item 12 on 2026-12-03, and item 11 on 2026-12-05. Items 6 to 10 come from the plan review of 2026-11-30. Item 11 comes from the Milestone 1 mockups of 2026-12-01. Item 12 comes from the merge of `main` on 2026-12-02. The options check of 2026-11-30 added options to each item, and it changed the recommendation of items 1, 3, 4 and 5 before the answers. A second options check of the same day changed the recommendations of items 6 and 9. The report of the options check is in `.context/smaller-catalogue-json/options-check-report.md`.

| #   | Item                                                    | Source         | Severity | Effort | Answer                                                      |
| --- | ------------------------------------------------------- | -------------- | -------- | ------ | ----------------------------------------------------------- |
| 1   | Two plans change the same formats                       | Design         | Medium   | Small  | B: one plan, with the snapshots of W-404                    |
| 2   | Usage records repeat across views and variants          | Design         | Medium   | Large  | D: one file for each family, with one record table          |
| 3   | Old publications break the screens list                 | Design         | Medium   | Medium | E: a 503 answer, and Share hides its Screen group           |
| 4   | The index keeps fields that only the routed entry reads | Design         | Low      | Medium | D: the display text and the document keys go to the detail  |
| 5   | Instance records carry fields that readers rebuild      | Design         | Low      | Medium | E: readers rebuild them and compute every key               |
| 6   | The schema request waits for the family file            | Review         | High     | Small  | E, 2026-12-01: each screen family file holds its own schema |
| 7   | Uploads across the deploy lose the upgrade error        | Review         | Medium   | Small  | B: Complete answers 426 and closes the attempt              |
| 8   | A family file can pass the file ceiling                 | Review         | High     | Small  | D: one file for each family, within the 64 MiB ceiling      |
| 9   | Serve can drop a schema during navigation               | Review         | Low      | Small  | B, 2026-12-01: no change, because 6 E leaves no schema file |
| 10  | The host CORS rule lists paths one by one               | Review         | Medium   | Small  | B: one rule for the whole catalogue origin                  |
| 11  | Removed entries show Retry and Try again                | Implementation | Low      | Small  | D, 2026-12-05: Try again everywhere, with focus             |
| 12  | Milestone 9 repeats work that `main` shipped            | Implementation | Medium   | Medium | C, 2026-12-03: no generation file when nothing compares     |

### 1. Two plans change the same formats

- **Severity:** Medium. **Effort:** Small.
- **Source:** Design.
- **Category:** Process.
- **Location:** `plans/large-catalogue-publication.md` on the branch `calummoore/catalogue-size-plan-to-fit-the-upload-pjqr`.
- **Background:**
  - The plan of W-404 holds the index fields in its Milestone 5, the usage records in its Milestone 6 and the snapshots in its Milestone 7.
  - #610 and #615 did its Milestones 2 and 3 in other ways. On 2026-11-28 the user chose one pull request for all its milestones, its item 8 A.
  - Its Milestone 7 adds one index field, because an older reader would look for after documents that `publish` no longer writes.
  - The user chose its snapshot change, item 5 C, when a pull-request build of 26,070 files was above the CLI ceiling of 20,000. #615 raised that ceiling to 60,000, and release 0.23.0 ships it. The change still saves 823.5 MB in each such build.
- **Problem:** This plan and the plan of W-404 both change the index and detail formats. Only one plan can own the version raise, the fixtures, the version record, the smoke and the cutover.
- **Impact if no action:** Two branches repeat work in the same files. The formats can take two numbers and two cutovers.
- **Root question:** Which plan owns the open format work, and does the snapshot change ship in the same release as the JSON change? The options check of 2026-11-30 replaced the first question, which assumed one format change.
- **Shared assumptions:**
  - A format number changes at most once between two npm releases. Source: `docs/protocol/mokly-format-versions.md`. Its reason holds before 1.0.0, and every option keeps it.
  - The snapshot change needs a new index version. Source: Milestone 7 of W-404. Its reason held on 2026-11-30, and every option keeps it. Since the user decision of 2026-12-01 a layout change takes no format number, so the rest of the snapshot change needs no new index version, as the design call on answer 5 C says.
  - The snapshot change ships now. Source: item 5 C of W-404. Its first reason, the file ceiling, is gone since #615. D drops this assumption.
- **Options:**
  - **A.** This plan owns every JSON format change and the cutover work. The plan of W-404 keeps only its snapshots, and it drops its other open milestones. Its index field shares this plan's index version if it merges before the release. It takes the next version after the release. Effort: Small.
  - **B.** One plan. This plan also takes the snapshots of W-404, and the plan of W-404 closes. One pull request, as item 8 A of W-404 chose. The pull request is larger, and it meets the plan of W-434 in `comparison_files.rs` and `comparison_output.rs`. Effort: Small.
  - **C.** The plan of W-404 stays the owner. Its Milestones 5 and 6 take the changes of this plan, and this plan file goes. Effort: Small.
  - **D.** The plan of W-404 closes. Its snapshot change becomes a follow-up item that keeps the answer to its item 5 C, and it takes its own index version later. This plan owns every other format change. Until then, each pull-request build of conductive keeps both full sides, 2,580.5 MB in 26,070 files. The options check added D. Effort: Small.
- **Left out:**
  - Two format changes in two release windows without a decision. They add a second cutover, and D makes the same split on purpose.
  - A third plan that holds only the shared release work. One of the two plans can hold that work.
- **Wider fix:** None. It is a choice of process.
- **Previous examples:** #610 and #615 did two milestones of W-404 outside its branch.
- **Related:** Item 3 belongs to the plan that owns the cutover.
- **Recommendation:** B, changed from A by the options check of 2026-11-30. B alone always gives one number and one cutover, as the user asked on 2026-11-30, and it keeps the one pull request of item 8 A of W-404. A gives one number only when the release waits for the snapshot work.
- **Action:** ask the user, because every option changes or closes another active plan whose milestones the user chose on 2026-11-28.
- **Decision:** B, chosen by the user on 2026-11-30: "1 = B". This plan takes the snapshot change of W-404, and the plan of W-404 closes without a pull request.

### 2. Usage records repeat across views and variants

- **Severity:** Medium. **Effort:** Large.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-model/src/public_detail.rs`, `crates/mokly-model/src/canonical.rs:90-117`, `packages/viewer/src/catalogue/delivery_paths.ts:32` and `packages/viewer/src/shell/data_requests.ts:64-75`.
- **Background:**
  - Each entry has one detail file, and each of its views holds a full usage record.
  - In conductive, 780 of the 1,717 entries with four views have the same usage in all four, and a screen variant shares most records with its parent.
  - A component page fetches its own detail and the detail of each variant, in `data_requests.ts:64-75`.
  - A decision in force gives each detail its own content id, so that an unchanged detail keeps its bytes, in `docs/protocol/mokly-catalogue-serialization.md:66-80`.
  - YAML examples of each option for the real family `app/sign-in/join/failed` are in `.context/smaller-catalogue-json/examples/`.
- **Problem:** After rows 1 to 3 of the table, the details of conductive are 342.8 MB, or 64.1 MB with gzip. Most of them are repeated records.
- **Impact if no action:** The details carry about three times the bytes that they need, and a page about 1.6 times.
- **Root question:** How do the stored output and each page carry each usage record once, while every reader still decodes the full record of each view? The options check of 2026-11-30 replaced the first question, which named only the page.
- **Shared assumptions:**
  - Every reader decodes into today's in-memory usage records. Source: the design call of W-404 of 2026-11-28. Its reason holds: the render answer, the frame adapters and inspection keep their inputs.
  - The static host serves plain files and runs nothing. Source: the Hosting Contract of `docs/protocol/mokly-export-delivery.md`. Every option keeps it.
  - A repeat goes away only inside one entry or one family. Source: the shapes of A to D. Instance records repeat across families: 53.7 MB in the family tables of D, but 18.0 MB distinct in the whole catalogue. E drops this assumption.
- **Options:** each size adds the option to rows 1 to 3. The gzip sizes count the details only.
  - **A.** One file for each entry. A view whose usage equals an earlier view names that view, the design call of W-404 of 2026-11-27. Details 164.6 MB, 32.1 MB gzip. A page: 2.69 requests, 24.4 KB gzip. Effort: Medium.
  - **B.** One file for each entry, with a record table, option A of W-419. Details 166.5 MB, 33.2 MB gzip. A page: 2.69 requests, 25.0 KB gzip. Effort: Medium.
  - **C.** One file for each component family, and one file for each screen, each with a record table. Details 164.6 MB, 32.5 MB gzip, 1,261 files. A page: 1.56 requests, 23.0 KB gzip. Effort: Large.
  - **D.** One file for each family, with one record table, option B of W-419. Details 103.2 MB, 17.9 MB gzip, 751 files. A page: 1.56 requests, 28.9 KB gzip, because a screen page also loads its sibling variants. An edit to one entry changes its family file, so the content id moves from the entry to the family. The `detail` source of the viewer API answers a family. Effort: Large.
  - **E.** Each distinct view usage goes once into `mokly-viewer/usage/{digest}.json`, and each view of a detail names its file. Each entry keeps its own detail and content id. Details and usage files 158.3 MB, 31.9 MB gzip. A page: 5.0 requests, 25.3 KB gzip. The options check added E. Effort: Large.
  - **F.** One file for each entry, with a record table. The views of a variant also name records in the parent's file, and its own table holds only the records that the parent lacks. Details 106.3 MB, 20.2 MB gzip, 1,746 files. A page: 2.98 requests, 26.9 KB gzip. A variant then decodes only with its parent's file, and a parent edit can change each variant file. The options check added F. Effort: Large.
- **Left out:**
  - One record table for the whole catalogue in one file. Each page then needs a shared file that changes with every edit. E is the content-addressed form of this approach.
  - One file for each folder. No page reads a folder of entries.
  - Stronger transport compression, such as Brotli, in place of a new shape. Hosts store, the receiver counts and the viewer parses the decoded bytes, so it fails the goal.
  - No change. Rows 1 to 3 leave 342.8 MB, mostly repeats.
- **Wider fix:** D. Every repeat inside a family then has one place.
- **Previous examples:** #223 kept a component's usage lists only in its parent detail.
- **Related:** Item 5 measures its options on top of D.
- **Recommendation:** D. It gives the smallest total and the fewest requests, and the user proposed in W-419 to share records across variants. F saves 2.0 KB of each page for 1.4 more requests, and C gives the smallest screen page.
- **Action:** ask the user, because D changes the content-id decision in force, and C, D and F trade the total bytes against the bytes and requests of one page.
- **Decision:** D, chosen by the user on 2026-11-30: "2 = D", after a YAML example of each option.

### 3. Old publications break the screens list

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium.
- **Source:** Design.
- **Category:** Product bug.
- **Location:** `crates/mkc-api/src/viewer/service.rs:92-98`, `crates/mkc-publications/src/stored_index.rs:92-100` and `packages/app/src/viewer/panels/share.tsx:163-170`.
- **Terms:**
  - **Screens list:** the viewer API call `listScreens`, which reads a publication's stored index and returns its screens.
  - **Check render:** the GitHub check summary that the cloud writes from a publication's stored index.
- **Background:**
  - W-404 raised this item as its item 36 on 2026-11-29, and it has no answer.
  - Under item 7 A of W-404, old publications stay, and the app shows them a version error.
  - The screens list and the check render also parse the stored index, which then accepts only index version 11.
  - For a current-only publication, which has no comparison, the screens list answers HTTP 503 `operation-unavailable`, in `service.rs:93`.
  - The Share panel asks for the list of each ready publication with a comparison, and it shows "Screens couldn’t load" when the list fails.
- **Problem:** For an old publication, the stored index read fails as invalid, and the screens list turns the failure into an internal error, HTTP 500. The Share panel then shows a failure, and its **Try again** never succeeds.
- **Impact if no action:** A reader of an old publication sees a failed Share panel, and the API logs an internal error. Before launch, only test publications meet it.
- **Root question:** What do the screens list, its Share panel and the check give for a kept publication that an earlier index version wrote? The options check of 2026-11-30 replaced the first question, which named only the server reads.
- **Shared assumptions:**
  - Old publications stay. Source: item 7 A of W-404, the user's choice. Every option keeps it.
  - The stored index is the only source of the list and the check. Source: `docs/protocol/cloud/viewer-read-model.md` and the code. It is a design choice, and D drops it.
  - The Share panel asks for the list of each ready publication with a comparison, whatever its format. Source: `packages/app/src/screens/viewer/address-state.ts:66-68`. E drops it.
- **Options:** the letters of W-404, and E from the options check.
  - **A.** Keep it. The screens list answers HTTP 500. Effort: Small.
  - **B.** The screens list answers 503 `operation-unavailable`, as for a current-only publication. A new request of the check gives the neutral check. The Share panel still shows its failure. Effort: Medium.
  - **C.** Stored reads accept index versions 10 and 11. Only upload admission refuses version 10. Effort: Medium.
  - **D.** Admission stores the screen and check facts apart from the index, and a one-time job fills them for old publications. Later format changes then never break these reads. Effort: Large.
  - **E.** B, and the Share panel treats `operation-unavailable` from the list as no list. It hides its Screen group, as for a publication without a comparison. `shareableScreen` already ignores a failed list, so the panel gets no new state. Effort: Medium.
- **Left out:** A reset of each stable environment. The user chose to keep old publications in item 7 A of W-404.
- **Wider fix:** D. The reads then no longer depend on the index format.
- **Previous examples:** The check render already turns an invalid stored index into a validation error, in `crates/mkc-publications/src/check_delivery.rs:110`.
- **Related:**
  - Item 1: this plan holds this item, under its answer B.
  - `plans/follow-ups/screens-api-reparses-index.md`: its option C, the screens list from the database, is the screens half of D.
  - `plans/follow-ups/check-card-moved-line.md`: it also needs a fact that admission stores apart from the index, as D does.
- **Recommendation:** E, changed from B by the options check of 2026-11-30. B changes only the status and the log, so readers still see a failed list. D protects best against later format changes.
- **Action:** ask the user, because E adds an answer at the API boundary that no requirement covers.
- **Decision:** E, chosen by the user on 2026-11-30: "3 = E".

### 4. The index keeps fields that only the routed entry reads

- **Severity:** Low. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `metadata` in `crates/mokly-model/src/projection_records.rs:30-37`, `packages/viewer/src/shell/inspect_head.tsx:114-175` and `packages/viewer/src/shell/frame_source_hook.ts:15-35`.
- **Background:**
  - After row 1 of the table, each index record still holds its description, its rationale, its related docs and the document key of each view.
  - The inspector head reads the text from the index, and it shows it before the details arrive. A use case frame shows a screen's description as its caption, in `canvas_use_case_frames.ts:73`.
  - Only the stage frames read the document keys, to reload a changed document. Every stage frame shows the routed entry, its variant set or a use case step, and the page fetches their details.
  - Search reads only the path, the title, the tags and the folder titles.
  - On 2026-11-30 the user asked in W-428 for an index that repeats a minimum, and for pages that wait for their entry when they need it.
- **Problem:** The text is 0.89 MB of the 2.85 MB index of conductive. The document keys are 0.56 MB of the rest, and 68% of its gzip bytes, because each key is a SHA-256 value. Every page load and every Serve refresh parses them.
- **Impact if no action:** The index stays about twice the size that it needs, and it grows with each description and each view.
- **Root question:** Which fields must the index carry so that navigation, search, the cloud and the first paint have what they read, while the rest waits for the detail of the routed entry? The options check of 2026-11-30 replaced the first question, which named only the display text.
- **Shared assumptions:**
  - The viewer fetches and parses the whole index at each page load, under `docs/protocol/mokly-export-delivery.md`. The user kept this rule on 2026-11-28, with option C of item 1 of W-404.
  - Only display text leaves the index. Source: the scope of item 1 of W-428. It is not a requirement, and D drops it.
- **Options:** each size adds the option to row 1. A parse time varies by about 1 ms from run to run.
  - **A.** Keep the text and the keys in the index. Index 2.85 MB, 0.68 MB gzip, 5.3 ms parse, 4.4 MB heap. Effort: Small.
  - **B.** Move the description, the rationale and the related docs to the detail, as W-428 recommended. Index 1.96 MB, 0.43 MB gzip, about 4 ms, 3.4 MB heap. The details grow by 0.9 MB. The inspector head waits for the detail, so a mockup milestone draws its waiting state. Effort: Medium.
  - **C.** Move only the rationale and the related docs. Index 2.44 MB, 0.58 MB gzip, about 4 ms, 3.9 MB heap. The head shows its description at once, and only its rationale and related docs wait. Effort: Medium.
  - **D.** B, and the document key of each view, page and document moves to the detail. Index 1.40 MB, 0.14 MB gzip, 127,202 nodes, about 3 ms, 2.8 MB heap. The details grow by 0.56 MB more. The reload rule moves from the index to the details, in `docs/protocol/mokly-shell-delivery.md:209-217`, `mokly-live-evidence.md:5-9` and `mokly-viewer-selection.md:103`. The options check added D. Effort: Medium.
- **Left out:**
  - An index split by folder. The user chose option C of item 1 of W-404 over it on 2026-11-28.
  - One text file for the whole catalogue that the viewer fetches after the index. B is better on every point.
- **Wider fix:** D. Each field that only the routed entry reads then goes to the detail.
- **Previous examples:** W-428 raised this question as its item 1, and it has no answer.
- **Related:** Item 2: under its option D, the text and the keys of a variant go into its family file.
- **Recommendation:** D, changed from B by the options check of 2026-11-30. The document keys are 68% of the gzip bytes of the index under B, and only the frames of the routed entry read them, after its details arrive. A avoids the waiting state and its mockup.
- **Action:** ask the user, because B, C and D change what the inspector shows before the details arrive, and D also changes the reload rule of three protocol pages.
- **Decision:** D, chosen by the user on 2026-11-30: "4 = D". Milestone 1 draws the waiting inspector head.

### 5. Instance records carry fields that readers rebuild

- **Severity:** Low. **Effort:** Medium.
- **Source:** Design.
- **Category:** Performance.
- **Location:** `crates/mokly-model/src/usage.rs:78`, `crates/mokly-model/src/usage_context.rs:76` and `packages/viewer/src/components/resolve_instance.ts:13-14`.
- **Background:**
  - Each instance record holds `key` and `propsKey`, two SHA-256 values that gzip cannot compress. Slots and ranges name instances by `key` again.
  - `propsKey` is the hash of the props, and `order` is the place among the siblings of one owner and slot. Each key is the hash of a preimage that `docs/protocol/mokly-component-usage-records.md:19-24` gives. A reader can rebuild all of them.
  - The Rust readers already compute each key again to check it. The viewer already has synchronous SHA-256 code and key functions, in `packages/viewer/src/data/sha256.ts` and `packages/viewer/src/components/keys.ts`.
  - No reader of a detail uses `source`, and the Rust core only checks it, in `usage_context.rs:76`.
  - The viewer reads `propsKey` and `order` in one place: `resolveInstance` of its public API, `resolve_instance.ts:13-14`. It tells a host whether a selected instance is still present after a refresh, or moved.
  - The Rust core uses `propsKey` and `order` in memory: Changes counts a change of props or of order as a change of the screen. The inspector lists instances in document order from the ranges, `packages/viewer/src/components/views.ts:33-45`, not by `order`.
  - The decoders restore both fields in memory, so `resolveInstance`, Changes and inspection keep their inputs under B to E.
  - W-404 dropped `source` as a design call on 2026-11-27, and W-419 recommended keeping it.
- **Problem:** Under option D of item 2, the hashes and the rebuildable fields are about 32.7 MB of the 103.2 MB of details, and about 11.5 MB of the 17.9 MB with gzip.
- **Impact if no action:** A page carries 28.9 KB with gzip on average, not about 12 KB.
- **Root question:** How small can an encoded usage record be, while every reader still gets the same facts?
- **Shared assumptions:** Every reader decodes into today's in-memory records, with each key as a SHA-256 value. Source: item 2, and the markers and the map of each document, which carry these keys. Every option keeps it.
- **Options:** each size adds the option to option D of item 2. The gzip sizes count the details only.
  - **A.** Keep every field. Details 103.2 MB, 17.9 MB gzip. Effort: Small.
  - **B.** Leave out `propsKey` and `order`, as W-419 proposed. Readers rebuild them, and each view lists its instances in render order. Details 96.1 MB, 14.6 MB gzip. Effort: Medium.
  - **C.** B, and leave out `source`. Details 89.4 MB, 13.9 MB gzip. Effort: Medium.
  - **D.** C, and the file lists each key once. Records name keys by their position in that list. Details 76.5 MB, 10.1 MB gzip. Effort: Medium.
  - **E.** C, and the file holds no instance or slot key. Records name instances and slots by position, and readers compute each key from its preimage. A usage row keeps its stored `instanceKey`, because that key names an instance in another entry. Details about 70.5 MB, about 6.5 MB gzip, and a page about 11.8 KB gzip. Each decode hashes each instance and slot once. The options check added E. Effort: Medium.
- **Left out:** A props table. W-419 found no gzip gain once the records are shared.
- **Wider fix:** E. No hash then repeats inside a file, and no key that a reader can compute is stored.
- **Previous examples:** W-419 measured `propsKey` as a third of the gzipped instance tables of the example catalogue.
- **Related:** Item 2: these sizes assume its option D.
- **Recommendation:** E, changed from D by the options check of 2026-11-30. It removes a third of the remaining gzip bytes of the details and of each page, and the readers already have the hash code. B keeps `source` for a later feature that opens an instance's source file.
- **Action:** ask the user, because W-404 and W-419 gave opposite answers for `source`, and C, D and E change the record contract of `docs/protocol/mokly-component-usage-records.md`.
- **Decision:** E, chosen by the user on 2026-11-30: "5 = E", after an account of what reads `propsKey` and `order`.

### 6. The schema request waits for the family file

- **Severity:** High. **Effort:** Medium.
- **Source:** Review: finding 3 of the plan review of 2026-11-30, checked again after the fixes of that day. On 2026-11-30 the user asked why the schema cannot go in the family file, and option E brings that approach back from Left out. A second options check of that day added F and G and corrected the figures of E.
- **Category:** Docs or spec.
- **Location:** the schema reference of the Design and the schema TODO of Milestone 3 of this plan, and `packages/viewer/src/shell/data_requests.ts:44-84`.
- **Terms:**
  - **Route request plan:** the list of detail requests that `routeDetailRequests` makes from the index and the route, before the viewer holds any detail.
  - **Cold page:** the bytes with gzip that one screen or component route fetches when the viewer holds no file yet. Under C it is 12.40 KB on average.
- **Background:**
  - The viewer plans every request of a route from the index and the route, on navigation and on refresh, in `data_requests.ts:44` and `:198`. Its fence, refresh and retry code assumes this, in `packages/viewer/src/shell/data_store.ts:96-97`.
  - The plan leaves open whether the family head or the index names the schema file of a current screen.
  - The 444 base screens of conductive share 33 schema files, and 0 of its 510 screen variants have a schema of their own. One schema of 31.4 KB, 5.5 KB with gzip, serves 170 families. The shell keeps a loaded schema for the life of the page, so a dependent request costs a round trip only on a cold deep link and on the first screen of each schema.
  - A component family and a historical file already hold their own schema inline.
  - A use-case route also fetches the family file of each step screen, in `data_requests.ts:76-82`. Props reads a schema only on a screen or a component route, in `packages/viewer/src/shell/control_values.ts:197-232`.
  - The core derives the option list of a select control from the schema's choices, unless the author or Storybook replaces it, under `docs/protocol/mokly-entry-props.md:19-27`. In the 444 screen copies of option E, all 11,248 select lists equal their schema's choices, with each label equal to its value.
  - Option B of item 4 of W-404 put the props, the schema and the controls in each entry's detail, and its details grew by about 18 MB. About 16 MB of that were copies of shared screen schemas. The user chose 4 F to avoid the copies. The answer 2 D now puts a parent and its variants in one file, so the copies of option E cost 6.16 MB.
- **Problem:** When the family head names the schema file, the route cannot plan the schema request until the family file arrives. It then needs a second, dependent request with its own readiness, retry, refresh and cancellation.
- **Impact if no action:** A screen's Props can stay without its controls after the family file arrives, or a late schema answer can outlive its route.
- **Root question:** Where does a screen's prop schema live, so that a screen route makes no request that waits for another?
- **Shared assumptions:**
  - Each distinct schema is written once, and a reader may fetch more files after the first fetch. Source: the answer 4 F of W-404 of 2026-11-28. E and G drop it.
  - Props shows its fields at once and in their order, so the schema is part of route readiness. Source: `docs/protocol/mokly-shell-fences.md:10-11` and `docs/protocol/mokly-component-controls.md:36-41`. D drops it.
  - A select control stores its whole option list, also when the schema's choices give that list. Source: `docs/protocol/mokly-component-controls.md:26` and the Left out line of item 4 of W-404. Its reason, that Storybook `argTypes` can change a control, does not hold for a list that equals the schema's choices. G drops it.
  - A screen variant uses its parent's schema. Source: `docs/protocol/mokly-entry-props.md:16-18`. Its reason holds, so every option keeps it.
- **Options:**
  - **A.** The family head names the schema file. The route controller makes a second request after the family arrives, inside route readiness, cancellation and retry. Effort: Small.
  - **B.** The family head names the schema file. One shared family load fetches the family and then its schema before it returns a complete screen detail, for navigation and refresh. Effort: Small.
  - **C.** The index names the schema file of each base screen, by position in one list of the distinct digests, and a variant uses its parent's. The family head names none, and `routeDetailRequests` plans both files at once. The index grows by 7,268 bytes, or 1,983 bytes with gzip. Effort: Small.
  - **D.** A, and only Props waits for the schema. The stage and Usage are ready when the family file arrives. It changes two readiness rules and adds a separate delivery state, which `docs/protocol/mokly-shell-fences.md:41-42` rejected for Usage. Effort: Medium.
  - **E.** Each screen family file holds its own schema inline, as a component family and a historical file already do. No schema file, no schema path and no schema reference exist, so a route fetches one file and item 9 goes away. Against row 7, the JSON of conductive grows by 6.16 MB, or 1.13 MB with gzip, because 444 family files copy 33 schemas. The first screen of a schema loads about the same bytes as under C, in one request. Each later screen of the main schema loads its 5.8 KB with gzip again, where C keeps the loaded schema for the life of the page. A use-case page carries 12.5 KB more with gzip on average, 28% more, and up to 34.7 KB more, for schemas that it never reads. An edit of a shared schema changes every family file that holds it. Effort: Small.
  - **F.** One file at the fixed path `mokly-viewer/schemas.json` holds every distinct screen schema, and Serve fills its `revision` as it does for a family file. Each screen route requests it together with its family file, and the family head names its schema by digest. Each schema is written once, the index gets no field, and Serve never drops the file, so item 9 goes away. On conductive the file is 86,971 bytes, or 14,293 bytes with gzip. The first screen of each page load fetches every schema, so the mean cold page rises from 12.40 to 18.78 KB. The file grows with the number of distinct screen schemas. Effort: Small.
  - **G.** E, and the shared encoder leaves out each select option list that a reader can rebuild: a list that equals its schema's choices, with each label equal to its value. Each reader rebuilds the list, as readers rebuild the keys under the answer 5 E. The encoder leaves out only a list that it can rebuild exactly, so a later change of the option builder, as `plans/follow-ups/select-option-builder.md` proposes, cannot make a rebuild wrong. Against row 7, the JSON of conductive grows by 1.95 MB, or 0.53 MB with gzip. The main schema falls from 31.4 to 10.0 KB, so a later screen of it loads 2.7 KB again, and a use-case page loads 5.9 KB more on average. These figures count screens only. The same select rule also works under A to D and F, and under C it cuts the mean cold page from 12.40 to 11.66 KB. Effort: Medium.
- **Left out:**
  - A table of the distinct schemas inside the index. It breaks the answer 4 F, which the user chose over the index tables of W-404, and each page load would carry about 14.3 KB more with gzip, about 15% of the index.
  - A map file beside the index. C is better on every point.
  - A fetch of every schema file after the index. F is better on every point: it fetches the same schemas in one request, and only on a screen route.
  - A host `detail` source that joins the schema into the family. B is better on every point: the same round trip, one rule in the viewer, and no more host work.
  - A mix that inlines each unshared schema and keeps a file for each shared one. The shared schemas hold the bytes, so the mix keeps all the work of C and adds a second rule.
- **Wider fix:** C, with one rule in `docs/protocol/mokly-shell-fences.md`: the index addresses every file that a route fetches. E and G meet the rule with one file for each route. Under F, the rule must also allow a fixed path.
- **Previous examples:** None found.
- **Related:**
  - Item 8: its answer D keeps one file for each family, so the rule of C holds for every route.
  - Item 9: under E, F and G no schema file can go missing, so item 9 goes away. Under C, its option B is Small. Under A, B and D, its option E stays best.
  - Item 4: its answer D keeps the index to a minimum, and C adds a field to it.
- **Recommendation:** G, changed from C by the second options check of 2026-11-30. The first check had changed it from B to C.
  - Every family file and historical file then holds its own schema in the same shape, and a screen route fetches one file.
  - The schema file kind, its public path, its viewer API source, its app source, its catalogue server route and item 9 all go.
  - On conductive the JSON grows by 0.53 MB with gzip, 7.7% of the gzip JSON after the plan.
  - C keeps the no-copies rule of the answer 4 F and the fewest bytes, so C stays best if that rule holds. E is the smallest change without the rule.
- **Action:** ask the user, because G sets aside the no-copies rule of the answer 4 F for screens, and C keeps that rule with fewer bytes, so no option is clearly best.
- **Decision:** E, chosen by the user on 2026-12-01: "6 = E". Each screen family file holds its own schema, and no schema file exists. The answer sets aside the no-copies part of the answer 4 F of W-404 for screens, and it replaces the design call of W-404 that wrote each distinct screen schema to one schema file.

### 7. Uploads across the deploy lose the upgrade error

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small.
- **Source:** Review: finding 10 of the plan review of 2026-11-30.
- **Category:** Product bug.
- **Location:** `crates/mkc-publications/src/completion.rs:118-137`, `crates/mkc-api/src/contract/uploads.rs:115-127` and `docs/protocol/cloud/publication-upload-exchange.md:165-167`.
- **Terms:**
  - **Plan and Complete:** the first and the last request of an upload. Plan checks and stores the index. Complete reads the stored index again and publishes.
- **Background:**
  - An upload can pass Plan with index version 10 and reach Complete after the server deploys version 11. An attempt stays open for up to sixty minutes.
  - Plan answers HTTP 426 `upload-unsupported-version` for an index of an unsupported version, under `docs/protocol/cloud/publication-review.md:24-31`. The installed CLI prints its version error for a 426.
  - The completion contract answers HTTP 500 `upload-failed` for "a stored index that completion cannot load", at `publication-upload-exchange.md:165-167`, and today's code follows it.
  - The fix of the plan review already keeps an older index version apart from invalid data in the shared stored-index read, for the screens list and the check.
- **Problem:** At Complete, an index of the older version gives HTTP 500. The CLI retries five times and then prints the generic `upload-failed` text. A cloud build in that window runs once more before the Plan of its rerun answers 426.
- **Impact if no action:** At each format deploy, an upload in flight shows a misleading failure and logs internal errors. Before launch, only test publications meet it.
- **Root question:** How should an upload finish when a deploy changes the supported format after the server accepts its Plan?
- **Options:**
  - **A.** Complete maps the older-version result to HTTP 426 `upload-unsupported-version`, and its OpenAPI operation lists the reason. Effort: Small.
  - **B.** A, and Complete closes the refused attempt with the failure `unsupported-version`, as the ready transaction closes an attempt after a bearer, repository or plan refusal. Milestone 2 states the new answer as a change to the rule of `publication-upload-exchange.md:165-167`. The test `an_invalid_stored_index_fails_before_the_ready_transaction` keeps the 500 for invalid data. A cloud build then settles as rejected, where today's 500 queues the build again. Effort: Small.
  - **C.** Complete publishes the older index of an attempt that Plan accepted before the deploy. The publication then opens with the version error of item 7 A of W-404, and the cloud keeps a version 9 reader for up to sixty minutes. Effort: Large.
  - **D.** Complete closes the attempt and answers the 410 `upload-expired` that its contract already lists. The installed CLI plans once more, and that Plan answers 426, so the same run prints the version error. It needs no new Complete reason, but item 3 of the completion order changes. Effort: Small.
  - **E.** Change no code. Record in `docs/ops/mokly-release-cutover.md` what an upload that crosses the format deploy shows. The completion rule stays. Effort: Small.
- **Left out:** A pause of uploads before the deploy. The merge deploys at once, and an attempt that Plan accepted earlier still crosses the deploy.
- **Wider fix:** B, with one rule: the shared stored-index read returns an older version as a value beside the loaded and the missing results, so that every caller must handle it.
- **Previous examples:** Plan already keeps this distinction, `plans/follow-ups/upload-plan-index-version-status.md`.
- **Recommendation:** B. The installed CLI then stops at once with its version error, and a cloud build settles as rejected instead of running again. E keeps the rule in force at no cost, for a case that only an upload in flight meets.
- **Action:** ask the user, because B changes the completion rule of `publication-upload-exchange.md:165-167` and the Complete reasons of the API, and no answer covers them.
- **Decision:** B, chosen by the user on 2026-11-30: "7 = B".

### 8. A family file can pass the file ceiling

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large.
- **Source:** Review: finding 11 of the plan review of 2026-11-30.
- **Category:** Product bug.
- **Location:** the current family file of the Design, `crates/mokly-static/src/identity.rs:51`, `crates/mokly-model/src/output/validation.rs:8` and `crates/mokly-publish/src/snapshot.rs:77-84`.
- **Background:**
  - Every layer caps one file at 64 MiB of decoded bytes: the build, the upload and the receiver.
  - Today each entry has its own detail file. Under answer 2 D, a parent and all its variants share one file, and the record table keeps one row for each distinct record content.
  - The renderer records the full props of every nested instance, in `packages/mokly/src/authoring/components.ts:96-112`. So 65 variants that each pass a distinct 1 MiB value to a nested component give a family file of at least 68,157,440 bytes, above 67,108,864. Each of today's details holds about 4 MiB of that data.
  - The largest family file of conductive is 752,419 bytes, about 1.1% of the ceiling.
- **Problem:** A catalogue whose entry details all fit today can fail to build after the change, because one family file passes the ceiling.
- **Impact if no action:** Such a catalogue must split a valid family before it can build and publish again.
- **Root question:** What does the format do with a family whose one file would pass the 64 MiB file ceiling, when each entry of the family fits today?
- **Shared assumptions:**
  - The 64 MiB ceiling stays at every layer, under `docs/protocol/cloud/publication-upload-validation.md:51` and `docs/protocol/mokly-export.md:186`. Every option keeps it.
  - Every catalogue that builds today must still build. Source: the review, and the always-on rule to warn and continue when input is recoverable. D drops it.
- **Options:**
  - **A.** Keep one file for each family that fits. Write each member of an oversized family as its own current family file of one entry, as a historical file already is. Each member record of a split family keeps its `detailId`, so the index shows the layout with no new field. The shared encoder warns when it splits a family. Effort: Large.
  - **B.** Give each family a manifest, and split its shared data into part files with a byte bound. A route reads the manifest and then its parts. Effort: Large.
  - **C.** Keep one file for each entry, and share repeated usage through content-addressed files. This is option E of item 2, which the user did not choose. Effort: Large.
  - **D.** Keep one file for each family, and accept the bound. State the 64 MiB bound of a family file in `docs/protocol/mokly-catalogue-serialization.md` and the upgrade guide. The encoder warns when a family file passes half the ceiling, and the build failure names the family and the remedy. Effort: Small.
  - **E.** Write each detail file whose encoded size passes a bound below the ceiling as numbered part files, with one `detailId` and `revision`. The index records the part count, so that a route requests every part at once, and each reader joins the parts. Effort: Large.
- **Left out:**
  - Gzip. Each layer applies the ceiling to decoded bytes.
  - A cap on the number of variants. The bytes of each variant stay unbounded.
  - A higher ceiling at every layer. A large enough family still fails.
  - A cap on nested props. It rejects catalogues that build today.
- **Wider fix:** E. It bounds every detail file, whatever its shape.
- **Previous examples:** The index met the same class of limit, in the deleted item `index-room-under-file-ceiling.md`.
- **Related:** Item 6: its option C states that the index addresses every file that a route fetches. A, D and E fit that rule. B and C do not, unless the index names their files.
- **Recommendation:** A. Every measured family keeps its one file, a rare oversized family still builds, and the layout needs no index field. D is the cheapest if a rare new build failure is acceptable.
- **Action:** ask the user, because every option except D changes the one-file-for-each-family format of answer 2 D, and D adds a build failure.
- **Decision:** D, chosen by the user on 2026-11-30: "8 = D". A family file must fit the 64 MiB ceiling, the encoder warns at half of it, and the build error names the family and the fix.

### 9. Serve can drop a schema during navigation

- **Severity:** Low. **Effort:** Small.
- **Source:** Review: finding 13 of the plan review of 2026-11-30. The second options check of that day changed the recommendation and corrected option E.
- **Category:** Docs or spec.
- **Location:** the schema files of the Design and Milestone 3, `crates/mokly-server/src/publication.rs:147-152` and `packages/viewer/src/shell/data_detail_loader.ts:112-118`.
- **Terms:**
  - **Serve:** the local development server of Mokly. Each edit publishes a new set of files, and an event tells the viewer to refresh.
- **Background:**
  - Serve replaces its whole file map at each publication, and each request reads the active map.
  - A family file always answers. Its revision fence installs the newer index and plans the route again, in `packages/viewer/src/shell/data_requests.ts:153-161` and `packages/viewer/src/shell/data_controller.ts:205-218`. Only a file at a content address, such as a schema file, can go missing.
  - A viewer can hold a schema reference, an edit can remove the last screen that names that schema, and the next request of the viewer for it then gets 404.
  - The event of that publication starts a refresh that replaces the reference. Until the refresh lands, the route shows its unavailable state, and **Try again** requests the same missing file.
  - The shell already refreshes the publication once after a stale render, also while the event stream is down, in `packages/viewer/src/shell/data_controller.ts:270-280`.
  - Other Serve stores keep earlier results within a byte bound, in `docs/protocol/mokly-component-controls.md:222-225` and `docs/protocol/mokly-render-store.md:134-135`.
- **Problem:** The plan gives schema files no lifetime in Serve. So a schema edit can leave a screen briefly unavailable, and for longer when the event stream is down.
- **Impact if no action:** A normal schema edit can show a brief failure in Serve.
- **Root question:** How does a Serve reader finish a route when a newer publication drops a file that the reader still names?
- **Options:**
  - **A.** Keep each schema until Serve stops. Memory grows with edits. Effort: Small.
  - **B.** On a missing schema, refresh the publication once, and restart the reads of the route, as the shell does after a stale render. It needs no Serve store, and it recovers while the event stream is down. Under item 6 A, B and D, the refresh also needs the dependent request. Effort: Small, or Medium under item 6 A, B and D.
  - **C.** Keep the schemas of the active publication, and keep replaced schemas for a timed grace period, as Serve keeps replaced comparison files. Then use B. Effort: Medium.
  - **D.** State the inherited rule: a missing schema fails the route until the next refresh, and **Try again** on a failed schema runs the publication refresh. No schema stays. Effort: Small.
  - **E.** Keep each schema that an earlier publication of the process named in one store, carried forward as Serve carries its recent details, and bounded by bytes, for example 8 MiB, about 3,270 schemas of the mean size on conductive. Evict the oldest first, and use D after an eviction. Effort: Small.
- **Left out:**
  - Keeping only the schemas of the preceding publication. Serve also publishes after a usage completion and after Changes evidence, in `crates/mokly-server/src/detail_publication.rs:19-25`, so one edit can already drop the old schema.
  - A family answer in Serve that holds the schema. Milestone 7 makes `build` and Serve share one encoder, so this shape belongs to item 6 E and G, not to Serve alone.
  - A retention rule for each reader. The event stream only sends, and Serve keeps no revision for each reader, in `crates/mokly-server/src/publication.rs:32-38`.
- **Wider fix:** B, as one viewer rule: when the installed index names a file that Serve no longer holds, the shell refreshes the publication once. Item 6 E, F or G removes the class for schemas.
- **Previous examples:** Serve keeps replaced comparison files for 60 idle seconds, in "Generation And Serving" of `docs/protocol/mokly-comparison-serving.md:47-50`. That timed rule matches option C.
- **Related:** Item 6: under its options E, F and G no schema file can go missing, so this item goes away. Under its option C, B here is Small. Under its options A, B and D, B here also needs the dependent request, so E is best.
- **Recommendation:** B under item 6 C, changed from E by the second options check of 2026-11-30. It reuses the refresh that the shell already runs after a stale render, and it needs no Serve store. Under item 6 A, B or D, E stays best.
- **Action:** ask the user, because the best option depends on the open answer to item 6.
- **Decision:** B, chosen by the user on 2026-12-01: "9 = B". Under the answer 6 E no schema file exists, so no schema can go missing, and B needs no change.

### 10. The host CORS rule lists paths one by one

- **Severity:** Medium. **Effort:** Small.
- **Source:** Review: the wider fix of finding 15 of the plan review of 2026-11-30.
- **Category:** Docs or spec.
- **Location:** `docs/protocol/mokly-export-delivery.md:104-113` and `docs/protocol/mokly-viewer-namespace.md:68-76`.
- **Background:**
  - A static catalogue can run on its own origin while an embedded viewer runs on the app origin. The host must send cross-origin headers on the paths that the viewer reads.
  - The host rule names a list of paths. The fix of the plan review adds the schema path to that list, keeps one copy of the list, and adds a step for hosts to the upgrade guide.
  - The deployment file of #224 needed the same host change. So each new public path makes every cross-origin host change its configuration again.
  - The static output holds only public files, the catalogue uses a dedicated origin, and every fetch omits credentials. The catalogue origin of Mokly Cloud already sends the headers on every response, under `docs/protocol/cloud/catalogue-delivery.md:28-33`.
- **Problem:** The host rule grows with each new public path, and a host that follows an older list blocks the new reads.
- **Impact if no action:** Each later public path repeats the host change and the risk of a blocked read.
- **Root question:** How does a cross-origin static host keep serving every file that the embedded viewer reads, also after a format change adds a path?
- **Options:**
  - **A.** Keep the path list, with the schema path, as the plan now does. Effort: Small.
  - **B.** Replace the path list with one rule for the dedicated catalogue origin: send `Access-Control-Allow-Origin` with the exact app origin, `Vary: Origin` and `nosniff` on every response. The upgrade guide gives hosts the one change. Effort: Small.
- **Left out:** Fewer than three approaches are real: the host lists paths or covers the origin, and a proxy in the embedding app adds a server to a static export.
- **Wider fix:** B.
- **Previous examples:** #224 added the deployment file to the host list.
- **Recommendation:** B. A later public file then needs no host change, and the static output holds no file that the rule must protect.
- **Action:** ask the user, because B changes a requirement of the published host contract.
- **Decision:** B, chosen by the user on 2026-11-30: "10 = B".

### 11. Removed entries show Retry and Try again

- **Severity:** Low. **Effort:** Small.
- **Source:** Implementation: the Milestone 1 mockups of 2026-12-01. The options check of 2026-12-01 added D and E, and it corrected the Background.
- **Category:** UX wording.
- **Location:** `examples/basic/specs/design/canvas/outcomes/parts/removed_stage.tsx:40`, `packages/viewer/src/previews/copy.ts:6` and `docs/protocol/mokly-removed-previews.md:66-69`.
- **Terms:**
  - **Removed entry:** an entry that a pull request deletes. The viewer shows its previous version from the comparison generation, with the status Removed.
  - **Recovery focus rule:** the rule of `docs/protocol/mokly-viewer.md:103-123`, decided on 2026-11-20, that moves keyboard focus after each Try again of the shell.
- **Background:**
  - When the previous version of a removed entry fails to load, the stage shows "Previous version unavailable" and Retry, as `docs/protocol/mokly-removed-previews.md:66-69` requires. The label is `PREVIEW_UNAVAILABLE.retry.label` in `packages/viewer/src/previews/copy.ts`. It came with #98, and no recorded user decision chose it.
  - Under item 4 D, Inspect's head of a removed entry waits for its historical file. The Milestone 1 mockups give a failed head the line "Description couldn’t be loaded." and Try again, as Props and Usage say.
  - A removed screen's stage reads its frames from the historical file, so its stage and its head fail together, and both buttons load that file again, in `packages/viewer/src/previews/request.ts:105-135` and `packages/viewer/src/shell/use_removed_preview.ts:95-120`.
  - A removed page or document loads its preview from `previews/{path}/index.json`, apart from its historical file. There Retry repeats the preview request, and Try again repeats the request for the historical file.
  - Every other recovery of the shell and of the cloud app says Try again. The recovery focus rule names each Try again, so it leaves out this Retry, as `plans/follow-ups/removed-preview-retry-focus.md` records.
- **Problem:** A removed screen shows two labels for one action. On every removed entry, the stage gives its recovery a label that no other failure uses.
- **Impact if no action:** A reader can think that Retry and Try again do different things, and the removed stage's recovery stays outside the focus rule.
- **Root question:** Which label does the shell give the action that repeats a failed load?
- **Shared assumptions:**
  - The failed head offers its own action. Source: the Milestone 1 mockups. It holds, because on a removed page or document no other button repeats the request for the historical file. Every option keeps it.
  - Each failure state sets its own recovery label. Source: the code, `packages/ui/src/empty-state/empty-state.tsx:37-45` and six components that hold the label as a literal. E drops it.
  - The removed stage's recovery stays outside the recovery focus rule. Source: the decision of 2026-11-20 in `docs/protocol/mokly-viewer.md:120-123`, whose only reason is the different label. D and E drop it.
- **Options:**
  - **A.** Keep both labels. Effort: Small.
  - **B.** The head says Retry on a removed entry. The package head state then takes its label from the viewer, and the head's action also stays outside the focus rule. Effort: Small.
  - **C.** The removed stage says Try again, as every other failure does. This changes the label that `mokly-removed-previews.md:66-69` and `:183-184` require, the viewer copy and its tests, the removed mockups, the design inventory pages, and `tests/fixtures/design/expectations.json:1526` and `:1567`. Effort: Small.
  - **D.** C, and the removed stage's Try again follows the recovery focus rule. Apply option A of `plans/follow-ups/removed-preview-retry-focus.md` in `packages/viewer/src/shell/canvas_removed.tsx`, add its row to the table of `docs/protocol/mokly-viewer.md:118-125`, and delete that follow-up item. Effort: Small.
  - **E.** D, and `@mokly/ui` owns the recovery label. One package recovery action takes the handler or the address and always draws Try again, for `StageFailure`, the catalogue failure of `ShellLayout`, `ComparisonStage`, the failure line of `PreviewFrame`, `UsageStatus`, `PropsStatus`, the new head line and `PreviewUnavailable`. The label constants of the viewer and of the design catalogue go. Effort: Medium.
- **Left out:**
  - A failed head without a button on a removed entry. It breaks the copy rule that an error gives its recovery action, because on a removed page or document the stage's Retry repeats only the preview request.
  - The display text of removed records kept in the index, so that a removed head never waits. It breaks the answer 4 D.
- **Wider fix:** E. No failure state can then choose its own label. C and D must know the one label that differs, so they are direct fixes.
- **Previous examples:** The deleted item `removed-preview-retry-focus.md`: the focus decision of 2026-11-20 named each Try again of the shell, so it left out this Retry.
- **Related:** The deleted item `removed-preview-retry-focus.md`: D applied it and deleted it. `plans/follow-ups/removed-preview-copy-repeats-title.md`: the body of the same stage repeats its title.
- **Recommendation:** D, changed from C by the options check of 2026-12-01. One label then holds everywhere, and the removed stage's Try again moves focus as each other Try again does. E best protects the codebase, at a Medium cost outside the purpose of this plan.
- **Action:** ask the user, because C, D and E change the Retry label that `docs/protocol/mokly-removed-previews.md:66-69` requires, and no recorded decision covers it.
- **Answer:** D, 2026-12-05: "11 = D - but add mokly change as a follow up". Milestone 12 changes the mockups and Milestone 4 the product. Option E, one recovery action of `@mokly/ui` that always draws Try again, is the follow-up item `plans/follow-ups/recovery-label-owned-by-ui.md`.

### 12. Milestone 9 repeats work that `main` shipped

- **Severity:** Medium. **Effort:** Small.
- **Source:** Implementation: the merge of `main` at `5cec8d4f2` and `da5f1e671` on 2026-12-02 brought #667 and #671. A read-only check of each Milestone 9 task against the merged code, on 2026-12-02, gave the facts below.
- **Category:** Process.
- **Location:** `plans/smaller-catalogue-json.md` (Milestone 9), `plans/follow-ups/unread-comparison-snapshots.md`, `plans/follow-ups/snapshot-resource-copies.md`
- **Terms:**
  - **Snapshot files:** the copies of pages that a build with Changes writes, so that a comparison can show the "before" and "after" side.
- **Background:**
  - Milestone 9 applies your answer 5 C of 2026-11-28: a pull request writes snapshot files only where a reader opens them.
  - On 2026-12-02 `main` merged #667 under your decision of 2026-11-30: no build writes "after" copies, and an unchanged view gets no "before" copy. #671 skips renders that the comparison already proved. Release 0.25.0 ships this layout.
  - On a large Conductive pull request, #667 cut the output from 26,017 to 11,645 files. That is about 96% of the saving that 5 C aimed for.
  - Three of the 16 tasks of Milestone 9 are done by `main`, two are no longer needed, and one conflicts with your later decisions: Milestone 9 kept the "after" copies in `mokly build`.
- **Problem:** Milestone 9 repeats shipped work. What remains is unbuilt: a filter for some "before" copies, copying only the resources that kept pages use (about 638 files on that pull request, about 51 MB by estimate), and one browser test. `main`'s protocol now keeps every equal resource.
- **Impact if no action:** Milestone 9 stays blocked, and Milestones 10 and 11 depend on it, so the plan cannot finish. Milestone 8 also waits for an answer: `plans/follow-ups/detail-readers-copy-shared-records.md`.
- **Root question:** How much of the snapshot work of answer 5 C should this plan still build, now that `main` shipped most of it?
- **Options:**
  - **A.** Narrow Milestone 9 to the rest of 5 C: the filter, the resource rule and the browser test. The resource rule changes a protocol decision of `main`. A missed resource gives a wrong "before" pane with no error. Effort: Large.
  - **B.** End Milestone 9 here. Move the rest to the existing follow-up items for unread snapshots and snapshot resources. Keep only the text corrections in this plan. The 638-file saving waits. Effort: Small.
  - **C.** Build only the case where nothing compares: when no view compares and no entry is removed, write no snapshot files at all. It gives all of the measured remaining saving. Effort: Medium.
- **Left out:** Keeping Milestone 9 as written repeats #667 and reverses your decisions of 2026-11-30 and 2026-12-02, which removed the "after" copies from every build.
- **Wider fix:** None. This is a question of plan scope.
- **Previous examples:** None found.
- **Recommendation:** B. #667 already gives about 96% of the saving, and the rest no longer has to ship with index 11, because a layout change takes no format number since your decision of 2026-12-01. Choose C if you want 5 C's "no snapshot file" result in this plan.
- **Action:** ask the user, because B narrows the scope that you chose in item 1 B and answer 5 C, and no recorded decision covers that change.

## Plan Review

- 2026-11-30, round 1, on `92051dabe`: the first-pass review found 9 findings. A fresh check of each confirmed 8 and removed 1. The fixes are in this plan:
  - A removed entry keeps its own identity, its own usage lists and its own schema fields, in a historical file without `revision`.
  - The usage lists sit once in the head of each file.
  - Each pane side has one root, which gives the address and the rule that admits it.
  - Serve keeps the payload of a family whose content did not change.
  - The stored-index read keeps an older version apart from invalid data, for the screens list and the check.
  - The row 7 figures come from a valid encoding that decodes every family.
  - The moved display text joins every routed kind, and the inspector head reads its own state.
- The removed finding said that `plans/README.md` repeats the plan status. A recorded user decision keeps that index, in `plans/privacy-retention-alignment.md`.
- Item 6 is the finding that waits for the user.
- 2026-11-30, round 2, on `0d9e53873`: the re-review found 8 findings, and a fresh check confirmed all 8. The fixes are in this plan:
  - Each view lists its instances by saved order, then by key, and one shared reader fixture proves every rebuilt field in both languages.
  - The readers resolve positions without recursion and stop on a bad position or a cycle.
  - The cloud app tests upload a typed capture of real `publish` output.
  - One list of public paths serves the host rule, and the schema path joins it and the route tables.
  - The upload figures give one sent estimate for each receiver, and the post-merge follow-up measures them.
- Items 7 to 10 wait for the user: three findings whose recommended option changes a rule in force or adds a new rule at a boundary, and one wider fix of a class that occurred twice.
- 2026-11-30: the user answered 7 B, 8 D and 10 B, and asked why the schema cannot go in the family file. Option E of item 6 brings that approach back from Left out.
- 2026-11-30: a second options check of items 6 and 9 corrected the figures of option E, added options F and G to item 6, and changed the recommendations to G for item 6 and to B under 6 C for item 9. Its report is in `.context/smaller-catalogue-json/options-check-item6-report.md`.
- 2026-12-01: the user answered 6 E and 9 B. Each screen family file holds its own schema, so the plan has no schema file, and item 9 needs no change. Row 8 of the table measures the answer.
- 2026-12-03: the user answered item 12 with C: "26 = C". Milestone 9 builds only the case where nothing compares and nothing is removed, in which the build writes no file into the comparison generation. The rest of item 5 C moves to `plans/follow-ups/unread-comparison-snapshots.md`.
- 2026-12-05: the user answered item 11 with D: "11 = D - but add mokly change as a follow up". The removed stage says Try again, as every other failure does, and its Try again follows the recovery focus rule. I read "mokly change" as option E, the change in `@mokly/ui`, which the recommendation called the best protection at a cost outside this plan, and I told the user that reading. E is the follow-up item `plans/follow-ups/recovery-label-owned-by-ui.md`.
- 2026-12-05: the user also answered three follow-up items that the reviews of this plan raised: C for `plans/follow-ups/detail-readers-copy-shared-records.md` ("16 = C"), which Milestone 8 applies; C for `plans/follow-ups/fence-page-omits-path-and-kind.md` ("18 = C"), which the primary branch applies in its documentation; and C for `plans/follow-ups/preview-plan-smoke-start-wait-too-short.md` ("12 = C"), which its own branch into `main` applies.
  - 16 C: the Rust readers keep the record table and the head of a family file once, look up the records of a view only when a caller reads that view, and check each record once. The other options: A rejects a file above a predicted memory budget, a rejection of files that the format allows. B shares each decoded record between the views that name it and keeps the head copies and the repeated checks. D makes the expanded size a format rule, with a build error and an upload rejection. E is B with a shared head too. Reason: memory and work stay in proportion to the file, also after the decoder rewrite of Milestone 8. The answer changes the API of the Rust readers, whose only planned product caller is the receiver.
  - 18 C: the viewer keeps its `path` and `kind` checks of a detail file against the index, and the fence page states them once, for both file shapes. The viewer page links that section in place of its copy. The other options: A states the checks on both pages. B removes the two checks for family files, a rejection that `main` makes. Reason: the checks cost two comparisons, never reject a file that Mokly wrote, and stop a `kind` that differs from the index.
- 2026-12-09: the user answered the six follow-up items that needed action before the merge: "27 = C (D as follow up)", "24 = C", "33 = C", "47 = C", "50 = D" and "51 = C (D as a follow up)". The items are `generation-rule-keeps-unread-files.md` (27, now `shown-view-rule-has-two-copies.md`), `index-types-allow-mixed-records.md` (24), `record-positions-share-one-number-type.md` (33), `index-carries-unused-order-fields.md` (47), `record-position-text-rule.md` (50) and `size-warning-subject-and-message.md` (51, now `warning-subject-type-picked-by-hand.md`). Milestone 14 builds the six answers before the merge, and option D of items 27 and 51 each becomes a follow-up item with `fix after merge`. On item 17, `static-tabs-mix-held-details.md`, the user said "don't worry about 17 for now then". It stays a follow-up item with `decide after merge`, and the fixed-address change of workspace W-488, option B of the item, can close it.
  - 24 C: each of the four current parent and variant structs of `crates/mokly-model/src/public_visual.rs` gets an always-absent marker field, so that the generated parent and variant types exclude each other. The other options: A and B fix only the test helper `treeRecord`, and B was applied on 2026-12-02. D builds the test records from the protocol fixture. Reason: one Rust change closes the gap for each caller of the published current types. The answer approves a new build error. In a project without `exactOptionalPropertyTypes`, a read that narrows a record with `in` and passes the value on as a string fails to compile.
  - 33 C: the generated types give each record table its own branded position type, and the viewer decoder has one lookup for each table. A type test shows that a position of the wrong table fails the typecheck. The other options: A changes nothing. B gives each table its own lookup in the decoder only, with no change to the published types. Reason: it checks every position field at compile time with one Rust change. The answer approves a new build error: code that writes a plain number into a position fails to compile.
  - 47 C: index 11 has no `order` in the folder nodes and no `treeOrder` in the read model, and no reader gets a new rejection. The lenient reader ignores the two fields. The strict reader refuses them, as it refuses every unknown field. The other options: A keeps both fields as the record of the authored order. B removes them and makes the decoder reject them. D keeps them and removes the three `treeOrder` checks of the viewer. Reason: it removes two fields that no reader uses while the format can still change without a new version, and it adds no stricter validation.
  - 50 D: a record position is a whole JSON number, in a view and in a record. The viewer fails the page for every other value, also for a whole number written as text, which it accepted before. The rule has one home in `docs/protocol/mokly-component-usage-records.md`, and the other pages link it. The other options: A states only that an invalid value fails its page. B makes the text tolerance a promise. C is the rejection without the one home. E fails only the page when the positions of a view are not an array. F writes the rule in one home with no promise for text. Reason: the format, the Rust readers and the viewer share one whole-number rule in one home. No release and no build of `main` has the text tolerance, so no host loses a file. The answer approves a new rejection: the viewer fails the page of a position written as text.
  - 27 C: the build sets the eligible flags to what a reader can select. A component's Mobile view gets `eligible: false`, the record and detail flags follow the views that the frames show, and the detail keeps its flag for an affected screen. The folder rule of the comparison generation does not change. D, one rule of the shown views for the build and the viewer, is the follow-up item `shown-view-rule-has-two-copies.md`. The other options: A keeps the rule and corrects the protocol, so the unread files stay. B lets the build keep a second copy of the viewer's rule. E shows the Mobile views in each variant set row, a product change. Reason: it corrects the flags at their source, and it costs least before a release writes index 11.
  - 51 C: a component family gets the `component` subject, one shared function in `mokly-catalogue` builds the `detail-size` warning for both places that make it, and the page states the subject and the message. D, one rule of the subject type for every warning about an entry, is the follow-up item `warning-subject-type-picked-by-hand.md`. It also changes the subject of `props-not-data` and `storybook-parameter-ignored` for a component, which the protocol pages state as pending. The other options: A keeps the `entry` subject for a component family. B lets each place choose the subject type. E adds a Serve message for a family above 64 MiB. Reason: it states the subject and the message once in the code and once on the page, and it fixes the subject of a component family.
- 2026-12-10: the user answered "1 = A" to a question of the final checks before the plan's deletion: the change keeps its deletion of public items of the unpublished `mokly-model` crate that no code in the repository uses. The items are `FRAME_PROBE_WIRE`, which said 3 while the frame probe wire is version 6, `CatalogueRecord::path` and `CatalogueRecord::set_detail_id`, the `Deserialize` impl and the `Clone`, `Debug` and `Serialize` derives of `CatalogueRecord`, and the `Deserialize` derives of `DetailEntry`, `DetailView` and `Workspace`. The question came up because the crate README offers the crate to outside receivers through a Git dependency, so their status as dead code was in doubt, and the follow-up item on `main` about the constant said that its deletion needs the user's approval. The other options: B restores each item, with `FRAME_PROBE_WIRE` at 6. C restores each item with a deprecation mark and deletes them in a later change. Reason: nothing in the repository uses the items, the constant gave a wrong version, and an outside receiver pins a commit, so it chooses when it takes the change.

## Design Calls

Each call is mine, made on 2026-11-30 under the decision test, unless it gives another date.

- `controlOrder` moves with its controls, into the family file of a screen or a component. Reason: no component variant of conductive has an order that differs from its parent's.
- Each reader decodes the encoded shape into today's in-memory types. Reason: the render answer, the frame adapters, inspection and Changes keep their inputs. W-404 made this call on 2026-11-28. On 2026-12-05 the user chose option C of `plans/follow-ups/detail-readers-copy-shared-records.md` for the Rust readers, whose result none of those four inputs reads: the result keeps the record table and the head once, gives the records of a view only when a caller reads that view, and checks each record once. The viewer's `decodeEntryDetail` keeps the call.
- The shell model joins each moved field onto its record with an `omitted` state until the detail holds it. Reason: Props keeps its loading line and **Try again**. W-404 made this call on 2026-11-28.
- A removed entry keeps one file in its comparison generation, as a family of one. Reason: a generation never changes after it is written, and a current family file changes with each Serve revision.
- The index and detail fixtures take names without a format number, and the capture and smoke tools read one generated record of the accepted versions. Reason: each version raise renamed them by hand. W-404 made these calls on 2026-11-28.
- Artifact versions, 2026-12-09, replaces the generated record of the call above: the capture and smoke tools read the versions of the envelope, the marker and the index from the Plan fixture `crates/mkc-mokly-contract/fixtures/plan.tar.gz`, through `scripts/cloud/publication_artifact_versions.py`. The version record `artifact-versions.json` that Milestone 3 added, and the example that wrote it, are gone. Reason: the fixture drift check and the dogfood test of the contract crate already prove these versions, and the receiver accepts one version of each artifact, so a second record could only go stale. Cost: the tools take the versions that the producer writes as the accepted versions, which is correct only while the receiver accepts one version of each artifact. The fix branch of the final review applies it.
- The milestones that change `crates/mokly-static` or `crates/mokly-publish` start from `main` with #629 merged in. Reason: W-403 was archived on 2026-11-30 without a pull request, and #629 of W-434 rewrote the output stage that these milestones change. W-432 changes `crates/mokly-static/src/assembly.rs` on its own branch, so the later of the two branches merges the other. W-404 first made this call on 2026-11-27, for the pull request of W-403. I changed it on 2026-12-01.
- The check of the result builds conductive at `154b2fe26` with the workspace CLI, in a scratch clone under `.context/`. Reason: on 2026-11-28 the user asked for no change in conductive. The check ran the workspace CLI built with Cargo's release profile, the profile of the npm packages, not with the debug profile of `npm run build`. Reason: in the check of Milestone 8, a debug build ran out of memory on a computer with 7 GB of memory. The primary orchestrator made this call on 2026-12-08, in the brief of Milestone 10.
- The fixture generator and the live smoke check the real `publish` output, which a refused `publish` leaves in its private directory. Reason: under item 5 C of W-404, `mokly build` and `mokly publish` write different outputs, and each check must prove the bytes of its own command. W-404 made this call on 2026-11-28. The reason no longer holds, because since #667 `build` and `publish` write the same files. So the fixture generator keeps the `build` output as the complete export and proves that the `publish` Plan declares the same files, and the live smoke compares the served files with a strict `build` of the same commit, as the design call on answer 5 C says.
- The Share panel change of item 3 E needs no mockup. Reason: it shows the state that a publication without a comparison already shows.
- The family file groups its tables under `records`. Reason: the head, the tables and the entries stay three parts, the decoder takes the tables as one input, and a flat `slots` would clash with a component's own declared `slots`. The wrapper costs 12 bytes for each file. The user confirmed the call on 2026-11-30: "ok, keep records as designed".
- A historical file carries its own prop schema, controls and control order, also for a variant. Reason: the files of a generation never change, and a removed component variant still shows its saved props as a row of its current parent.
- While the moved fields are omitted, one line where the description goes stands for all three, and the rationale section and the Related docs row show only when the detail arrives. Reason: the index cannot say whether an entry has a rationale or related docs, so a waiting section could stand for nothing. The Milestone 1 mockups made this call on 2026-12-01.
- The rules of the entry detail moved from `mokly-shell-delivery.md` to the new page `docs/protocol/mokly-entry-details.md`, and the document key rules stayed in shell delivery. Reason: shell delivery had 245 of its 250 lines. The Milestone 2 delegate made this call on 2026-12-01.
- The generation rule of item 5 C of W-404 lived in `docs/protocol/mokly-changes-serving.md`, and comparison serving linked it, and the decision text of item 6 E lives once, in `docs/protocol/mokly-component-controls.md`. Reason: each page then stays within its cap, and each rule has one home. The Milestone 2 delegate made this call on 2026-12-01. The merge of `main` on 2026-12-02 reversed the first part: the before side rule of #667 lives in `docs/protocol/mokly-comparison-serving.md`, under "Before Side Of A Build", and changes serving links it, so each rule still has one home.
- An encoded view lists its slots by key and its ranges in tree order, as today. Reason: the plan gives only the order of the instances, and today's order keeps identical inputs as identical bytes. The Milestone 2 delegate made this call on 2026-12-01.
- The runbooks carry no status line, and the receiver rule of the upload exchange carries none, because Mokly Cloud already meets it. Reason: the `documentation` skill allows status lines only on protocol, architecture and README pages. The Milestone 2 delegate made this call on 2026-12-01.
- Milestone 3 renames `EntryDetailV4` to `EntryDetailV5` in Rust, in the generated types and in the viewer API. Reason: #224 renamed `EntryDetailV3` with its version raise. I made this call on 2026-12-01.
- After the action of the failed head, focus moves to the description, or to the entry's title when the entry has none. Reason: the decision of 2026-11-20 says that a reader always finds the recovery, and the title is the one target that every entry has. I made this call on 2026-12-01.
- On 2026-12-01 the 426 text read "Update Mokly to a release newer than 0.24.0, then publish again." Item 8 A of W-404 chose text that names the last release that the receiver refuses. Release 0.24.0 shipped that day and was the newest release that wrote index 9. The design call of 2026-12-02 updates the text.
- Milestone 2 deletes `plans/follow-ups/removed-detail-generation-field.md`. Reason: its two pages disagreed on a `generation` field of the removed detail, and Milestone 2 states that a historical file carries none, as the code and the approved design say. I made this call on 2026-12-01.
- A record names an instance by the position of the first table record with that key. Reason: a key leaves out the props, so every record of one instance computes the same key, and one name for each instance lets the most records share.
- Each milestone that removes an export of a released package names it in `docs/guides/start/upgrade.md` in the same change, and Milestone 10 folds these lines into its upgrade section. Milestone 6 names `UsageLink`. Reason: the export ratchet of the repository suite fails until the guide names each removed export, and #224 did the same for `EntryDetailV3`. I made this call on 2026-12-01.
- The cutover includes a desktop release that holds the merge commit. Reason: the desktop shell ships the web export inside its package, so an installed shell keeps the viewer of its own release and opens the version error for every index 11 publication until it updates. I made this call on 2026-12-01.
- The commit that completes a milestone removes or narrows each status line that links it, and corrects each rule on another page that the new behaviour contradicts. Each open milestone names this in a TODO. Reason: Milestone 3 left 26 status lines and Milestone 5 left one, and the review of Milestone 5 found a retry rule that its behaviour overrides. I made this call on 2026-12-01.
- Milestone 6 names its row `UsageRow`, with the counts `instances` and `views`, the names that `@mokly/ui/usage-list` already uses. One grouping function in `mokly-model` writes both lists. A Used by row groups with `comparisonEligible: false`, and the comparison projection sets each row's eligibility from its consumer, as it did for links. The readers reject a zero count, because a row stands for at least one use. The readers do not check that the groups of a list are distinct, because the lenient reader ignores unknown fields, so a later group field could make two valid rows look equal. The Milestone 6 orchestrator made these calls on 2026-12-01.

- On 2026-12-02 this plan renumbered its catalogue index to version 11. On the same day #646 (`a52bb078a`) merged to `main`. It used index 10 to keep folders with their own page as folder rows, limit entry children to variants, and allow a folder record to set `title`. Release pull request #653 prepares Mokly 0.25.0 with that index 10. The receiver of index 11 directs users to update Mokly to a release newer than 0.25.0. This plan uses entry detail 5 because `main` still writes entry detail 4. After the merge from `main`, index 11 will include both format changes.
- On 2026-12-03 the merge of `main` at `68a6f6904` kept the folder rules of index 10 and the smaller records of index 11. The current Storybook component parent and variant records carry `story` through `CatalogueComponentFields`. Storybook entries use entry detail 5, one file per family. Mokly 0.25.1 is the newest release that writes index 10. The 426 message now directs users to a release newer than 0.25.1. The cloud build runner keeps its 0.25.0 CLI floor until a release writes index 11.
- On answer 5 C of W-404: three later user decisions on `main` replace three of its parts. Reason: each decision is newer than the answer of 2026-11-28.
  - `mokly build` keeps no after side, also for generic hosts. The decision of 2026-11-30, option B of "How the build stops repeating pages" in W-440, lets no build write an after snapshot, and #667 built it. The decision of 2026-12-02, option C of `plans/follow-ups/static-pane-deployment-mix.md`, gives each static deployment its own fixed addresses as its own change, and that item rejects restoring the after copies.
  - No index field names the after source. Decision 2 A of 2026-12-01, in the deleted plan "Comparison copies by reference" of #667, gives a layout change no format number, and the viewer picks the after source from the delivery mode.
  - The checks need no capture of the real `publish` output, because under the decision of 2026-11-30 `build` and `publish` write the same comparison files.
  - The rest of answer 5 C, before snapshots and before resources only for the documents that a reader can open, needs no format number. The rest of Milestone 9 waits for the user's answer on its scope. I made this call on 2026-12-02. On 2026-12-03 the user answered item 12 with C.
- Milestone 9 depends on Milestone 7, not on Milestone 8. Reason: under the answer C to item 12 it changes no index or detail type, so it can run while Milestone 8 waits for `plans/follow-ups/detail-readers-copy-shared-records.md`. The fixture changes of the two milestones merge by regeneration. I made this call on 2026-12-03. The user answered that item with C on 2026-12-05, so Milestone 8 can start.
- The private-comparison step of `packages/app/src/_tests_/viewer/access.spec.ts`, which does not wait for the after read of #667, moves to a follow-up item that Milestone 9 writes. Reason: it tests behaviour of #667 that this plan no longer builds, and `tests/client_snapshot_presentations.test.ts` already checks that the pinned after read sends no credentials. I made this call on 2026-12-03.
- An empty comparison generation keeps its name in `comparisonUrl`. Reason: the viewer decides from `comparisonUrl` whether a build has a comparison, at `packages/viewer/src/shell/public_workspace.ts:73` and `packages/viewer/src/shell/projection.ts:25`, so a null value would change what the Changes view shows. I made this call on 2026-12-03.
- A pull-request build also keeps its generation when the index marks a ready view of a current screen or component, or a current component record, with `comparison.eligible: true`. This adds a third case to the two that Milestone 9 names: a current entry detail with `workspace.comparisonEligible: true`, and a removed entry. Reason: the viewer decides that a row compares from these index flags when they cover the shown views, in `packages/viewer/src/shell/view_status.ts:37-71` and `packages/viewer/src/shell/public_workspace.ts:164-175` and `:192-209`. It reads the detail flag only as the fallback when they do not, and for a row whose unmodified views use a changed component that its detail names, in `packages/viewer/src/shell/workspace_views.ts:115-123`. In `build` every render reports its usage, so `workspaces` in `crates/mokly-model/src/projection_usage.rs:104-114` gives each current screen and component detail a workspace, but no rule ties the detail flag to the index flags, so the rule reads both, as the viewer does. A reason of 2026-12-03, that a detail omits its workspace while the usage of a view is not ready, holds only in Serve, and the primary branch corrected it on 2026-12-08. The reader check of Milestone 9 found no other reader of a generation file: moved and case-renamed entries, nested frames, pages, Markdown documents, use cases, Storybook entries and Mokly Cloud open none outside these cases. The Milestone 9 orchestrator made this call on 2026-12-03, from the reader check of its delegate.
- On 2026-12-08 the merge of the primary branch at `435b3a07e` brought #734, the one view pass of `mokly build` and `mokly publish` with Changes. The pass writes each before document that differs from its current page into the pending generation while it runs, so the rule of Milestone 9 can no longer stop the writes before they start. The port keeps the pass as it is. At the end, when the comparison removes no entry and no row compares, the build sets the `sameDocument` markers of the equal views, discards the pending generation, and names the empty generation, so that no file of the pass reaches the output. The markers come from the same loop that sets them when the generation keeps its files. Reason: the flags of the rule are known only after every view of the pass compares, so a decision before the pass writes cannot exist. Holding the differing documents until the end would break the memory bound of the pass, and the pending generation already holds them on disk, so discarding it costs no extra memory or render, and the order and the failure rule of the pass stay. I made this call on 2026-12-08.
- The mockup part of answer 11 D goes into a new mockup milestone, Milestone 12, which Milestone 4 depends on. Reason: Milestone 1 is complete, a completed milestone is not reopened, and a UI milestone holds no mockup work. I made this call on 2026-12-05.
- Milestone 8 applies answer C of `plans/follow-ups/detail-readers-copy-shared-records.md` with its decoder rewrite. Reason: the rewrite changes the same reader code, and the item recommends that C land with it, before this plan merges into `main`. I made this call on 2026-12-05.
- Answer C of `plans/follow-ups/fence-page-omits-path-and-kind.md` changes the documentation on the primary branch, in no milestone. Reason: the viewer keeps its checks, so only the fence page, the viewer page, the comment of `fenceDetail` and the fence sentence of this plan change. I made this call on 2026-12-05.
- Answer C of `plans/follow-ups/preview-plan-smoke-start-wait-too-short.md` runs as its own pull request into `main`, from workspace W-580. Reason: it does not depend on the format change, and every branch gets the longer start wait sooner. I made this call on 2026-12-05.
- The Milestone 8 orchestrator made these calls on 2026-12-08, before the code of the milestone, under answer C of `plans/follow-ups/detail-readers-copy-shared-records.md`:
  - Encoded records: the record table uses new wire types, and the in-memory record types stay. `DetailInstanceRecord` holds `id`, `componentId`, `owner`, the optional `slot` and `props`. `DetailSlotRecord` holds `instance`, `name`, `owner` and the optional `sourceSlot`. `DetailRangeRecord` holds `id`, `target` and the optional `parentId`, as today. An owner is `{ kind: "entry" }` or `{ kind: "instance", instance }`, and a range target is `{ kind: "instance", instance }`, `{ kind: "slot", slot }` or `{ kind: "root" }`. `instance`, `slot` and `sourceSlot` hold zero-based positions in `records.instances` and `records.slots`. Reason: the in-memory fields that end in `Key` hold keys, so a position field without that ending cannot be read as a key, and Changes, the render answer and the frame adapters keep their in-memory types.
  - Encoder: it interns each record by its fields without `order` and `source`, with the key that each reference names, in the first-seen order of the Design. Then it writes each reference as the position of the first table record with that key. Reason: records that only `order` or `source` set apart then share one table record, and a position needs the whole table first.
  - Rust result: `readers::detail`, `readers::detail_lenient` and `detail_context::read` return one `DetailFileRead` for each file, in place of one `EntryDetail` for each entry. It owns the head, the record table and the entries once. The table keeps each instance as a `TableInstance`, the fields of its record with its computed `key`, owner key, slot key and `propsKey`, without `order`. It keeps each slot and range as today's `ComponentSlotRecord` and `ComponentRangeRecord` with computed keys, because neither holds a field of a view. `entries()` gives an `EntryRead` for each entry in file order. An entry gives its own fields, the schema fields and the usage lists of the head when it owns them under the placement rule, and `views()`. `ViewRead::usage()` gives `UsageRead::Pending`, `UsageRead::Unavailable`, or `UsageRead::Ready { instances, slots, ranges }`. The read builds these lists only when a caller asks for that view, and they hold references to the table, never a copy of a record. `instances` holds one `ViewInstance` for each instance of the view, in key order: its `TableInstance` and the `order` that the view gives it. `slots` and `ranges` follow key order and tree order. `FamilyValidation::new` takes the component family files as `DetailFileRead` values, and `validate_family` takes one `DetailFileRead`. Reason: answer C keeps the table and the head once, and of all the decoded fields only the `order` of an instance belongs to a view.
  - Checks: the structural read resolves each position of the file once, in the records and in the views. It computes each key and each `propsKey` once, and it decodes the props of each instance record once. It walks the key inputs, the owner instance, the receiving slot and the receiving instance, with its own stack of visiting and done marks, as `acyclic` does. It stops with `UsageReference` on a position outside its table and with `UsageCycle` on a cycle. The contextual check of `FamilyValidation` and `detail_context::read` checks the component, the id and the schema of each table record once. For each view it checks the order of the encoded instance list, one record for each key, the slot order, the references, the cycles, the slot names and the ranges, through the keys of the table. Reason: these checks of a record depend only on the record and the index, and the checks of a view then cost work in proportion to its positions.
  - The validators of in-memory values, `detail_context::validate` and `validate_with` and `usage_context::validate` and `validate_with`, keep their API, because tests of Serve and of the build check the in-memory details with them. They share each rule with the checks of `DetailFileRead`, so each rule has one implementation.
  - Test code that needs today's `EntryDetail` values from a file, such as the fixture loaders of the model and Serve tests and the round-trip tests, expands a `DetailFileRead` with a function that only the `test-support` feature and the tests of `mokly-model` compile. Reason: the expansion copies each record into each view that names it, which answer C keeps away from every product caller, and the Serve tests build their state from the fixture files.
  - `decodeEntryDetail` builds each distinct decoded record once: one slot and one range record for each table record, and one instance record for each table record and `order`. The views that hold the same decoded record share that object, and each decoded instance shares the `props` value of its table record. `packages/viewer/docs/api/README.md` states this, and a test asserts the object identity. Reason: the `order` of an instance belongs to its view, so one object for each table record cannot hold it, and one object for each reference grows the heap with the references of the file.
  - The viewer throws `DetailPositionError` for a cycle of positions too, with a message that names the cycle, so the route delivery gives the file its `failed` outcome without a change of the shell. The class keeps its export state and its name, which `plans/follow-ups/detail-position-error-not-exported.md` decides. Reason: the Design stops the route in both cases, and every option of that item keeps one class for both cases.
  - The viewer resolves the positions inside records through `recordAt` too, so it accepts a whole number written as text there as it does in a view, until the user answers `plans/follow-ups/record-position-text-rule.md`. The Rust readers keep their rejection, because their positions are `usize`.
  - Answer 50 D of 2026-12-09 replaces the sub-call above. A record position is a whole JSON number, in a view and in a record. The viewer fails the page for every other value, also for a whole number written as text, and the Rust readers refuse the file.
- On 2026-12-09 the shared skills changed at `dcd1662` of `Firna-AI/skills`. An item that can wait until after the merge and needs the user now gets `decide after merge` and stays a follow-up item with the kind Needs decision. Under that rule, no item of this plan needs the user before the merge. Each item that asked the user keeps its option letters, its choices and its recommendation for the later branch that takes it. A branch that records a new case or fact in such an item extends each option that the case reaches, because the item no longer waits for the user before the merge.
- Test converter, 2026-12-09: Milestone 13 deletes the test converter, `detail_expansion::expand` and `ViewInstance::to_record`, and moves each of its four test callers to the read API of `DetailFileRead` or to `EntryDetail` literals, with every assertion. Reason: the `plans` skill lets a user decision keep a converter only for a consumer outside the repository, and all four consumers are tests inside it. The test-only `Deserialize` derives of `DetailEntry`, `DetailView`, `Workspace` and `EntryDetail` go with it, because no test then decodes an `EntryDetail` from JSON. This call replaces the call of 2026-12-08 that kept `expand` for test code.
- Story variant controls, 2026-12-09: a component variant entry of a family file holds its own `controls` when they differ from the head's controls. One resolver in `mokly-model` and one viewer function give a family member its effective prop schema and controls. Reason: Milestone 3 dropped the per-story control hints that `main` ships and that `docs/protocol/mokly-storybook.md` requires, and the user's answer 4 F asks only for no copies. The fix branch of the final review applies it. A follow-up item holds the model change that keeps the head fields of a family once.
- Items that need action now, 2026-12-09: the check of a review of the final fixes found that three items fail "Now or after merge": `index-carries-unused-order-fields.md`, because a removal of its index fields after the first index 11 release needs a new index version, and `index-types-allow-mixed-records.md` and `record-positions-share-one-number-type.md`, because their options change public types that this plan adds to `@mokly/model`. Each keeps `ask the user` and waits for the user before the merge into `main`.
- Items that need action now, the outcome check of Milestone 11, 2026-12-09, replaces the sentence of the call of the shared skills above that no item of this plan needs the user before the merge. Seven items about this change fail "Now or after merge", and each keeps `ask the user` and waits for the user before the merge into `main`, unless the user merges with it open:
  - `static-tabs-mix-held-details.md` has the severity High. Its option A changes the deployment-check rules of four protocol pages.
  - `generation-rule-keeps-unread-files.md`, now `shown-view-rule-has-two-copies.md`, and `index-carries-unused-order-fields.md` change values or fields of index 11, which need a new index version after the first release of index 11.
  - `index-types-allow-mixed-records.md` and `record-positions-share-one-number-type.md` change public types that this plan adds to `@mokly/model`.
  - `record-position-text-rule.md` adds a rejection to the new public `decodeEntryDetail`, which then breaks files that a released viewer reads.
  - `size-warning-subject-and-message.md`, now `warning-subject-type-picked-by-hand.md`, states the subject and the message of the new `detail-size` warning, a requirement that this plan adds.
- Held-file rule, 2026-12-09: `kept-file-rule-misstated.md` gets `decide after merge`. Reason: the fence page and `withIndex` disagree in the same way on `main`, and this plan keeps the behaviour of `main`, so the merge makes nothing worse.
- Milestone 14, 2026-12-09: three branches build the answers of 2026-12-09 at the same time. One branch changes the index and detail types and the viewer's position reads (items 47, 24, 33 and 50), one the comparison flags (item 27), and one the size warning text (item 51). Reason: items 24, 33, 47 and 50 change the same Rust types, generated types and viewer decoder, so one branch takes them in order, while items 27 and 51 change other files. The branches meet only in the regenerated contract fixtures and the upgrade guide, which a merge regenerates or joins.
- Failure-state mockup copies, 2026-12-09: the status line of `examples/basic/specs/design/library/README.md` also names the stage-failure text that the failed states of Milestone 1 copy through `DetailsCard`, and `ui-state-mockup-coverage.md` keeps the fix with `decide after merge`. Reason: `DetailsCard` copied that text before this plan, and the status line marks the gap until that item builds the fix.

## Implementation Order

- Milestone 1 draws the mockups before any other work, because item 4 D changes what the inspector shows while a detail loads.
- Milestones 3 and 6 to 8 run one after the other, because each changes the index or detail types and the fixtures. Under the answer C to item 12, Milestone 9 changes neither, so it runs after Milestone 7 and beside Milestone 8, as a design call says. Milestones 4 and 5 can run beside them after Milestone 3. Milestone 12 draws the mockups of answer 11 D before Milestone 4 builds them.
- The milestones that change `crates/mokly-static` or `crates/mokly-publish` start from `main` with #629 merged in, as a design call says. Milestone 3 is the first of them. On 2026-12-01 this branch merged `main` at `bfb41cfe8`, with #629. It merged `main` again at `b267fde0e`, with #633 and #634, at `66b35ddd8`, with #639 and release 0.24.0, and at `cced4990a`, with desktop 0.4.1 and #643. On 2026-12-02 it merged `main` at `41d89192c`, with #645, and later at `da5f1e671`, with #671 and #673.
- On 2026-12-02 this branch merged `main` through `3205652bf` to `5cec8d4f2` after renumbering its catalogue index to 11. Index 11 combines the folder tree rules with the smaller JSON. The documentation merge notes are in `.context/smaller-catalogue-json/merge-main-5cec8d4f2-resolver-d.md`.
- One pull request carries every milestone, and a release follows it, as item 8 A of W-404 chose.

A rule for each milestone that changes a Rust-owned shape or the output:

- Read the `shared-types` skill.
- Run `cargo xtask generate-types` after the shape change and before its TypeScript readers change.
- Run `cargo xtask mokly-fixtures` after the producer change, and commit both outputs.
- Name each export that the change removes from a released package in `docs/guides/start/upgrade.md`, as a design call says.
- End with `cargo xtask check-generated-types`, `cargo xtask mokly-fixtures --check` and the targeted tests.

## Milestone 1: Mockups

Tags: mockup

Depends on: none

Item 4 D moves the description, the rationale and the related docs out of the index, so the inspector head shows them only when the routed detail arrives. This milestone draws that wait for every routed kind, current and removed. No other screen changes: Props already waits for its detail, and the Share panel of item 3 E reuses an existing state.

- [x] Read the `mockups` and `product-ui` skills.
- [x] Draw the inspector head of a screen, a component and a variant while the detail loads, after it arrives, and after it fails, in `examples/basic/specs/design` with the shared design components. The title, the status and the Details rows of the index show at once.
- [x] Add the waiting and the failed state of a document and of a use case, as saved states of existing design screens, beside their appearance control and their frame selection.
- [x] Redraw `examples/basic/specs/design/canvas/loading/entry.tsx`, whose rationale says that the index gives Inspect's head at once. Check the removed heads of `canvas/outcomes/removed.tsx`, `removed-document.tsx` and `removed-variant.tsx`.
- [x] Redraw the `loading` and `failed` states of `examples/basic/specs/design/canvas/components/usage.tsx` as the family file loading and failed, because under item 2 D one file holds a component and its variants.
- [x] Add the new states to the frozen design fixtures, `tests/fixtures/design/inventory.json`, `tests/fixtures/design/adoption.json`, `tests/helpers/design_highlight.ts` and `tests/fixtures/design-library/browser-inventory.json`, and to the inventory pages `docs/protocol/mokly-shell-canvas-inventory.md`, `mokly-shell-canvas-inventory-states.md` and `mokly-shell-design-inventory.md`.
- [x] Run the mockup check named in `AGENTS.md`, the design tests and the browser design specs. Smoke-test the changed pages through `npm run dev`.
- [x] Update the design and the TODOs of this plan for each problem that the mockups show.

## Milestone 2: Documentation and protocol

Depends on: 1

State the chosen requirements before any code changes. Each page whose behaviour waits gets a status line that links the milestone that builds it.

- [x] Read the `documentation` skill.
- [x] State index version 11 and entry detail version 5 in `docs/protocol/mokly-format-versions.md` and `docs/protocol/cloud/mokly-artifact-compatibility.md`.
- [x] Replace the decision of `docs/protocol/mokly-shell-delivery.md:42-44`, which chose compression over a smaller index format, with item 4 F of W-404, item 4 D and their reasons. The page has 245 of its 250 lines, so split it when it grows.
- [x] State the index records and the moved fields in `docs/protocol/mokly-catalogue.md`, `mokly-catalogue-delivery.md` and `mokly-component-controls.md`, and the waiting inspector head of Milestone 1 in `mokly-component-inspector-design.md`. Change the rule of `docs/protocol/mokly-shell-fences.md:8-12`, which lets only the stage, Props and Usage wait for the route details.
- [x] State the current and the historical file, their identities and their fences in `docs/protocol/mokly-catalogue-serialization.md`, `mokly-shell-delivery.md`, `mokly-shell-fences.md`, `mokly-variants.md` and `mokly-removed-previews.md`. Replace the content-id decision of `mokly-catalogue-serialization.md:66-80` with item 2 D and its reason.
- [x] Restate the list rule of `docs/protocol/mokly-shell-delivery.md:159-167` for the file head, with its upload check. Restate the reuse rule of `mokly-shell-delivery.md:201-202` for family files: a family whose content does not change keeps its `detailId` and its payload, apart from `revision`.
- [x] State that each current family file holds the prop schema, the controls and the control order of its family, as item 6 E chose, in `docs/protocol/mokly-catalogue-serialization.md` and `mokly-component-controls.md`.
- [x] State the record shape of item 5 E in `docs/protocol/mokly-component-usage-records.md` and `mokly-instances.md`, and the usage rows in `mokly-live-evidence.md`. Restate the order rule of `mokly-catalogue-serialization.md:21`, "Instances and slots sort by key", and of `mokly-component-usage-records.md:43` for the encoded list. State in `mokly-component-usage-records.md:103-108` that the viewer stops on a bad position or a cycle, as an exception to "The viewer trusts the usage records".
- [x] In `docs/protocol/mokly-export-delivery.md:104-113`, replace the path list of the host rule with the origin rule of item 10 B, and state the same rule at `packages/viewer/docs/deployment/README.md:21-28`.
- [x] State the Complete answer of item 7 B as a change to the rule of `docs/protocol/cloud/publication-upload-exchange.md:165-167`. State the 64 MiB bound of a family file of item 8 D in `docs/protocol/mokly-catalogue-serialization.md`.
- [x] Move the reload rule from the index to the details in `docs/protocol/mokly-shell-delivery.md:209-217`, `mokly-live-evidence.md:5-9` and `mokly-viewer-selection.md:103`.
- [x] Correct the pages that describe a separate parent detail of a component variant, which item 2 D removes: `docs/protocol/mokly-component-explorer.md:97,110`, `mokly-export-delivery.md:126,135` and `mokly-component-controls-design.md:108`.
- [x] Add the failed head's action to the recovery focus table of `docs/protocol/mokly-viewer.md:118-125`. Where `docs/protocol/mokly-shell-design.md:212` and `mokly-component-controls-design.md:52` call a Try again action Retry, call it Try again.
- [x] State the snapshot rules of item 5 C of W-404 in `docs/protocol/mokly-changes-serving.md`, `mokly-export-delivery.md`, `mokly-comparison-panes.md`, `mokly-artifact-paths.md`, `mokly-comparison-serving.md`, `mokly-selected-comparisons.md` and `docs/protocol/cloud/catalogue-hosting.md`. State the receiver rule of an origin whose files never change in `docs/protocol/mokly-upload-exchange.md`. State the root of each pane side in `docs/protocol/mokly-comparison-panes.md`, with its Embedded Fetch Set at lines 189-200, and in `docs/protocol/cloud/catalogue-hosting.md:128-132`.
- [x] State item 6 A of W-404, and that the checks read the real `publish` output, in `docs/protocol/cloud/mokly-fixture-regeneration.md`, `docs/ops/publish-smoke.md` and `crates/mkc-mokly-contract/fixtures/README.md`.
- [x] State item 3 E in `docs/protocol/cloud/viewer-read-model.md`, and the neutral check of an older publication beside the rerequest rule of `docs/protocol/cloud/changes-check.md:189-193`. State the cutover of item 7 A of W-404 in `docs/ops/mokly-release-cutover.md`.
- [x] Update each other page that names index version 9 or entry detail version 4.
- [x] Update the follow-up items that name a changed decision: `variant-prop-schema-copies.md`, `index-room-under-file-ceiling.md`, `screens-api-reparses-index.md`, `receiver-read-model-validation.md`, `unread-comparison-snapshots.md`, `snapshot-resource-copies.md`, `skip-equal-before-snapshots.md` and `embedded-document-closures.md`.
- [x] Run `npm run format:check` and `npm test -- tests/markdown_links.test.ts`.

## Milestone 3: Index version 11

Depends on: 2

Milestones 2 and 3 first used index version 10. On 2026-12-02 this plan renumbered that format to version 11.

Rows 1, 2 and 6 of the table: the index of conductive falls from 20.8 MB to about 1.4 MB. Until Milestone 4, the inspector head shows the moved text when the detail arrives, without the drawn waiting state.

- [x] Read the `rust`, `shared-types`, `typescript` and `testing` skills.
- [x] Raise the numbers in `crates/mokly-model/src/versions.rs`, the `ts` attributes of `public_index.rs` and `public_detail.rs`, and the gates of `packages/viewer/src/catalogue/index_reader.ts` and `detail_reader.ts`.
- [x] Move `propSchema`, `props`, `controls`, the display text and the document keys from the index records of `crates/mokly-model/src/projection_records.rs` into the detail projection. Each screen detail, a variant's included, carries the prop schema, the controls and the control order, until Milestone 7 writes them once in the family head. A removed entry's detail carries its own.
- [x] Read the component schemas from the component details in `usage_schemas.rs` and `detail_context.rs`, in the strict and the lenient readers. Update the base projections of `mokly-compare`.
- [x] Run `cargo xtask generate-types`. Move each viewer reader of the moved fields to the detail. Join the moved fields onto every routed kind, current and removed, in `packages/viewer/src/catalogue/shell_model.ts`, including documents and use cases, as required typed fields with an `omitted` state. Let the stage frames read their document keys from the details.
- [x] Read the prop schema, the controls and the control order of a screen from its detail. Add a test that a screen page makes one detail request and shows the complete Props when that detail arrives.
- [x] Accept index version 11 in `crates/mkc-mokly-contract/src/index.rs`.
- [x] Give the capture and smoke tools one generated version record, and the fixtures names without a number. Apply item 6 A of W-404 to `scripts/cloud/publication_smoke_cli.py`, and item 8 A to the HTTP 426 text in `crates/mkc-api/src/upload_error.rs`, as `docs/protocol/cloud/rest-api-surface.md` states it.
- [x] Rename `EntryDetailV4` to `EntryDetailV5` in `crates/mokly-model/src/public_detail.rs`, the generated types, the viewer API and every reader, as #224 did for version 4.
- [x] Update each README that names index version 9 or entry detail version 4.
- [x] Correct `FRAME_PROBE_WIRE` in `crates/mokly-model/src/versions.rs`, which says 3 where the frame wire is version 4, or delete it if nothing reads it.
- [x] Keep an older index version apart from invalid data in the shared stored-index read, `crates/mkc-publications/src/stored_index.rs`. Let the screens list answer 503 `operation-unavailable` for an older version in `crates/mkc-api/src/viewer/service.rs`, and keep the internal error for invalid data, which the test at `crates/mkc-api/src/viewer/_tests_/service_tests.rs:182-186` checks. Let Complete, `crates/mkc-publications/src/completion.rs`, answer an older version with HTTP 426 `upload-unsupported-version` and close the attempt with the failure `unsupported-version`. Add the reason to the Complete reasons in `crates/mkc-api/src/contract/uploads.rs:115-127`, and run `cargo xtask openapi`. Keep the test `an_invalid_stored_index_fails_before_the_ready_transaction`, and add a test of a stored version 9 attempt at Complete.
- [x] Let the check render give an older version the neutral current-only result in `crates/mkc-publications/src/check_delivery.rs`, at a rerequest, at a Ready event after the deploy and at a build check. Keep the permanent failure for invalid data, and split the test at `crates/mkc-publications/src/_tests_/check_index_tests.rs:26`, which groups the two cases today.
- [x] Run `cargo xtask mokly-fixtures`, and rewrite the reader fixtures under `docs/protocol/fixtures/`.
- [x] Delete `plans/follow-ups/variant-prop-schema-copies.md` and `index-room-under-file-ceiling.md`.
- [x] Measure the index of conductive: its bytes, its nodes and its parse time.
- [x] End with the checks of the rule in Implementation Order.

## Milestone 4: Inspector head waits for its detail

Tags: ui

Depends on: 1, 3 and 12

Item 4 D: the inspector head draws the waiting, loaded and failed states of Milestone 1. Item 11 D: the removed stage's recovery says Try again, as every other failure does, and it follows the recovery focus rule.

- [x] Read the `product-ui` and `typescript` skills. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Draw the three states in `packages/ui/src/inspect-panel/inspect-head.tsx`: the waiting line with `role="status"` and the failed line with `role="alert"` and its action, where the description goes, with `focusRef`, `onRetry` and `retryHref` as `PropsStatus` and `UsageStatus` have. Take the copy of `DESCRIPTION_COPY` in `examples/basic/specs/design/canvas/loading/parts/details.tsx`, and the label Try again of the action, as answer 11 D chose. Load the package text button sheet where the head renders. Leave out the rationale section and the Related docs row until the detail arrives. Let `EntryInspectHead` in `packages/viewer/src/shell/inspect_head.tsx` read its own text state, and the route state with `useRouteDelivery()`, so that `TargetPanel` and the visual workspace get no new prop. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Add a test for each state, and a rendered test of a use case's head and of a removed entry's head, which no test covers today. Test that the head's action moves focus as the recovery focus rule of `docs/protocol/mokly-viewer.md:112-130` says. Update the comment at `tests/browser/document_pages.spec.ts:56`, which says that the head shows at once. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Change the label of the removed stage's recovery, `PREVIEW_UNAVAILABLE.retry.label` in `packages/viewer/src/previews/copy.ts`, from Retry to Try again, with its tests, among them `packages/viewer/tests/removed_preview_detail.test.tsx:110` and `tests/browser/removed_previews.spec.ts:204` on 2026-12-04. Let that Try again follow the recovery focus rule: apply option A of `plans/follow-ups/removed-preview-retry-focus.md` in `packages/viewer/src/shell/canvas_removed.tsx`, test the focus, and delete that item. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Open a screen, a component, a variant, the example document, the example tour and a removed entry of a comparison through `npm run dev`. Save screenshots under `.context/smaller-catalogue-json/`. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Remove or narrow each status line that links this milestone, and correct each rule on another page that the new behaviour contradicts. Also check each other clause of each status line that this milestone edits, and each status line whose pending behaviour this milestone builds. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.

## Milestone 5: Share panel without a screens list

Tags: ui

Depends on: 3

Item 3 E: the Share panel of an old publication hides its Screen group, as it does for a publication without a comparison.

- [x] Read the `product-ui` and `typescript` skills. Branch: `calummoore/smaller-json-milestone-5-share-panel-bfnb`.
- [x] Let the Share panel treat `operation-unavailable` from `listScreens` as no list, and hide its Screen group, in `packages/app/src/viewer/panels/share.tsx`. Branch: `calummoore/smaller-json-milestone-5-share-panel-bfnb`.
- [x] Add a test: an `operation-unavailable` list gives the panel without its Screen group, and any other failure, also a 503 with another reason such as `unavailable` or `migrations-pending`, still shows "Screens couldn’t load" with **Try again**. Branch: `calummoore/smaller-json-milestone-5-share-panel-bfnb`.
- [x] Open the Share panel of an old publication in the app, and save a screenshot under `.context/smaller-catalogue-json/`. Branch: `calummoore/smaller-json-milestone-5-share-panel-bfnb`.

## Milestone 6: Usage rows

Depends on: 3

Row 3 of the table: the details of conductive lose 72.7 MB, and the largest detail falls from 12.19 to 2.90 MB.

- [x] Write one usage row for each consumer group in `crates/mokly-model/src/projection_usage.rs` and in Serve's `changes_detail.rs`. Write the same rows for `affected` and for removed entries in `crates/mokly-compare/src/projection_workspace.rs` and `projection_removed.rs`. Branch: `calummoore/smaller-json-milestone-6-usage-rows-ateo`.
- [x] Check the rows in `detail_validation.rs` and in the lenient readers. Keep the tests that pin where the lists sit: `a_current_screen_variant_keeps_both_workspace_lists`, `a_removed_component_variant_keeps_its_parent_affected_list`, the removed-list checks of `crates/mokly-model/src/_tests_/public_reader_tests.rs` and `tests/browser/static_comparison_output.spec.ts:159`. Branch: `calummoore/smaller-json-milestone-6-usage-rows-ateo`.
- [x] Run `cargo xtask generate-types`. Move `workspace_usage.tsx`, `workspace_panel.tsx`, `public_workspace.ts` and `workspace_data.ts` to the rows, with `packages/viewer/tests/usage_rows.test.ts`. Branch: `calummoore/smaller-json-milestone-6-usage-rows-ateo`.
- [x] Run `cargo xtask mokly-fixtures`, and end with the checks of the rule in Implementation Order. Branch: `calummoore/smaller-json-milestone-6-usage-rows-ateo`.
- [x] Remove or narrow each status line that links this milestone, and correct each rule on another page that the new behaviour contradicts. The primary branch did this after the merge of #638, because the Milestone 6 brief allowed no protocol page change.

## Milestone 7: One file for each family

Depends on: 6

Row 4 of the table: the details of conductive fall from 342.8 MB in 1,746 files to 103.2 MB in 751 files. These figures leave out the screen schemas. Each screen detail carries its schema from Milestone 3, and from this milestone each screen family head holds it once, 6.2 MB more than row 4.

- [x] Write the current and the historical file in one detail encoder that `build` and Serve share, with the content id of each file. Warn when a family file passes half the 64 MiB ceiling, in `build` and in Serve, and let the build error name the family and the fix. Test the warning and the error. Write `usedBy` and `affected` once in the head of each file, and let each reader put them where they are today. Write the prop schema, the controls and the control order of a screen or a component family once in its head. Drop the `detailId` of each current variant record from the index, and keep the `detailId` and the `snapshotId` of each removed record. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Decode it into today's in-memory types in the Rust strict and lenient readers and in the viewer's `detail_reader.ts`. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Add one round-trip test in Rust and one in TypeScript. Cover a view that differs, two views that share records and a variant that adds a record. Assert the exact decoded record of each view. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Fetch and fence one file for each family in `delivery_paths.ts`, `data_requests.ts` and `detail_fences.ts`. Fence a historical file by identity, path, `snapshotId` and `detailId`. Keep the fence test of the removed screen variant `product/browse/home/retired` of a surviving parent, `packages/viewer/tests/detail_fences.test.ts:123`. Let the `detail` source of the viewer API and the app's catalogue source answer a family. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Write each removed entry as a historical file in its comparison generation, without `revision`. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Move Serve's reuse from the entry to the family: the shared inputs of #472 in `crates/mokly-server/src/changes_detail.rs:103` and `evidence.rs:171`, and the typed equality of #305, `RecentDetails` and `equivalent`. A family keeps its `detailId` and its payload when it is equal apart from `detailId` and `revision`, and Serve decides this before any encode. Keep `RevisionFile` for current family files. Port `crates/mokly-server/src/_tests_/publication_sequence/reuse_tests.rs`, so that an edit to one variant builds only its own family. Update the reuse section of `crates/mokly-server/README.md`. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Update `docs/architecture/rust-core.md:185-189`, which says that the output holds one detail for each entry, and `packages/viewer/docs/concepts/README.md:16`, which says that the viewer calls `detail` once for each entry. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Run `cargo xtask mokly-fixtures`, and measure the details of conductive. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] End with the checks of the rule in Implementation Order. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.
- [x] Remove or narrow each status line that links this milestone, and correct each rule on another page that the new behaviour contradicts. Branch: `calummoore/smaller-json-milestone-7-family-files-jxf1`.

## Milestone 8: Records that name each other by position

Depends on: 7

Rows 5, 7 and 8 of the table: the details of conductive, with the document keys of row 6 and the screen schemas of row 8, fall to about 77.3 MB, or 7.9 MB with gzip. Answer C of 2026-12-05 to `plans/follow-ups/detail-readers-copy-shared-records.md`: the Rust readers keep the record table and the head of a file once, give the records of a view only when a caller reads that view, and check each record once, so that their memory and work stay in proportion to the file.

- [x] Write records without `key`, `propsKey`, `order` and `source` in the detail encoder. A record names its owner instance, its receiving slot, a slot's receiving instance and source slot, and a range's target by the position of the first table record with that key. Each view lists its instance references by ascending saved `order`, then by key. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Compute each key from its preimage, each `propsKey` from the props and each `order` from the list of the view, in the Rust decoders and in the viewer with `packages/viewer/src/data/sha256.ts` and `packages/viewer/src/components/keys.ts`. The Rust readers return one value for each file that keeps the record table and the head once. They compute the keys and the `propsKey` of each table record, and check the record, its props and its context, once. A caller reads the records of a view, with their `order`, through that value, and no reader copies a record or the head into each view or member. Resolve positions without recursion, with an own stack of visiting and done marks, as `acyclic` in `crates/mokly-model/src/usage_references.rs` does. The viewer resolves the owner, slot, source-slot and range-target references through the accessor `recordAt` of `packages/viewer/src/catalogue/detail_reader.ts`. `resolveInstance`, Changes and inspection keep their inputs. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Decide whether `decodeEntryDetail` still shares the record objects of the table between views after this rewrite. State the result in `packages/viewer/docs/api/README.md`, which says today that the decoder makes no copy, and test it with an object identity assertion, or remove the claim. No test checks the claim today. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Move each caller of the Rust readers to the new value: `FamilyValidation` in `crates/mokly-model/src/family_validation.rs`, the receiver example of `crates/mokly-model/README.md`, and each test that calls `readers::detail`, `readers::detail_lenient` or `detail_context::read`, 29 test files on 2026-12-04. Test that a view that names one record many times reads that one record, and that a read checks each table record once. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Delete `plans/follow-ups/detail-readers-copy-shared-records.md`, and update each item that names its options, among them `upload-misses-family-files.md`, `serve-copies-unchanged-family-members.md`, `receiver-read-model-validation.md`, `index-parse-copies-titles.md`, `size-warning-subject-and-message.md`, `changes-detail-revision-copies.md` and `serve-size-warning-for-reused-families.md`. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Extend the round-trip tests with siblings of one owner and slot, an instance in a slot, an owner with two records whose props differ, and a range of each target kind. Assert that each computed key equals the key of today's record. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Add a version 5 reader fixture under `docs/protocol/fixtures/` with a family whose scope is the `first, inner, last` scope of `crates/mokly-render/tests/integration/slot_order_tests.rs:39`, whose keys sort as `first, last, inner`. Add a file of its expected decoded records in today's shape. Let `crates/mokly-model/src/_tests_/reader_fixtures.rs` and the viewer fixture test compare every decoded field with that file, including each `order`. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Add to that fixture set a cycle and a record that names a position outside its table. Test them through `readers::detail_lenient`, which gives `UsageCycle` and `UsageReference`, and through the viewer's route delivery, `loadFencedDetail`, which gives the `failed` outcome. This extends the route delivery failure test of `packages/viewer/tests/data_requests_failures.test.ts`, which holds a numeric and a `"length"` view position. Also test that a valid owner chain of about 50,000 records decodes. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Run `cargo xtask mokly-fixtures`, and measure the details of conductive. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`. The figures are in `.context/smaller-catalogue-json/m8-measure/summary.md`.
- [x] End with the checks of the rule in Implementation Order. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.
- [x] Remove or narrow each status line that links this milestone, and correct each rule on another page that the new behaviour contradicts. Also check each other clause of each status line that this milestone edits, and each status line whose pending behaviour this milestone builds. Branch: `calummoore/smaller-json-milestone-8-records-by-qmnl`.

## Milestone 9: Snapshots only where a reader opens them

Depends on: 7

Item 12 C of 2026-12-03, one case of item 5 C of W-404: when no current entry detail marks its row comparison-eligible and no entry is removed, a pull-request build writes no file into its comparison generation. On conductive's pull request #709, that removes the 638 files that the generation holds since #667. A build in which some rows compare keeps the rule of #667. A current-only build does not change.

- [x] Read the `rust`, `typescript`, `testing`, `deterministic-tests` and `documentation` skills. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.
- [x] Find the condition at the code. A file of the generation has a reader only in a compared row, which `workspace.comparisonEligible` marks, and for a removed entry. Check moved and case-renamed entries, removed previews and nested frames, at `packages/viewer/src/shell/comparison_eligible_frames.ts`, `packages/viewer/src/shell/comparison_selection.ts` and `packages/viewer/src/standalone/data_source.ts`. When another case can read a generation file, add it to the condition, and record it as a design call. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.
- [x] When the condition holds, write no before document, no before resource, no copy of a public file and no viewer face: `write_before` in `crates/mokly-static/src/comparison_files.rs` and `faces` in `crates/mokly-static/src/comparison_output.rs`. Keep the `sameDocument` markers under their rule in `docs/protocol/mokly-entry-details.md`, and keep `comparisonUrl` naming the generation. Check that the generation name, the viewer, the Mokly Cloud receiver and the publication smoke accept a generation that holds no file. If one of them does not, stop and report. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.
- [x] State the rule in "Before Side Of A Build" of `docs/protocol/mokly-comparison-serving.md`, with its decision and its reason, within the cap of the page. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.
- [x] Test at the lowest level that fails: a static build whose comparison has no comparable row and no removed entry writes no generation file, with the exact output list; a build with one compared row keeps the files of the rule of #667; the viewer opens such a catalogue and shows Changes as before; the receiver accepts its upload. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.
- [x] Run `cargo xtask mokly-fixtures`. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.
- [x] Build `examples/basic` with Changes and its base equal to `HEAD`, before and after the change. Record the files and bytes of the generation and of the output. On 2026-12-02 the generation held 56 files of 418,245 bytes. Milestone 10 measures conductive. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`. On 2026-12-03 the generation fell from 57 files of 419,923 bytes to none, and the output from 1,253 files of 32,428,971 bytes to 1,196 files of 31,993,129 bytes. The evidence is in `.context/smaller-catalogue-json/milestone-9/measurement.md`.
- [x] Rewrite `plans/follow-ups/unread-comparison-snapshots.md` for the rest of item 5 C: when some rows compare, before snapshots and before resources only for the documents that a reader can open. Item 5 C of W-404 decided it on 2026-11-28, so the item is Fix after merge. Merge `plans/follow-ups/snapshot-resource-copies.md` into it, or link the two. Add a follow-up item for the private-comparison step of `packages/app/src/_tests_/viewer/access.spec.ts:198`: it waits only for a read under `/mokly-viewer/diffs/`, and since #667 the after pane also reads `static/mokly-generated/` on the catalogue origin. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.
- [x] Run each changed browser spec of comparisons 10 times, and record the pass count. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`. `tests/browser/static_unchanged_baseline.spec.ts` passed 10 of 10 runs.
- [x] End with the checks of the rule in Implementation Order. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`. On 2026-12-03 every suite of the complete gate passed on the branch, in gate order.
- [x] Remove or narrow each status line that links this milestone, and correct each rule on another page that the new behaviour contradicts. Point each part that `plans/follow-ups/unread-comparison-snapshots.md` now holds to that item. Also check each other clause of each status line that this milestone edits, and each status line whose pending behaviour this milestone builds. Branch: `calummoore/smaller-json-milestone-9-no-comparison-ib0a`.

Evidence, 2026-12-04: a local publish of an unchanged checkout through the workspace CLI and the local Mokly Cloud stack, with Changes against `HEAD`, is in `.context/smaller-catalogue-json/milestone-9/publish-check-empty-generation.md`. The publication was ready, no stored file was under its empty generation root, four current pages were served, and Changes was available with zero counts.

## Milestone 10: Large catalogue check

Depends on: 4, 5 and 9

Conductive is the large example catalogue. No change goes to its repository, and the local commit below stays in a scratch clone under `.context/smaller-catalogue-json/`.

- [x] Build conductive at `154b2fe26` with the workspace CLI, current-only. Branch: `calummoore/smaller-json-milestone-10-large-inu5`. On 2026-12-08 the CLI took 3 min 59 s and 1.79 GB peak RSS of its own process. The output held 10,012 files of 527.89 MB, with 751 detail files of 76.89 MB, 7.92 MB with gzip, and the index 1.33 MB, 95 KB with gzip, as Milestone 8 measured.
- [x] Add one local commit that changes `components/common/icon-button` and the wrapper of conductive's renderer, `docs/mockups/src/render.tsx`, so that every view gets a before pane. Build it with Changes against its parent. W-404 measured 5.27 GB peak RSS for this build before #629. Record its peak RSS, and use a machine with more memory if the build needs it. Branch: `calummoore/smaller-json-milestone-10-large-inu5`. On 2026-12-08 the local commit `8ecc0d898` drew an outline on every view and on each icon of the icon button. The build took 5 min 48 s and 2.09 GB peak RSS of the CLI process, 4.70 GB for the whole process tree, so a machine with 7.8 GiB of memory was enough. Its generation held 7,506 files of 410.95 MB: a before snapshot for each of the 6,868 views, 636 before resources and the 2 viewer faces, and no after file.
- [x] Build conductive also with Changes against `HEAD` on a clean checkout, where nothing compares, and check that its comparison generation holds no file, as Milestone 9 built. Branch: `calummoore/smaller-json-milestone-10-large-inu5`. On 2026-12-08 the build took 3 min 6 s and 2.27 GB peak RSS of the CLI process. `comparisonUrl` named a generation that held no file, and each of the 6,868 views carried `sameDocument: true`.
- [x] Publish each case to a fresh project of a local receiver, as the local procedure of `docs/ops/publish-smoke.md` says. Measure the `publish` output, not the standalone builds. Branch: `calummoore/smaller-json-milestone-10-large-inu5`. On 2026-12-08 the three publications were ready after 2 min 28 s, 6 min 7 s and 3 min 21 s, with 1.94, 2.33 and 2.25 GB peak RSS of the CLI process. Each stored the files and bytes of its standalone build, and also `mokly-upload.json`, which only `publish` writes. Each case had its own workspace, because a workspace refuses a second project with the same repository and configuration path.
- [x] Require a before pane for every view of the published pull-request index, a marker entry for each pane document, and a successful load of each pane file. Branch: `calummoore/smaller-json-milestone-10-large-inu5`. On 2026-12-08 each of the 6,868 views had a stored before snapshot. The 13,736 pane documents were marker entries and loaded with 200, `text/html`, `nosniff`, and the size and digest of their entry. The 1,870 addresses that the before documents name also loaded.
- [x] Record the JSON bytes, the gzip bytes, the files, the index nodes, the index parse time, the bytes of a page, the build time and the peak RSS. Compare them with the tables of this plan. Item 9 A of W-404 sets no time target. Branch: `calummoore/smaller-json-milestone-10-large-inu5`. On 2026-12-08 the current-only output matched row 8: 78.22 MB of index and detail JSON, 8.01 MB with gzip, and a page of 12.5 KB with gzip in 1 request on average. The index had 125,857 nodes, counting object keys, and parsed in about 3.1 to 3.3 ms. The table is in `.context/smaller-catalogue-json/m10/summary.md`.
- [x] Open both catalogues in the viewer. Check Browse, Props of a screen variant and of a component, Used by, Inspect, a use case and each comparison mode. Save the screenshots under `.context/smaller-catalogue-json/`. Branch: `calummoore/smaller-json-milestone-10-large-inu5`. On 2026-12-08 the local Mokly Cloud app showed each check correctly for the current-only and the pull-request publication, Inspect's head in its waiting, failed and arrived states included. Each comparison mode showed the before snapshot and the current document of a screen and of a component. No publication had a removed entry. The 44 screenshots are in `.context/smaller-catalogue-json/m10/screens/`.
- [x] Add the upgrade section for index version 11 and entry detail version 5 to `docs/guides/start/upgrade.md`, with the `external docs implementor` action. Give cross-origin hosts the one origin rule of item 10 B, also in `docs/guides/catalogue/export-and-host.md:37`, and state the 64 MiB bound of a family file of item 8 D, which `build` and `publish` apply. Branch: `calummoore/smaller-json-milestone-10-large-inu5`.
  - The section "Upgrade to index version 11 and entry detail version 5" holds only the `UsageRow` change of Milestone 6. Also name what Milestone 7 changed:
    - Each current family has one file at `mokly-viewer/entries/{parent path}.json`, and a current variant record carries no `detailId`.
    - `EntryDetailV5`, which replaces `EntryDetailV4`, names the file: a `FamilyDetailFile` or a `HistoricalDetailFile`. `EntryDetail` names one decoded entry.
    - `@mokly/viewer` exports `decodeEntryDetail`, which expands a file into its entries.
    - The `detail` source of the viewer API gets the parent path of a current family, or the path and the `snapshotId` of a removed entry.
    - The 64 MiB bound of a family file binds `build`, `publish`, the upload and the receiver.
    - A pull-request build in which nothing compares and no entry is removed writes no file into its comparison generation, as Milestone 9 built. Correct the sentence of the guide that says that the generation holds every before stylesheet, asset and public file, `docs/guides/start/upgrade.md:313-317` on 2026-12-04.
    - `@mokly/model` exports the new generated record types `CatalogueScreenParent`, `CatalogueScreenVariant`, `CatalogueComponentParent`, `CatalogueComponentVariant`, `RemovedCatalogueScreen`, `RemovedCatalogueComponent` and `RemovedCatalogueRecord`, and `@mokly/viewer` re-exports them. `CatalogueRecord` now names only current records, and the `entry` of a `RemovedEntry` is a `RemovedCatalogueRecord`.

## Milestone 11: Verification, commit, review, and pull request

Depends on: every other milestone

- [x] Run the targeted tests and the complete gate, `cargo xtask check`. On 2026-12-10, at the head of the branch, every suite of the gate passed: repository, viewer, native, browser (on its rerun; the first run passed all 1,020 specs and then hit the teardown flake of `flaky-example-serve-stop-git-revision.md`), and the 16 cloud suites, run one by one after a full disk, a crashed local Postgres and a BuildKit socket permission of the computer.
- [x] Commit with Conventional Commits, and push the branch.
- [x] Review the complete local diff against `origin/main` with the `implementation-review` skill after the push. Report the findings, then apply the fix rule: fix the `fix now` findings, record follow-up items under `plans/follow-ups/` for the rest, re-review once, and report. The final review ran three rounds on 2026-12-08 and 2026-12-09; its fixes merged as #800 and #806, and each later branch had its own review rounds.
- [x] Before the pull request opens, check that the 426 text in `crates/mkc-api/src/upload_error.rs` and `docs/protocol/cloud/rest-api-surface.md` names the newest release that writes an index older than 11. Update each copy if a later release writes an index older than 11. Since the merge of `main` at `3613af63f` on 2026-12-09, which released 0.27.0, the text names 0.27.0, which writes index 10. The documentation merge resolutions are in `.context/smaller-catalogue-json/merge-main-68a6f6904-docs/resolutions.md`. Checked on 2026-12-10: 0.27.0 is still the newest release.
- [x] Before the pull request opens, replace each citation of a commit of this branch in `plans/follow-ups/`, `docs/` and the `README.md` files with the fact that the commit shows. The squash merge into `main` drops these commits, so a later reader cannot open them. On 2026-12-08 the review of Milestone 8 counted ten items that cite such commits, among them `af84622d8` and `f0db63e69`. Search for each short hash of `git rev-list origin/main..HEAD`. Done on 2026-12-10; four GitHub permalinks stay where no commit of `main` holds the linked text.
- [x] Before the pull request opens, check each follow-up item that this plan's reviews and milestones recorded with `Action: ask the user` against "Now or after merge" of the outcome rules of the shared skills. Give each item that can wait `decide after merge`, with the condition of the decision test that holds, so that it holds no merge. Keep `ask the user` for each item that needs action now, and get the user's answer before the merge into `main`. Done on 2026-12-09; the user answered the six items that needed action now, and set item 17 aside.
- [x] Dispatch `.github/workflows/release-check.yml` on the branch once, and fix each failure. It runs the release smoke that the gate does not run. Run 48514172326 of 2026-12-10 on the head passed: the five native builds and the package smoke.
- [ ] Delete this plan when the `plans` skill says, under "Deleting the plan".
- [ ] Open the pull request. Its description gives the decisions and the design calls of this plan and of the plan of W-404 with their dates, a permalink to this plan, and the follow-up items that the change adds.

## Milestone 12: Removed stage mockups say Try again

Tags: mockup

Depends on: 1

Item 11 D: the removed stage of the mockups gives its recovery the label Try again, as every other failure does.

- [x] Read the `mockups` and `product-ui` skills. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Change Retry to Try again in the removed stage of the design mockups, `examples/basic/specs/design/canvas/outcomes/parts/removed_stage.tsx:40` on 2026-12-04, and in each other mockup that draws that recovery. Update the design expectations, `tests/fixtures/design/expectations.json:1565` and `:1606` on 2026-12-04. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Run the mockup check named in `AGENTS.md`, the design tests and the browser design specs. Smoke-test the changed pages through `npm run dev`, and save screenshots under `.context/smaller-catalogue-json/`. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.
- [x] Remove or narrow each status line that links this milestone. Branch: `calummoore/smaller-json-milestones-12-and-4-removed-0l99`.

## Milestone 13: Delete the test converter

Depends on: 8

Milestone 8 left `detail_expansion::expand` and `ViewInstance::to_record`, a converter from `DetailFileRead` to `EntryDetail` values for four test callers. The design call of 2026-12-09 deletes it with option C of `plans/follow-ups/test-only-detail-expansion.md`.

- [x] Apply option C of `plans/follow-ups/test-only-detail-expansion.md`: move each of the four test callers to the read API or to `EntryDetail` literals, with every assertion, and delete `expand`, `ViewInstance::to_record` and each part that only they use, among them the `test-support` feature of `mokly-model` when nothing else needs it. Apply option B of `plans/follow-ups/entry-detail-test-only-deserialize.md` in the same change. Delete both items, update each item that names the converter, and end with the checks of the rule in Implementation Order. Branch: `calummoore/smaller-json-milestone-13-delete-the-hmpr`.

## Milestone 14: Apply the answers of 2026-12-09

Depends on: 13

The answers of 2026-12-09 change catalogue index 11, entry detail 5 and the types of `@mokly/model` before their first release, so they need no new format number. Three branches build them, as a design call says. Each follows the rule for a milestone that changes a Rust-owned shape, in Implementation Order.

- [x] Item 47 C: remove `order` from the folder nodes and `treeOrder` from the read model of index 11, with no new rejection, and update the readers, the generated types, the three viewer reuse checks, the tests, the pages and the fixtures, as option C of `plans/follow-ups/index-carries-unused-order-fields.md` lists them. Delete the item. Branch: `calummoore/smaller-json-milestone-14-index-types-hk0o`.
- [x] Item 24 C: give each of the four current parent and variant structs of `crates/mokly-model/src/public_visual.rs` an always-absent marker field, so that the generated parent and variant types exclude each other, as option C of `plans/follow-ups/index-types-allow-mixed-records.md` says. Delete the item. Branch: `calummoore/smaller-json-milestone-14-index-types-hk0o`.
- [x] Item 33 C: generate one branded position type for each record table from the Rust types, give the viewer decoder one lookup for each table, and add a type test that a position of the wrong table fails the typecheck, as option C of `plans/follow-ups/record-positions-share-one-number-type.md` says. Delete the item. Branch: `calummoore/smaller-json-milestone-14-index-types-hk0o`.
- [x] Item 50 D: the viewer accepts only real whole numbers as record positions and fails the page for every other value, and the rule gets one home on `docs/protocol/mokly-component-usage-records.md` with links from the other pages, as option D of `plans/follow-ups/record-position-text-rule.md` says. Delete the item. Branch: `calummoore/smaller-json-milestone-14-index-types-hk0o`.
- [x] Item 27 C: the build sets the eligible flags of views, component records and details to what a reader can select, with the reader checks, as option C of `plans/follow-ups/generation-rule-keeps-unread-files.md` says. Turn the item into its option D, one rule of the views that each frame shows for the build and the viewer, with `fix after merge, apply D`. The item is now `plans/follow-ups/shown-view-rule-has-two-copies.md`. Branch: `calummoore/smaller-json-milestone-14-comparison-e5pq`.
- [x] Item 51 C: a component family gets the `component` subject, one shared function in `mokly-catalogue` builds the `detail-size` warning for both places that make it, and `docs/protocol/mokly-catalogue-serialization.md` states the subject and the message, with a test, as option C of `plans/follow-ups/size-warning-subject-and-message.md` says. Turn the item into its option D, one rule of the subject type for every warning about an entry, with `fix after merge, apply D`. The item is now `plans/follow-ups/warning-subject-type-picked-by-hand.md`. Branch: `calummoore/smaller-json-milestone-14-size-warning-fqi6`.
- [x] Name each field, export and value that the answers remove or change in the index 11 section of `docs/guides/start/upgrade.md`. Answer 50 D removes no released value, because no release writes record positions. So the guide gives a host only the outcome of a position that names no record. Finding 4 of the second review of #820 waits for the user: the markers of answer 24 C break five forms of TypeScript narrowing that the guide does not name yet.
- [x] End with the checks of the rule in Implementation Order. Each branch of the milestone ran the checks of the rule, and its CI passed.

## Post-merge follow-up (non-blocking)

- [ ] Release the format change. The user merges the release pull request.
- [ ] Merge the desktop release pull request that holds the merge commit, so that installed desktop shells read index 11 and entry detail 5, as `docs/ops/mokly-release-cutover.md` says. The user merges it.
- [ ] Raise `MIN_MOKLY_VERSION` in `crates/mkc-build-sandbox/src/versions.rs` to that release, with its recovery texts, as the plan of W-404 lists them.
- [ ] Run the cutover of item 7 A of W-404 in each stable environment.
- [ ] When `MIN_MOKLY_VERSION` rises to the first release that writes index 11, check that the required publish smoke in `scripts/cloud/publication_smoke_cli.py` uses the newest npm release. Item 6 A of W-404 and the section Live Smoke of `docs/protocol/cloud/mokly-fixture-regeneration.md` give that switch. Then delete the case of `publication_smoke_cli.py` that keeps the workspace CLI while the floor is 0.25.0.
- [ ] Record the preview capture again with `infra/scripts/record-catalogue-capture.py`.
- [ ] Publish a push and a pull request of conductive through the cloud build, and record their bytes, files and build times. Record the request sizes of their Plan and Blob requests from the load balancer logs, as the "Gzip Blob rollout" section of `docs/ops/publish-smoke.md` shows, and compare them with the estimates of this plan.
