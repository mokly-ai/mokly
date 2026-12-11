# Mokly Cloud must check uploads with lenient readers

- **Severity:** High. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-03, from the branch `calummoore/rust-viewer-checks-plan`: the two post-merge tasks of the plan that moved the read-model checks out of the viewer.
- **Location:** The cloud receiver: `crates/mkc-mokly-contract/Cargo.toml`, the index parser `crates/mkc-mokly-contract/src/index.rs:31-46`, `crates/mkc-mokly-contract/src/index_validation.rs`, `crates/mkc-mokly-contract/README.md`, `crates/mkc-api/src/upload_complete.rs`, `crates/mkc-publications/src/ingest.rs`, `complete_upload` at `crates/mkc-publications/src/completion.rs:27`, which reaches the stored index at line 59, and `CatalogueIndex::parse` at `crates/mkc-publications/src/stored_index.rs:113`. The answer of a failed check: `crates/mkc-publications/src/error.rs:25` (`Error::InvalidBundle`), `crates/mkc-mokly-contract/src/error.rs:43` (`Rejection`), `crates/mkc-api/src/upload_error.rs:137` (`ApiError::publication`), `crates/mkc-api/src/response.rs:21-23` (the HTTP 426 of `upload-unsupported-version` in `reason_status`), `crates/mkc-api/tests/github/build_upload/completion_tests.rs`, `docs/protocol/cloud/rest-api.md:138-139`, and `docs/protocol/cloud/publication-upload.md:82`. The cloud contract: `docs/protocol/cloud/publication-review.md`, sections "Content Check" and "Reader Conformance And Cloud Checks", `docs/protocol/cloud/mokly-artifact-compatibility.md`, sections "Version Boundary" and "Frame Boundary", `docs/protocol/cloud/publication-upload-validation.md`, section "Comparison Validation", `docs/protocol/cloud/publication-upload-exchange.md`, section "Completion", and `docs/protocol/cloud/viewer-catalogue.md`, section "Fetch And Version Gate". Each of these five cloud pages has a status line that links this item. The Mokly readers and rules: `crates/mokly-model/src/readers.rs`, `crates/mokly-model/src/detail_context.rs`, `crates/mokly-model/src/family_validation.rs`, `crates/mokly-model/README.md`, `docs/protocol/mokly-upload-validation.md`, and `docs/protocol/mokly-catalogue-serialization.md`.
- **Reason:** The work waits for the user's answers to two open decision items, [historical-file-unchecked-against-index.md](./historical-file-unchecked-against-index.md) and [upload-misses-family-files.md](./upload-misses-family-files.md), and its smoke test needs deploy access and a Mokly CLI that writes index 11 and entry detail 5, such as the workspace CLI from `npm run build`.

- **Terms:**
  - **Read model:** the JSON that the Mokly core writes for the viewer: the catalogue index at `mokly-viewer/index.json`, and the entry details.
  - **Receiver:** a catalogue service, such as Mokly Cloud, that accepts the uploads of `mokly publish` through the exchange of `docs/protocol/mokly-upload-exchange.md`.
  - **Lenient readers:** `readers::index_lenient` and `readers::detail_lenient` at `crates/mokly-model/src/readers.rs:66` and `:98`, which apply the core's reader rules but ignore additive unknown fields.
  - **`mokly-model`:** the Rust crate of the Mokly core that owns the public shapes, the format numbers and their readers, in this workspace and not on crates.io.
  - **CLI floor:** `MIN_MOKLY_VERSION` at `crates/mkc-build-sandbox/src/versions.rs:6`, now 0.25.0, the oldest repository CLI that the cloud build runner runs.
- **Background:**
  - Release facts of the read model:
    - In release `v0.24.0` of 2026-12-01, the index has version 9.
    - Releases `v0.25.0`, `v0.25.1`, `v0.26.0`, and `v0.27.0` write index 10.
    - All five releases use entry detail version 4.
    - The change to index 11 and entry detail 5 writes one family file for each current family, a parent and its variants, and one historical file for each removed entry.
    - `docs/protocol/cloud/cloud-build-runner.md:150` also states the CLI floor.
  - Upload terms. `docs/protocol/mokly-upload-exchange.md` defines three requests:
    - Plan sends the manifest and the index, and the receiver answers with the files that it does not hold.
    - Blob sends one content-addressed file. An upload can reuse a Blob that an earlier upload stored.
    - Complete asks the receiver to publish the upload.
    - The ownership marker is the root file `.mokly-export-artifact` of each static build, the list of every file and its digest (`docs/protocol/mokly-export-ownership.md:5-11`).
  - History of the cloud check before this task:
    - Since 2026-10-10, a cloud requirement said that the cloud never accepts an upload that the viewer refuses.
    - For Mokly 0.14.0, the receiver had a 1,700-line Rust copy of the viewer's review reader, which still accepted reviews that the viewer refused.
    - An item of the old cloud repository, [`plans/follow-ups/review-reader-accepts-viewer-refused-reviews.md`](https://github.com/mokly-ai/mokly-cloud/blob/bdbf7a586af1128bf0396083e570ee1242e36996/plans/follow-ups/review-reader-accepts-viewer-refused-reviews.md), recorded that gap. The 0.18.0 upgrade deleted it with the reader.
  - Mokly 0.17 removed the review file. Since then the receiver checks only the index fields that it reads: the base fields, the record paths and titles, `changes`, and the screen view axes.
  - The receiver ignores the other index fields. The status line of each cloud page that the **Location** names records this gap.
  - A corpus test proves that the Rust reader and `readCatalogueIndex` of `@mokly/viewer` give equal Changes counts. It runs the cases of `crates/mkc-mokly-contract/fixtures/index-cases.json` through `crates/mkc-mokly-contract/tests/compatibility/corpus_tests.rs` and `crates/mkc-mokly-contract/fixtures/check-index-corpus.mjs`.
  - On 2026-11-01 a docs agent of the Mokly 0.18.0 upgrade asked what the cloud promises for an upload whose index the viewer refuses. The options were:
    - A, keep the narrow check. This was the recommendation.
    - B, also check selected structural rules, such as tree membership.
    - C, check the whole index in a second Rust copy of the viewer's reader.
    - D, run `readCatalogueIndex` in a Node process at upload time.
    - E, ask Mokly to publish its index rules as a Rust crate and run it.
  - On 2026-11-02 the user deferred the choice, in an item of the old cloud repository, [`plans/follow-ups/receiver-index-checks-narrower-than-viewer.md`](https://github.com/mokly-ai/mokly-cloud/blob/767be7b25b1c2aa3138491f32afcc43f20fb2f4f/plans/follow-ups/receiver-index-checks-narrower-than-viewer.md).
  - On 2026-11-03 the user chose to check the read model once, where it enters from outside, with the core's own Rust readers.
    - `@mokly/viewer` keeps only the format version gates, the delivery fences, and its URL rules. It trusts the content. One exception holds at the head on 2026-12-09: the viewer fails a detail file with a record position that names no record, or with a cycle of positions, as a fetch fails, under `docs/protocol/mokly-viewer.md:48-54`. It throws `DetailPositionError` of `packages/viewer/src/catalogue/detail_positions.ts:14` for it.
    - A document of a supported version that the viewer cannot render shows the viewer's error and retry state.
  - The same day the user chose that the core no longer checks its own output before it writes it. The readers of `mokly-model` stay only as the upload check of a receiver.
  - The user rejected two other ways:
    - The core's readers in the browser, as WebAssembly or as JavaScript from wasm2js. A trial on 2026-11-02 measured at least 350 KB more gzip for the shell, and 26 s in Chrome to read a large index with the full readers.
    - A second copy of the rules in TypeScript, because the two copies drift.
  - No WebAssembly ships, and a receiver runs the readers natively in Rust.
  - That choice is option E of the cloud question, with the crate in this repository.
  - On 2026-11-17 this item took in the cloud question. On 2026-11-18 the old cloud repository still listed the question as a decision that waits for the user.
  - On 2026-11-19 the cloud pages that the **Location** names took the full check as their requirement:
    - Each copy of a core reader rule became a link to `docs/protocol/mokly-upload-validation.md`, section Catalogue Content, or to `docs/protocol/mokly-paths.md`, section Segment Grammar.
    - The pages keep only the cloud quotas, the 400 answer, and one rule that the core readers do not apply: every current and removed path is unique without ASCII case sensitivity.
    - Each page got a status line that links this item.
    - The completion order of `publication-upload-exchange.md` got the content check after the durable-blob check and before the publish.
  - The lenient readers check versions, known field types, relationships, and the field placement inside each tagged union.
  - The lenient readers ignore additive unknown fields in public records. A prop schema still rejects an unknown keyword.
  - Before they discard unknown fields, the lenient readers walk the original JSON for private evidence and unsafe public paths.
  - The walk permits authored props and schema property names. It stops at a depth of 128, or 256 inside prop data, and at 5,000,000 visited values.
  - `readers::detail_lenient` returns one `DetailFileRead` for each file. It keeps the head and the record table of the file once, and it checks each table record once.
  - A caller reads the records of a view, with their `order`, through `ViewRead::usage`. So one file that names one large record many times costs memory and work in proportion to its size.
  - The strict readers `readers::index` and `readers::detail` stay. They reject every unknown field.
  - The version gate of the lenient readers:
    - The lenient readers share the version gate of `payload` in `crates/mokly-model/src/readers.rs`.
    - It reads `schemaVersion` with `Value::as_u64`, so it rejects a version written as a decimal, such as `11.0`, with `ReadError::Version`.
    - The version probe of the cloud, `schema_version` in `crates/mkc-mokly-contract/src/json.rs:35`, accepts a decimal or exponent spelling of a non-negative integer of at most 9,007,199,254,740,991.
    - On 2026-12-04 Cal chose that portable integer rule for element maps only, so the gate of the lenient readers keeps its result.
    - The Mokly writer writes the integer 11, so only an index from another writer has `schemaVersion` written as `11.0`.
  - One rule gives the answer of the receiver:
    - Only the receiver's own version gates answer HTTP 426 `upload-unsupported-version`.
    - Every rejection of the content check answers HTTP 400 `upload-invalid-bundle`, whatever `ReadError` the core reader gives, `ReadError::Version` included.
    - So an index with `schemaVersion` written as `11.0` passes the probe of the receiver at the plan.
    - At Complete, `index_lenient` returns `ReadError::Version`, the receiver answers HTTP 400 `upload-invalid-bundle`, and it publishes nothing. The CLI reports `upload-invalid-bundle`.
    - The cloud pages already require this answer. A failed content check answers 400 `upload-invalid-bundle` (`docs/protocol/cloud/publication-review.md`, section "Content Check", and `docs/protocol/cloud/publication-upload-exchange.md:147-150`).
    - The reason catalogue gives `upload-invalid-bundle` HTTP 400, and it keeps HTTP 426 for an unsupported envelope, ownership marker, or index version (`docs/protocol/cloud/rest-api.md:138-139`).
    - In the code, `UploadError` (`crates/mkc-api/src/upload_error.rs:18-34`) gives `upload-unsupported-version` the code `failed-precondition`, and `upload-invalid-bundle` the code `bad-request`.
    - `failure` in `crates/mkc-api/src/response.rs` takes its status from `reason_status`, which answers `upload-unsupported-version` with HTTP 426 at lines 21-23.
    - `upload-invalid-bundle` keeps the status of its code, so `bad-request` answers HTTP 400.
    - HTTP 426 is wrong for a content check. On 426 the CLI stops and prints "The catalogue service does not support this Mokly version. Update the service and try again.", although the receiver's gate accepted version 11.
    - A change of the receiver's gate to the gate of the lenient readers would give `11.0` HTTP 426 at the plan.
    - That change drops the cloud rule that accepts equivalent integer spellings, which `crates/mkc-mokly-contract/src/_tests_/json_numbers_tests.rs:16-18` pins. It needs the user's approval, so this task keeps the gate.
  - `docs/protocol/mokly-catalogue-serialization.md`, section Versions, gives the lenient rule:
    - The check reads the fields that the version defines and ignores any other field at every depth. So a receiver accepts the additive optional fields of a newer writer of the same format number.
    - A field that contradicts its own record's kind stays invalid, for example ready evidence on a pending state.
    - The privacy rules reject private evidence anywhere, and `usage` or `resourceEvidence` anywhere in the index.
  - `docs/protocol/mokly-upload-validation.md`, section Catalogue Content, gives the requirement:
    - Before it completes an upload, a receiver checks the index and every entry detail of the upload, current and removed.
    - A failed check answers 400 or 422. The CLI maps both statuses to `upload-invalid-bundle`.
    - The section Rejections, at lines 11-13, says that Mokly does not read a rejection body.
    - Mokly Cloud chose 400 of the two (`docs/protocol/cloud/publication-upload.md:82`).
  - The check adds no rule set of its own. It applies the rules of the core's readers as they are.
  - Rules that only the old viewer applied are not part of the check, for example a `relatedDocs` reference to a current document, a current and a removed record with one path, and select options. Those stay producer rules of the core.
  - `crates/mokly-model/README.md` gives these context rules:
    - A structural detail read alone cannot validate the relationships that need the index, at lines 176-177.
    - `detail_context::read` reads a current family file and validates it against its installed index, and `FamilyValidation` validates the read family files of one publication, at lines 149-165.
    - They reject a file whose identity or revision differs from the index, or that has a snapshot id.
    - So a check against the current index accepts current family files only. A historical file of a removed entry has a `snapshotId`, and `validate_fence` at `crates/mokly-model/src/detail_context.rs:103-117` rejects it.
    - Historical callers supply the component schemas of the base catalogue, at lines 175-176. An upload carries no base catalogue.
    - `UsageSchemas` compiles each used component schema once per publication. `FamilyValidation::new` builds one `UsageSchemas` for every family file of the publication, at lines 179-183.
  - In release `v0.24.0`, current details live under `mokly-viewer/entries/`, one for each entry.
  - In the same release, removed details live under `mokly-viewer/diffs/generations/{generation}/entries/` in the comparison generation that the index's `comparisonUrl` names.
  - With entry detail version 5, a current family file lives at `mokly-viewer/entries/{parent path}.json`, and a historical file at the same place in the generation as the removed detail.
  - On 2026-12-01, when the smaller catalogue JSON branch stated index 10 and entry detail 5 in the protocol docs, `detail_context::validate` at [`crates/mokly-model/src/detail_context.rs:23-25`](https://github.com/mokly-ai/mokly/blob/c3e1026b3adb5c3fd4b9617fe0cf4397257f1ea9/crates/mokly-model/src/detail_context.rs#L23-L25) builds `UsageSchemas` from the components of the index.
  - The change that raises the index to version 11 moves the prop schemas, the props and the controls out of the index, into the details. With that change, the context check takes the component schemas from the component family files of the upload.
  - On 2026-12-01, when the smaller catalogue JSON branch stated index 10 and entry detail 5 in the protocol docs, no function of `crates/mokly-model` checked a family file. The branch `calummoore/json-optimisation-plan-4bg8` of that change adds the check: `FamilyValidation::validate_family` at `crates/mokly-model/src/family_validation.rs:50`, which takes one `DetailFileRead`.
  - The change that raises the index to version 11 also makes the parser of `crates/mkc-mokly-contract/src/index.rs` accept index version 11 only, through `INDEX_VERSION` at line 15. This task then runs the readers of that version.
  - Under entry detail version 5, the placement rule of the usage lists is part of the check. `docs/protocol/mokly-entry-details.md`, section Usage Lists, says that the head of a screen or component file carries both lists exactly when its entries carry their workspace, and that a file of another kind carries neither list.
  - Details reach the receiver as Blobs. The context check depends on the index of this upload, so a reused Blob needs the check again.
  - The cloud may depend on the Mokly crates through their public API, as `docs/protocol/repository-layout.md`, section Boundary, states.
  - A receiver outside this repository uses the Git dependency form of `crates/mokly-model/README.md`.
  - PR #285 added the lenient readers and removed the content checks of `@mokly/viewer`. It merged on 2026-11-06 as `b2196424`.
  - `CHANGELOG.md` lists PR #285 as a breaking change of release 0.19.0, dated 2026-11-12.
  - Since `@mokly/viewer` 0.19.0, `readCatalogueIndex` and `readEntryDetail` check only the format version, and then they return a copy of the value. So they trust the content.
  - On 2026-12-01, when the smaller catalogue JSON branch stated index 10 and entry detail 5 in the protocol docs, the checks are `checkCatalogueIndex` at `packages/viewer/src/catalogue/index_reader.ts:25` and `checkEntryDetail` at `packages/viewer/src/catalogue/detail_reader.ts:23`. In the working tree of 2026-12-09, `checkEntryDetail` is at line 51 of that file.
  - The readers of 0.18.0 still checked every field.
  - At the head of the element inspection branch on 2026-12-04, the same readers still checked only the version, then index version 10 and entry detail version 4.
  - After the merge of that branch, they require index version 11 and entry detail version 5 (`index_reader.ts:25-28` and `detail_reader.ts:51-54`).
  - The app embeds the workspace `@mokly/viewer` of this repository, 0.27.0 at `packages/app/package.json:24` on 2026-12-10, at the head of the smaller catalogue JSON branch, with these readers.
  - Facts about Mokly Cloud, checked on 2026-11-18 at its `main` commit `767be7b2`, except where a line gives another date. The paths and lines are those of this repository.
    - On 2026-11-03, Cloud commit `908484d2` moved the `@mokly/viewer` pin from 0.5.0 to 0.18.0.
    - On 2026-11-17, Cloud commit `6d5163d6` moved the pin to 0.19.0.
    - The Deploy runs of both commits passed, including the job that deploys the production workloads: [run 41685858274](https://github.com/mokly-ai/mokly-cloud/actions/runs/41685858274) for `908484d2`, and [run 44092627866](https://github.com/mokly-ai/mokly-cloud/actions/runs/44092627866) for `6d5163d6`.
    - Since #786 of 2026-12-09, `mkc-config` depends on `mokly-model`, at `crates/mkc-config/Cargo.toml:14`.
    - `crates/mkc-mokly-contract/Cargo.toml` still has no dependency on a Mokly crate.
    - The receiver reads no entry detail.
    - The receiver reads the index only with its own parser. On 2026-11-18 the parser accepted index version 9 only.
    - Since commit `a52bb078a` of 2026-12-02 it accepted index version 10 only: on 2026-12-02, after the merge of #649, the family file change, into the smaller catalogue JSON branch, `CatalogueIndex::parse` at `crates/mkc-mokly-contract/src/index.rs:31-46` accepted only index version 10, through `INDEX_VERSION` at line 15.
    - On 2026-12-02 the branch `calummoore/json-optimisation-plan-4bg8` renumbered the index to 11.
    - The parser answers 426 for another version. It checks only the index fields that the receiver reads.
  - So no part of Mokly Cloud checks the content of an upload beyond the read index fields. The Mokly pages and the cloud pages that the last **Task** step names carry status lines for this gap.
  - The first order of this item was the receiver check first and the viewer upgrade second. That order did not happen.
  - Cloud adopted a viewer that trusts the content before its receiver had the shared lenient index checks or any entry detail check. Cloud still checks the index fields that its receiver reads.
  - So uploaded JSON reaches the viewer without the shared checks now, and private evidence passes no privacy rule of the core.
  - A malformed catalogue is published. The app shows the viewer's error state, whose retry can never succeed, and the GitHub check can show counts for a catalogue that never opens.
  - History: on 2026-11-03, Cloud pinned `@mokly/viewer` 0.5.0, whose readers still checked the content. On the same day, its two content security policies blocked WebAssembly. The check of 2026-11-18 did not cover the WebAssembly fact.
  - The post-merge task [cloud-contract-types-use-mokly-model.md](./cloud-contract-types-use-mokly-model.md) replaces the cloud's own Mokly contract types in `mkc-mokly-contract` with the `mokly-model` types. Both changes touch the same crate.
  - History: an item of 2026-11-28, "The catalogue index nears the file ceiling", proposed moving per-entry fields out of the index. Index 11 does so and already updates the receiver's index gate.
  - History: commit `deb0bcc13` (#667, 2026-12-02), "write comparison copies by reference", settled the earlier [marker checks proposal](https://github.com/mokly-ai/mokly/blob/c55ee81fdb8e61a2a5a8cde724c4dc07eb6bb4d6/plans/follow-ups/equal-before-snapshot-reader-checks.md). Readers accept `sameDocument` without checking its three facts.
- **Task:**
  1. Add `mokly-model` as a workspace dependency of `mkc-mokly-contract`.
     The receiver and the embedded workspace `@mokly/viewer` then read the
     same format numbers.
  2. Before Complete succeeds, read `mokly-viewer/index.json` with
     `readers::index_lenient`. The call site is `complete_upload` at
     `crates/mkc-publications/src/completion.rs:27`, which loads the stored
     index at line 59, before it publishes the attempt. It rejects a current
     record with both `detailId` and `variantOf`, which the cloud receiver
     accepts today, through `public_validation::check_id_placement`, called
     at `crates/mokly-model/src/readers.rs:73`.
  3. Read each current detail file once with `readers::detail_lenient`. Then
     check it with `validate_family` of one
     `mokly_model::family_validation::FamilyValidation` for the upload, which
     also requires the family of the index in index order. With entry detail
     version 5, each current detail file is a family file. The component
     family files are the family files of the component parents of the
     index. Build the validation with `FamilyValidation::new` from the index
     and the read component family files, each a `DetailFileRead`. The head
     of each of those files supplies the component schema, so read those
     files first. The receiver example at `crates/mokly-model/README.md:268-308`
     shows this read order.
  4. Read each removed detail file, a historical file under entry detail
     version 5, with `readers::detail_lenient`. Add no rule that the readers
     do not apply.
  5. Check every detail that the ownership marker lists, under the section "Ownership Marker" of `docs/protocol/cloud/publication-upload-validation.md`. This includes a
     Blob that an earlier upload stored. Check the decoded bytes, after the
     digest and size checks of `docs/protocol/mokly-upload-validation.md`.
  6. Answer HTTP 400 `upload-invalid-bundle` when a check fails, whatever
     `ReadError` the core reader gives, `ReadError::Version` included.
     Publish nothing for that upload. Keep the receiver's own version gates
     before the content check. Only those gates answer HTTP 426
     `upload-unsupported-version`.
  7. Convert each `ReadError` of the content check to the invalid-bundle
     error in one place. The target is `Error::InvalidBundle` of
     `crates/mkc-publications/src/error.rs:25`, with a `Rejection` reason of
     `crates/mkc-mokly-contract/src/error.rs:43` for the content check.
     `ApiError::publication` (`crates/mkc-api/src/upload_error.rs:137`)
     turns that error into `UploadError::InvalidBundle`, which answers
     HTTP 400. Convert no content-check error to `Error::UnsupportedVersion`,
     which answers HTTP 426.
  8. Add one completion case: an index with `schemaVersion` written as
     `11.0` passes the plan, gets HTTP 400 `upload-invalid-bundle` at
     Complete, and publishes nothing. The case fails when a content-check
     `ReadError::Version` maps to HTTP 426. Put it in
     `crates/mkc-api/tests/github/build_upload/completion_tests.rs`, which
     has 233 of its 300 lines. Its harness mints upload grants through real
     queries and drives the public plan, Blob, and Complete routes, so the
     case runs the real content check and reads the HTTP answer. It needs
     Postgres. `crates/mkc-api/tests/github/upload_fixture.py` adapts the
     released envelope and index for these tests.
  9. Make the receiver meet the cloud pages that the Location names. They
     already state the full check through links to the Mokly pages, so they
     need no new rule. Keep the cloud quotas, the 400 answer, and the rule
     that every current and removed path is unique without ASCII case
     sensitivity, because the core readers do not apply it. The decision of
     2026-11-03 stays in `docs/protocol/mokly-upload-validation.md`, section
     Catalogue Content, and the cloud pages link it. Rewrite the section
     "Reader Conformance And Cloud Checks" of
     `docs/protocol/cloud/publication-review.md` for the reader that the
     receiver then runs.
  10. Deploy the receiver, and smoke-test it. Publish with the steps of the
      section "Interactive Local Procedure" of `docs/ops/publish-smoke.md`,
      against the deployed API in place of the local one. Set `MOKLY_ENDPOINT`
      to the upload endpoint `{API origin}/v1/projects/{project id}/publications`
      of a project, and `MOKLY_TOKEN` to a publishing token of that project.
      The production API origin is `https://api.mokly.ai`, under
      `docs/ops/production.md:11`. Run `mokly publish` with the CLI from
      `npm run build` until the CLI floor rises to the first release that
      writes index 11. After that, use the newest npm release when it meets the
      CLI floor, and the workspace CLI otherwise. The required publish smoke,
      the live smoke of the section "Live Smoke" of
      `docs/protocol/cloud/mokly-fixture-regeneration.md`, makes the same
      choice.
      - Publish a good catalogue, such as `examples/basic/mokly.config.json`.
        Cloud accepts it, and the embedded viewer shows it.
      - Publish a bad catalogue, for example one with `usage` in an index
        record, or a detail whose usage row has an invalid `instanceKey`. A
        table record stores no key since entry detail 5. Cloud answers HTTP
        400 `upload-invalid-bundle`, and the CLI reports
        `upload-invalid-bundle`.
  11. Remove the receiver clauses of the status lines that link this item
      from `docs/protocol/mokly-upload-validation.md`,
      `docs/protocol/mokly-catalogue-serialization.md`,
      `docs/protocol/mokly-viewer-namespace.md`,
      `docs/protocol/mokly-component-props.md`,
      `docs/protocol/mokly-component-usage-records.md`,
      `docs/protocol/mokly-entry-details.md`, and
      `docs/architecture/package-boundary.md`. Keep status clauses owned by
      other follow-up items. Remove the status lines that link this item from
      the cloud pages `docs/protocol/cloud/publication-review.md`,
      `docs/protocol/cloud/publication-upload-validation.md`,
      `docs/protocol/cloud/publication-upload-exchange.md`, and
      `docs/protocol/cloud/viewer-catalogue.md`. From the status line of
      `docs/protocol/cloud/mokly-artifact-compatibility.md`, remove only the
      receiver clause. Keep each clause that links other work. Update the sentence of
      `crates/mkc-mokly-contract/README.md` that says which index fields the
      reader checks.
- **Impact if no action:** Cloud publishes uploads that the shared checks refuse, so private evidence can be published. A malformed catalogue opens to an error state that Try again cannot fix, while the GitHub check shows its counts.
- **Needs:**
  - Deploy access for the smoke test of the deployed receiver.
  - The change that raises the index to version 11 and the entry detail to
    version 5, on `main`. It is on the branch
    `calummoore/json-optimisation-plan-4bg8`, with its context check for
    family files, `FamilyValidation::validate_family` at
    `crates/mokly-model/src/family_validation.rs:50`. After that change, the
    receiver accepts index version 11 only.
  - Option A of
    [index-reject-lists-name-moved-fields.md](./index-reject-lists-name-moved-fields.md),
    before this task or with it. Until then, step 2 refuses an index that
    holds one of the five fields that index 11 moved as an additive field.
  - The answer of
    [historical-file-unchecked-against-index.md](./historical-file-unchecked-against-index.md).
    It decides whether step 4 also calls a new core function that checks a
    historical file against its removed index record, or whether steps 2 to
    5 become one core call.
  - The answer of
    [upload-misses-family-files.md](./upload-misses-family-files.md). It
    decides whether the receiver task gets a rule for missing or misplaced
    family and historical files, or whether steps 2 to 5 become one core call.
  - A Mokly CLI that writes index version 11 and entry detail version 5, for
    the smoke test. Releases `v0.25.0`, `v0.25.1`, `v0.26.0`, and `v0.27.0` write index version 10 and entry detail version 4. So the smoke test uses the workspace CLI from `npm run build` until the CLI floor rises to the first release that writes index 11. From then on, it uses the newest npm release when that release meets the CLI floor, and the workspace CLI otherwise. The required publish smoke, the live smoke of the section "Live Smoke" of `docs/protocol/cloud/mokly-fixture-regeneration.md`, makes the same choice.
- **Done when:** The deployed Cloud receiver rejects the bad upload with HTTP
  400 `upload-invalid-bundle`, and the CLI reports `upload-invalid-bundle`.
  Every rejection of the content check answers HTTP 400, whatever `ReadError`
  the core reader gives. Only the receiver's own version gates answer
  HTTP 426. The completion case of step 8 passes: an index with
  `schemaVersion` written as `11.0` gets HTTP 400 at Complete, and Cloud
  publishes nothing. The receiver accepts the good upload, and the embedded
  viewer shows that catalogue. The status lines that link this item are gone
  from four cloud pages under `docs/protocol/cloud/`: `publication-review.md`,
  `publication-upload-validation.md`, `publication-upload-exchange.md` and
  `viewer-catalogue.md`. From the status
  line of `docs/protocol/cloud/mokly-artifact-compatibility.md`, only the
  receiver clause is gone, and the other clauses stay. The receiver clauses
  are gone from the status lines of these seven Mokly pages, and the other
  clauses of those lines stay:
  - `docs/protocol/mokly-upload-validation.md`
  - `docs/protocol/mokly-catalogue-serialization.md`
  - `docs/protocol/mokly-viewer-namespace.md`
  - `docs/protocol/mokly-component-props.md`
  - `docs/protocol/mokly-component-usage-records.md`
  - `docs/protocol/mokly-entry-details.md`
  - `docs/architecture/package-boundary.md`
- **Related:**
  - [cloud-compatibility-stale-version-claims.md](./cloud-compatibility-stale-version-claims.md)
    states the equivalent-spelling rule of the index gate at
    `docs/protocol/cloud/publication-review.md:26-28`, which accepts the
    integer 11 only. Under its option B, it replaces those sentences with a
    link to the gate list of `publication-upload.md`. Step 9 of this task
    rewrites another section of that page. Neither item waits for the other.
  - [unsupported-version-message-blames-service.md](./unsupported-version-message-blames-service.md):
    the same message. The Background here quotes the 426 message of the CLI
    as the reason against HTTP 426 for a content check, and its option B
    changes that message. Each wording of the message reports a version
    mismatch, so the rule here stays. It is also the same 426 gate of
    `docs/protocol/mokly-upload-validation.md:11-18`. Neither item waits for
    the other.
  - [upload-plan-index-version-status.md](./upload-plan-index-version-status.md):
    the same split, the same gate and the same page. It adds the HTTP 426 of
    an unsupported index version to the rejection table of
    `docs/protocol/mokly-upload-validation.md:22`. That table keeps HTTP 426
    for the version gates and 400 or 422 for a failed content check, the
    split that the rule here follows. Its option D states the 426 row for
    each versioned file of the Plan archive. Step 6 here keeps that 426
    version gate before the content check. Step 11 edits the status line of
    the same page, so one change can carry both edits. Neither item waits
    for the other.
  - [cloud-contract-types-use-mokly-model.md](./cloud-contract-types-use-mokly-model.md):
    the same crate and the same dependency. That task replaces the Mokly
    contract types of `mkc-mokly-contract` with the `mokly-model` types, and
    step 1 here adds `mokly-model` as a dependency of that crate. Both add
    `mokly-model` to `mkc-mokly-contract`, so one branch can add it for both,
    or the later one adapts.
  - [cloud-element-comments-alignment-step.md](./cloud-element-comments-alignment-step.md)
    owns a clause of the status line of
    `docs/protocol/cloud/mokly-artifact-compatibility.md`. When step 11
    removes the receiver clauses of that line, keep that clause.
  - [hosted-upload-reuse-check.md](./hosted-upload-reuse-check.md) confirms
    that uploads reuse unchanged detail Blobs. This task checks those reused
    Blobs again against each new index.
  - [cloud-removed-detail-source.md](./cloud-removed-detail-source.md) checks
    the same embedded viewer upgrade for removed entries.
  - [stored-index-blocking-adapter.md](./stored-index-blocking-adapter.md):
    the same code. The content check of this task reads the stored index at
    Complete, through the `load` call at
    `crates/mkc-publications/src/completion.rs:131` that that item changes.
  - [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md)
    asks whether the core readers reject a `story.url` that is not a web
    address. This task carries that rule to Mokly Cloud uploads.
  - [index-readers-accept-misplaced-story.md](./index-readers-accept-misplaced-story.md)
    asks whether the core readers reject a `story` field outside a current
    component record. This task carries that rule to Mokly Cloud uploads.
  - [public-reader-depth-limit.md](./public-reader-depth-limit.md) asks
    whether the depth limit of 128 leaves the privacy walk of the lenient
    readers. Today that limit rejects an index whose entry path has 64
    segments, so this task inherits it.
  - [usage-record-format-versions.md](./usage-record-format-versions.md)
    records the earlier compatibility gap for story usage. Index 11 and
    entry detail 5 carry those usage rules together. This task runs their
    current readers at upload.
  - [receiver-buffered-decode-lint.md](./receiver-buffered-decode-lint.md)
    covers the same class: the core readers that this task runs on uploads
    parse the whole text into one `serde_json::Value`, and its lint covers
    only `crates/mkc-mokly-contract/src`.
  - [contract-view-pairs-type.md](./contract-view-pairs-type.md) shares a
    rule: the core reader of this task refuses repeated view pairs, which is
    option C of that item.
  - [index-parse-copies-titles.md](./index-parse-copies-titles.md) shares
    the parser: the second index parse that this task adds must fit the
    memory bound that that item chooses.
  - [empty-generation-publish-unchecked.md](./empty-generation-publish-unchecked.md):
    a check that protects this work. Its option E publishes the real
    `mokly publish --base HEAD` output, whose comparison generation holds no
    file, through the whole Cloud path in each gate run. So the gate fails
    when the Complete check of steps 2 to 5 rejects an empty generation.
    Step 10 here can smoke-test the same case. Neither item waits for the
    other.
  - [upload-misses-family-files.md](./upload-misses-family-files.md): work
    that waits for its answer. It asks whether a receiver rejects an upload
    that lacks a family file or a historical file. Under its option B, steps
    2 to 5 become one core call. Under its option A, steps 3 and 4 get the
    rule, and step 4 drops "Add no rule that the readers do not apply".
  - [readers-keep-separate-version-gates.md](./readers-keep-separate-version-gates.md)
    changes the same readers: its option A replaces the version step of
    `payload` in `crates/mokly-model/src/readers.rs`, through which
    `index_lenient` and `detail_lenient` read each upload of this task. After
    A, a document with a wrong version and a payload number out of range,
    such as `1e400`, gives `ReadError::Version`, not `ReadError::Invalid`.
    This task answers HTTP 400 for every rejection of the content check,
    whatever `ReadError` the core reader gives. Only the receiver's own
    version gates answer HTTP 426. So A changes no answer of an upload. The
    completion case of step 8 checks that a content-check
    `ReadError::Version` keeps HTTP 400.
  - [version-failure-card-offers-only-reload.md](./version-failure-card-offers-only-reload.md)
    shares a cause: until this task lands, an upload with an older entry
    detail version is stored and shows the version failure card, whose only
    action cannot open another publication.
  - [published-source-paths-have-no-validated-type.md](./published-source-paths-have-no-validated-type.md)
    interacts with this task: `readers::index_lenient` rejects an index whose
    entry `sourcePath` breaks the source path rule, so after this task Mokly
    Cloud refuses such an upload. Since 2026-12-05 the build fails each
    defining module of a JavaScript entry whose path breaks the rule, as
    discovery fails each matched file, so no writer of today publishes such a
    path. That item gives each published source path one validated type, so
    that a later writer cannot publish one either. Neither item waits for the
    other.
  - [cloud-version-gate-copies.md](./cloud-version-gate-copies.md): the same gates and the same page. That item keeps one list of the receiver's version gates on the cloud pages. This task adds no version gate to that list. The content check answers HTTP 400 for an index with `schemaVersion` written as `11.0`, and only the gates of the list answer HTTP 426. So neither item changes the list for the other. Its option B moves the statement of the receiver version gates on `docs/protocol/cloud/mokly-artifact-compatibility.md`, section Version Boundary, and step 11 here removes the receiver clause of the status line of that page. The branch that lands second keeps the change of the other. Neither item waits for the other.
  - [index-and-detail-readers-keep-unknown-fields.md](./index-and-detail-readers-keep-unknown-fields.md): the same input. The embedded viewer keeps every unknown field of an index or a detail that the lenient readers accept. Neither item waits for the other.
  - [two-decoders-for-tagged-props.md](./two-decoders-for-tagged-props.md)
    changes the decode of tagged props in `mokly-model`, which the readers
    of this task run on every upload.
  - [usage-check-reencodes-props.md](./usage-check-reencodes-props.md)
    removes a second encode from `usage_context::validate_with`, the
    in-memory usage check. Step 3 of this task does not run that check. The
    reader computes each props key once: `keyed_usage_props` at
    `crates/mokly-model/src/detail_validation.rs:110`, which
    `crates/mokly-model/src/detail_records.rs:152` calls, calls
    `material::decode_keyed`. `FamilyValidation` computes no key, and its
    table check only decodes the props, at
    `crates/mokly-model/src/detail_view_check.rs:23`.
  - [fallback-keys-checkout-folder.md](./fallback-keys-checkout-folder.md):
    a former shared status line. Until 2026-12-01, when the smaller
    catalogue JSON branch stated index 10 and entry detail 5 in the protocol
    docs, the status line of `docs/protocol/mokly-shell-delivery.md` named both items.
    Now that line links only that item, and the status line of
    `docs/protocol/mokly-entry-details.md` links only this item. So step 11
    here and option A there edit different lines. Neither item waits for the
    other.
  - [usage-slot-name-check-scans-declared-slots.md](./usage-slot-name-check-scans-declared-slots.md): code that this work runs. The receiver check of an upload would run `usage_references::validate`, whose slot name check scans the declared slots of each component. Neither item waits for the other.
  - [publish-smoke-switch-waits-for-floor.md](./publish-smoke-switch-waits-for-floor.md): the same switch point. Step 10 and **Needs** here copy the point at which the required publish smoke changes from the workspace CLI to the newest npm release. Options B and C there move that point, so they also change those lines here. Neither item waits for the other.
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md): the same file. That item splits `crates/mokly-model/README.md` and moves the context rules that this item cites at lines 149-165, 175-177 and 179-183. The branch that lands second updates the citations. Neither item waits for the other.
  - [select-option-builder.md](./select-option-builder.md): the same status line. `docs/protocol/mokly-component-props.md:3` names both items, and step 11 here removes only the receiver clause. Its option F adds a receiver check of each select in the Rust read-model reader, which this task would then run on each upload. This task treats select options as a producer rule. Neither item waits for the other.
  - [oversized-family-loses-size-warning.md](./oversized-family-loses-size-warning.md) and [serve-size-warning-for-reused-families.md](./serve-size-warning-for-reused-families.md): the same status line. `docs/protocol/mokly-catalogue-serialization.md:3` names this item and both of them, and step 11 here removes only the receiver clause. Each of them removes its own clause. Neither item waits for the other.
  - [readers-build-checked-positions.md](./readers-build-checked-positions.md): code that this task runs. In `readers::detail` and `readers::detail_lenient`, each position site checks its own positions. That item makes each reader build checked positions, with the same refusals. Neither item waits for the other.
  - [contract-violation-table-test.md](./contract-violation-table-test.md): the same rules. It tests the checks of `detail_context.rs` and `family_validation.rs` that this task runs on each upload. A check with no rejecting test can let a receiver accept a payload that the contract rejects. Neither item waits for the other.
  - [screens-api-reparses-index.md](./screens-api-reparses-index.md): the same completion path. Its option C stores the screen titles in the ready transaction, and step 2 here parses the stored index before Complete. Both items link `stored-index-blocking-adapter.md` and `index-parse-copies-titles.md`. Neither item waits for the other.
  - [index-reject-lists-name-moved-fields.md](./index-reject-lists-name-moved-fields.md): work that this task waits for. The reject lists of `readers::index_lenient` still name five fields that index 11 moved, so step 2 here would refuse an index that holds one of them as an additive field. Its option A lands before this task, or with it.
  - [rust-readers-accept-position-cycles.md](./rust-readers-accept-position-cycles.md): code that this task runs. Step 4 reads each historical file only with `readers::detail_lenient`, which today accepts a cycle through a slot's owner or source slot that the viewer refuses. Under the options that make the Rust walk follow every position, step 4 refuses such a file with no rule of its own. Neither item waits for the other.
  - [historical-file-unchecked-against-index.md](./historical-file-unchecked-against-index.md): work that waits for its answer. No core function checks a historical file against its removed index record, so step 4 accepts a historical file that the viewer's fence refuses. Under its options A and B, step 4 also calls a new core function. Under its option C, steps 2 to 5 become one core call.
  - [index-corpus-copies-example-index.md](./index-corpus-copies-example-index.md): the same page and the same reader. Step 9 here rewrites the section "Reader Conformance And Cloud Checks" of `docs/protocol/cloud/publication-review.md`, which holds the corpus sentences at lines 98-110 that the options C and D of that item change. Step 2 here runs `readers::index_lenient`, a reader that refuses a stale record. The **Impact** of that item warns that such a reader, if it joins the corpus check, refuses every accepted case. The branch that lands second keeps the words of the first. Neither item waits for the other.
  - [readers-skip-component-variant-props.md](./readers-skip-component-variant-props.md): code that this task runs. Its options B and C remove the owner filter of the member props check at `crates/mokly-model/src/detail_decode.rs:130`, which steps 3 and 4 run through `readers::detail_lenient`. Its option C also moves the variant branch of the family check at `crates/mokly-model/src/detail_context.rs:161-166`, which step 3 runs through `validate_family`. A receiver then refuses no new current upload, because the family check already refuses such a file. Neither item waits for the other.
  - A weak link, code that this task runs: [component-variants-copy-family-controls.md](./component-variants-copy-family-controls.md) (it changes how a component variant holds its controls, which the readers of steps 3 and 4 check with `ContractViolation::ControlOrder`) and [test-index-edits-keep-unknown-fields.md](./test-index-edits-keep-unknown-fields.md) (it checks the base of the cloud index corpus `crates/mkc-mokly-contract/fixtures/index-cases.json` with the strict reader, beside the lenient reader of step 2). Neither item waits for the other.
  - A weak link, the same files or code: [model-readme-reasons-sentence.md](./model-readme-reasons-sentence.md) (it rewords the detail validation lines of `crates/mokly-model/README.md`, whose context rules and receiver example this task cites), [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md) (it joins the error helper copies of `detail_context.rs` and `detail_validation.rs`, which the readers of steps 2 to 4 run), [rust-unused-public-items-check.md](./rust-unused-public-items-check.md) (the lenient readers and `FamilyValidation` have no product caller until step 2 calls them, so its check would list them first), [screen-page-memory-bound.md](./screen-page-memory-bound.md) (the same receiver index checks: its title rules are in `crates/mkc-mokly-contract/src/index_validation.rs:63-68`, beside which step 2 adds the lenient index read), [log-text-states-unsettled-outcome.md](./log-text-states-unsettled-outcome.md) (it names the log message at `crates/mkc-publications/src/completion.rs:68`, in the Complete path where step 2 adds the content check), [fixture-authored-inputs-untested.md](./fixture-authored-inputs-untested.md) (the same page: it cites `docs/protocol/cloud/mokly-fixture-regeneration.md`, whose section "Live Smoke" sets the CLI choice of step 10), and [pr-39-doc-fixes-still-apply.md](./pr-39-doc-fixes-still-apply.md) (its fix 3 edits "Interactive Local Procedure" of `docs/ops/publish-smoke.md`, which step 10 here uses). Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records text problems of this item that a later branch fixes, in its entries of 2026-12-08 and 2026-12-09, and it names this item in its **Related** slot. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): it records older text problems of this item, in lines that the branch of its **Added** line did not change. Neither item waits for the other.
  - [rust-test-only-items.md](./rust-test-only-items.md): a weak link, the same file at other lines. Its option A moves the test-only items of `crates/mokly-model/src/detail_validation.rs` out of the product code. Neither item waits for the other.
  - [readers-refuse-decimal-integer-spellings.md](./readers-refuse-decimal-integer-spellings.md): the receiver result for `11.0`. Its option C makes `index_lenient` accept an index with `schemaVersion` written as `11.0`, so that index passes Complete, and the answer of HTTP 400 in the version gate lines of **Background** here changes. Neither item waits for the other.
  - [mcp-index-read-refuses-prop-schema-keyword.md](./mcp-index-read-refuses-prop-schema-keyword.md): the same type. Its option E keeps the refusal of an unknown prop schema keyword in the lenient readers with an explicit check, so the receiver check of this task keeps it too.
  - [lenient-readers-refuse-prop-schema-keywords.md](./lenient-readers-refuse-prop-schema-keywords.md): its answer decides whether the lenient readers that this task runs accept an unknown prop schema keyword, as `docs/protocol/mokly-catalogue-serialization.md`, section "Versions", says.
  - [entry-path-has-no-length-limit.md](./entry-path-has-no-length-limit.md): a weak link. Its option B adds length limits to `is_entry_path`, which the lenient readers of this task call, so it changes which uploads this check refuses.
- **Action:** decide after merge, because the work depends on the open items `historical-file-unchecked-against-index.md` and `upload-misses-family-files.md`, whose options the user must choose.
