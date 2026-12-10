# Pages and code copy the accepted format versions

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 86 of round 2 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`,
  "Cloud compatibility leaves out the ownership gate": the wider fix that the
  branch split off, and two problems outside the scope of its check.
  Updated on 2026-12-04, from branch
  `calummoore/element-inspection-core-answers-m25-g9kh`, pull request #715,
  with the copies that the change of the index gate to 10 left wrong. Widened
  on 2026-12-09 from the final review of the smaller catalogue JSON change,
  branch `calummoore/json-optimisation-plan-4bg8`: the hand copies of the
  index version in the code, and option D. Widened again on 2026-12-09 from
  the review of the fix pass of that change: the hand copy of the entry
  detail version in an app test.
- **Location:**
  - The gate text: `docs/protocol/cloud/publication-upload.md:53-61`, with
    its refused versions at lines 60-61,
    `docs/protocol/cloud/mokly-artifact-compatibility.md:116-121`, and
    `docs/protocol/cloud/cloud-build-runner.md:150-151`.
  - The links to the section Version Boundary:
    `docs/protocol/cloud/publication-ingest-lifecycle.md:127`,
    `docs/protocol/cloud/publication-upload-exchange.md:28`,
    `docs/protocol/cloud/repository-typescript.md:46`,
    `docs/protocol/cloud/cloud-build-runner.md:151` and
    `docs/protocol/cloud/publication-upload.md:62`.
  - The other copies of the receiver gates: the sentence "Mokly Cloud reads
    upload metadata v3 and catalogue v11" in the section "Rejection Before
    Interpretation" of `docs/protocol/mokly-format-versions.md`, and the
    receiver line "The cloud receiver reads index version 9 only" in the
    **Background** of `plans/follow-ups/hosted-upload-reuse-check.md`.
  - The comments `docs/mockups/src/_tests_/catalogue-index.ts:5`,
    `packages/app/src/viewer/catalogue-source.web.ts:115`,
    `packages/app/src/viewer/host.ts:103`,
    `packages/app/src/_tests_/viewer/fixtures.ts:8` and
    `packages/app/src/_tests_/viewer/version-failure.spec.ts:22`.
  - The test title `packages/app/src/_tests_/publish.test.ts:24`, and the
    expected messages `packages/app/src/_tests_/viewer/catalogue-source.test.ts:59`
    and `packages/app/src/_tests_/viewer/version-failure.spec.ts:36`.
  - The drawn message `docs/mockups/src/screens/product/viewer/version-screen.tsx:20`
    and its check `docs/mockups/src/_tests_/viewer-recovery.spec.ts:92`.
  - The gate constants `packages/viewer/src/catalogue/index_reader.ts:11` and
    `packages/viewer/src/catalogue/detail_reader.ts:39`, and the protocol
    fixtures `docs/protocol/fixtures/catalogue.json:203` and
    `docs/protocol/fixtures/entry-details.json:182`.
- **Reason:** Each code copy of an accepted version names the version that
  its gate accepts today, and the three wrong copies, which refuse too few index
  versions, leave out the marker gate, or give index 9, are older than the
  change that found the hand copies.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Version gate:** a check that refuses a format version that it does not
    accept, such as the HTTP 426 `upload-unsupported-version` of the Mokly
    Cloud receiver.
  - **Upload envelope and ownership marker:** the files `mokly-upload.json`
    and `.mokly-export-artifact` of an upload, both now at version 3, which
    the text calls "envelope 3" and "marker 3".
  - **Index gate:** `readCatalogueIndex` in
    `packages/viewer/src/catalogue/index_reader.ts`, which refuses each index
    version other than `CATALOGUE_INDEX_VERSION`, 11.
  - **Detail gate:** the check of
    `packages/viewer/src/catalogue/detail_reader.ts`, which refuses each entry
    detail version other than `ENTRY_DETAIL_VERSION`, 5, at line 33.
  - **CLI floor:** `MIN_MOKLY_VERSION` at
    `crates/mkc-build-sandbox/src/versions.rs:6`, now 0.25.0, the oldest
    repository CLI that the cloud build runner runs.
- **Background:**
  - The catalogue index is the file `mokly-viewer/index.json`. "Index 10"
    and "index 11" are its format versions.
  - The receiver accepts envelope 3, marker 3 and index 11 only. Each other
    version gets HTTP 426.
  - `crates/mkc-mokly-contract/src/bundle_validation.rs:25-28` reads the
    envelope and the marker.
  - `parse` at `crates/mkc-mokly-contract/src/inventory.rs:62-64` gates the
    marker at `MARKER_VERSION`, 3, which line 16 sets.
  - `crates/mkc-mokly-contract/src/index.rs:31-39` gates the index at
    `INDEX_VERSION`, 11.
  - `crates/mkc-mokly-contract/src/_tests_/inventory_tests.rs:73` tests the
    marker gate.
  - On 2026-12-02 the review of pull request #667, commit `deb0bcc13`, found
    that two pages described the receiver gates of envelope 3, marker 3 and
    index 10.
  - Two copies left out marker 3 then: the build runner page and the item
    `plans/follow-ups/unsupported-version-message-blames-service.md`.
  - The index 11 merge is the merge of `main` at `5cec8d4f2`, with pull
    request #667, into the branch `calummoore/json-optimisation-plan-4bg8` on
    2026-12-02. It corrected the two copies.
  - Since then, three pages link the section Version Boundary of
    `mokly-artifact-compatibility.md` for the accepted versions:
    `publication-ingest-lifecycle.md:127`,
    `publication-upload-exchange.md:28` and `repository-typescript.md:46`.
  - `cloud-build-runner.md:151` links that section for the refusal of index 10.
  - `publication-upload.md:62` links that section for the reason that the
    receiver has no producer version floor.
  - Three more links point at that section for the accepted versions: the
    runbook line `docs/ops/mokly-release-cutover.md:107`,
    `scripts/cloud/README.md:6` and `infra/tests/fixtures/README.md:79`.
  - `docs/ops/mokly-release-cutover.md:66` also links that section, for the
    versions that the app and the receiver read.
  - Two pages still each state the gate list and the HTTP 426 outcome:
    `publication-upload.md:53-61` and `mokly-artifact-compatibility.md:116-121`.
  - The compatibility page also owns the rule that an artifact must be a
    JSON object before its version is read, and the decision that artifact
    versions are the boundary.
  - The gate list of `publication-upload.md` leaves out indexes 9 and 10. Its
    lines 60-61 say: "Envelopes 1 and 2, markers 1 and 2 and indexes 8 and
    earlier are all refused with that outcome."
  - Commit `a52bb078a` of 2026-12-02 raised the index gate from 9 to 10 and
    changed only line 54 of the list. The index 11 change also left the
    refused versions as they were.
  - In the section "Rejection Before Interpretation" of
    `docs/protocol/mokly-format-versions.md`, the sentence "Mokly Cloud reads
    upload metadata v3 and catalogue v11" restates the receiver gates and
    leaves out the marker 3 gate.
  - The **Background** of the post-merge task
    `plans/follow-ups/hosted-upload-reuse-check.md` says "The cloud receiver
    reads index version 9 only", while the receiver accepts index 11 only.
  - Release 0.14.0 shipped marker 3 with envelope 2. So each producer that
    writes envelope 3 already writes marker 3.
  - The CLI floor stays at 0.25.0 until a cutover step raises it after the
    first release that writes index 11.
  - Releases 0.25.0 to 0.27.0 write index 10, so the receiver refuses them,
    also when they meet the CLI floor. `cloud-build-runner.md:150-151` states
    this.
  - The generated type `CatalogueIndexVersion = 11` at
    `packages/model/src/generated/model.ts:102`, which
    `crates/mokly-model/src/versions.rs:4` generates, types the TypeScript
    gate constant `CATALOGUE_INDEX_VERSION` at
    `packages/viewer/src/catalogue/index_reader.ts:11`.
  - The receiver keeps its own constant, `INDEX_VERSION: u64 = 11`, at
    `crates/mkc-mokly-contract/src/index.rs:15`.
  - The package entry `packages/viewer/src/index.ts` exports
    `readCatalogueIndex` at line 27 and `MoklyVersionError` at line 32, but
    not `CATALOGUE_INDEX_VERSION`.
  - Repository specs import the constant by source path, for example
    `tests/browser/static_cors.spec.ts:6`. The app and the cloud mockups
    import the package as `@mokly/viewer`.
  - The protocol fixture `docs/protocol/fixtures/catalogue.json` is the
    published example index. Its `schemaVersion` is 11, at line 203.
  - The contract check reads that fixture through `readCatalogueIndex`.
  - The app test file `catalogue-source.test.ts` already reads that fixture
    as `indexFile`, through
    `packages/app/src/_tests_/viewer/catalogue-source-fixture.ts:8`.
  - Nine places in the app and the cloud mockups name index version 11 by
    hand:
    - Five comments: "index 11 and detail 5" at
      `docs/mockups/src/_tests_/catalogue-index.ts:5`, "catalogue index v11"
      at `catalogue-source.web.ts:115`, `host.ts:75` and `fixtures.ts:8`, and
      "validated the index at version 11" at `version-failure.spec.ts:22`.
    - The test title "the test publisher sends envelope v3, marker v3 and
      index v11" at `publish.test.ts:24`. It copies the envelope and marker
      versions too. Its body asserts envelope 3 and marker 3 with literals,
      reads the index through `readCatalogueIndex`, and checks no index
      number.
    - The expected message "this viewer supports version 11." at
      `catalogue-source.test.ts:59`, in a loop over the versions 10 and 12.
    - The drawn message "Unsupported Mokly catalogue version 10; this viewer
      supports version 11." at `version-screen.tsx:20`, and the same text in
      its check at `viewer-recovery.spec.ts:92`.
  - Two places in the app and the cloud mockups name entry detail version 5
    by hand:
    - The comment "index 11 and detail 5" at
      `docs/mockups/src/_tests_/catalogue-index.ts:5`, which also names the
      index version.
    - The expected message "Unsupported Mokly detail version 3; this viewer
      supports version 5." at `version-failure.spec.ts:36`. The spec
      publishes a detail of version 3, and the detail gate refuses it.
  - The protocol fixture `docs/protocol/fixtures/entry-details.json` holds
    entry details of `schemaVersion` 5, for example at line 182.
  - `catalogue-source.test.ts:111` already reads that file.
  - `packages/app/src/_tests_/viewer/source-store.test.ts:50` writes the same
    detail message as sample input to the source store. No gate produces or
    checks it, so it is not a copy of the accepted version.
  - `tests/viewer_generated_delivery.test.ts:22` asserts
    `error.supported === 11` after it calls `readCatalogueIndex` with the
    index versions 1 to 10.
  - That test tests the index gate itself, as
    `packages/viewer/tests/index_reader.test.ts:75` does. So its literal is
    the expected value of a test of the gate, not a copy behind the gate.
  - The comments, the title and the drawn message go stale with no failing
    check.
  - The tests at `catalogue-source.test.ts:59` and
    `version-failure.spec.ts:36` fail at each raise of their version, so each
    raise edits them by hand, but they find no defect.
  - On 2026-12-09 a review fix deleted six test assertions that compared an
    index read through the index gate with 11.
  - The same fix made `tests/helpers/static_exchange.ts` read the uploaded
    index through `readCatalogueIndex`.
  - The same fix replaced the versions in `docs/mockups/README.md` with a
    link to the version inventory,
    `docs/protocol/mokly-format-versions.md#version-inventory`.
  - The shared `testing` skill says: "Read ... file formats through the
    product's readers and builders, or through one test helper." It also
    says: "Never compute an expected value with the code under test."
- **Problem:** Two protocol pages still state the same receiver version
  gates: envelope 3, marker 3, index 11 and HTTP 426, at
  `docs/protocol/cloud/publication-upload.md:53-59` and
  `docs/protocol/cloud/mokly-artifact-compatibility.md:118-120`. Nine places
  in the app and the cloud mockups name index version 11 by hand, and an app
  test and a mockup comment name entry detail version 5 by hand, at
  `version-failure.spec.ts:36` and `catalogue-index.ts:5`. The refused versions of the gate list leave out
  indexes 9 and 10, the format versions page leaves out the marker 3 gate,
  and `plans/follow-ups/hosted-upload-reuse-check.md` still gives index 9.
- **Impact if no action:** A later format change must update both page
  copies and the copies in ten code places, and a missed copy states a wrong
  version, as the mockups README did on `main`. A reader can treat the marker
  version as free, although an unsupported marker version returns HTTP 426.
- **Root question:** Where does each accepted format version live, so that a
  version change edits one place?

- **Options:**
  - **A.** Keep both page copies with the corrected marker rule, and keep the
    copies in ten code places. Cost: each format change edits two pages and
    ten code places by hand, and a missed copy states a wrong version with no
    failing check. Correct each wrong copy where it is: add indexes 9 and 10
    to the refused versions of `publication-upload.md:60-61`, add the marker
    3 gate to the sentence of `docs/protocol/mokly-format-versions.md`, and
    correct index 9 to 11 in `plans/follow-ups/hosted-upload-reuse-check.md`.
    Effort: Small.
  - **B.** State the version gates once in the section "Envelope And
    Versions" of `publication-upload.md`, and add indexes 9 and 10 to its
    refused versions. Link that section from the section Version Boundary of
    `mokly-artifact-compatibility.md`. Keep the object rule and the decision
    on artifact versions in the compatibility page. Let
    `docs/protocol/mokly-format-versions.md` link the same section for the
    receiver gates, and correct the follow-up item as in A. Effort: Small.
    - Point the links of `publication-ingest-lifecycle.md:127`,
      `publication-upload-exchange.md:28`, `repository-typescript.md:46` and
      `cloud-build-runner.md:151` at the section of `publication-upload.md`.
      `publication-upload.md:62` keeps its link, because the decision about
      the producer floor stays in the compatibility page.
    - Point the links of `docs/ops/mokly-release-cutover.md:107`,
      `scripts/cloud/README.md:6` and `infra/tests/fixtures/README.md:79` at
      the same section, because they name the accepted versions.
      `docs/ops/mokly-release-cutover.md:66` keeps its link, because it names
      the versions that the app reads too.
    - Cost: nine links change, two new and seven repointed, and `cloud-build-runner.md` is at the 250-line
      cap, so its edit must add no line. B does not reach the code copies.
  - **C.** Name the index version and the entry detail version in the app
    and mockup code only through the gates and the protocol fixtures, with no
    new package export. Effort: Small.
    - Drop the number from the five comments. They then say "the catalogue
      index" or "the index that the viewer accepts". The comment at
      `catalogue-index.ts:5` also drops "detail 5", and says, for example,
      "each version that the viewer accepts". The version inventory holds
      the numbers.
    - Rename the test of `publish.test.ts:24` to "the test publisher sends
      the envelope, the marker and the index that the receiver accepts". The
      body keeps its literal asserts of envelope 3 and marker 3.
    - In `catalogue-source.test.ts:59`, take the supported version from
      `indexFile.schemaVersion`, and loop over the version before it and the
      version after it. The expected message then comes from the protocol
      fixture, a spec file, not from the gate, so the test keeps the rule
      that no expected value comes from the code under test.
    - In `version-failure.spec.ts:36`, take the supported version of the
      expected message from the `schemaVersion` of a detail of
      `docs/protocol/fixtures/entry-details.json`, read as
      `catalogue-source.test.ts:111` reads that file. The expected message
      then comes from a spec file, not from the detail reader.
    - In `version-screen.tsx:20`, build the drawn message from the
      `schemaVersion` of the protocol fixture, imported by path as
      `docs/mockups/src/screens/design/site/parts/version.ts:3` imports
      `packages/mokly/package.json`.
    - In `viewer-recovery.spec.ts:92`, build the expected message with the
      spec's own words and the `schemaVersion` of
      `docs/protocol/fixtures/catalogue.json`, as the app test does. The
      expected message then comes from a spec file, not from the screen that
      the spec tests, and the screen exports nothing new.
    - Cost: the mockup bundle imports the protocol fixture for one number,
      and the mockup build must accept a JSON import from `docs/protocol`. No
      behaviour changes.
  - **D.** Add a local ESLint rule under `scripts/eslint/` for the test
    folders. It refuses a number literal that a test compares with a
    `schemaVersion` member. The unit tests of the gates and the fixtures that
    write a version as input take an exemption. Effort: Medium.
    - Cost: the always-on rules say to add no new lint without asking the
      user, so it needs the user's approval.
    - The rule must know the field name and the forms of a comparison. So a
      copy in another form, such as "supports version 11" in a message,
      passes.
    - So it reaches neither expected message, at `catalogue-source.test.ts:59`
      and `version-failure.spec.ts:36`. Only C reaches these two copies.
    - Neither C nor D reaches a check of the `supported` field of a
      `MoklyVersionError`. On 2026-12-09 a review fix deleted the only such
      check in the app. The one left, at
      `tests/viewer_generated_delivery.test.ts:22`, tests the index gate
      itself, so it is not a copy.
    - It does not reach the Rust and Python tests.
  - **E.** Do B and C in one branch, so that the pages and the code each
    state each accepted version once. Cost: the costs of B and C together.
    Effort: Medium.
- **Left out:**
  - Remove the marker gate. It breaks the marker contract of
    `docs/protocol/cloud/publication-upload-validation.md:98-99`, which
    stays.
  - A "gated" column in the Version Boundary table of
    `mokly-artifact-compatibility.md:96-107`. It adds another copy of the
    list.
  - A test that compares the pages. The repository rules forbid a test that
    asserts the words of a protocol page.
  - A generated record of the index version for the app and the mockups. The
    index gate constant already is one source, and a generated file adds a
    second.
  - Export `CATALOGUE_INDEX_VERSION` from `@mokly/viewer`. It adds a public
    name to the export lists of `docs/protocol/mokly-viewer.md:15-17` and
    `packages/viewer/docs/api/README.md:159`, which needs the user, and C
    reaches the same result with no new export.
  - Read the supported version from the `supported` field of a
    `MoklyVersionError` that a gate throws. The app test would then
    compute its expected message with the gate that its read runs, which the
    `testing` skill forbids, and C has a spec source.
- **Wider fix:** E. B leaves one list of the receiver gates in the pages, and
  C leaves the gates and the protocol fixtures as the sources of the index
  and detail versions in the code. D only detects new copies of one form in
  the TypeScript tests, and a structural fix ranks above a detection fix. D needs
  the user, because it adds a lint.
- **Previous examples:**
  - Until 2026-12-02 the decision paragraph of
    `mokly-artifact-compatibility.md` called the envelope and index gates the
    only version gates, and a new sentence of the branch above said "both".
  - At `4eb670d7f` on `main`, `docs/mockups/README.md` named index version 9
    and detail version 4 while the index gate accepted 10, and
    `docs/mockups/src/_tests_/fresh-output.test.ts:128` named "an index
    version other than 9".
  - The assertion of the index version in
    `docs/mockups/src/_tests_/path-migration.test.ts` took three hand edits
    before its deletion on 2026-12-09: the change of the branch
    `calummoore/json-optimisation-plan-4bg8` on 2026-12-01 that moved the
    per-entry fields to entry detail 5, and #646 (`a52bb078a`), from 9 to
    10, and the change of the same branch on 2026-12-02 that writes catalogue
    index 11, from 10 to 11.
- **Related:**
  - `plans/follow-ups/unsupported-version-message-blames-service.md`: the
    same gate list. Its third Background line copies the gates, and the index
    11 merge added the marker 3 gate to it. Its own question, the 426
    message, does not wait for this item.
  - `plans/follow-ups/upload-plan-index-version-status.md`: the same cause, a
    list of the version gates that leaves out one gate. There, the rejection
    table at `docs/protocol/mokly-upload-validation.md:22` names the 426 of
    the envelope and the marker, but not of the index. Neither item waits for
    the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    the same page and the same gates. Its step 11 removes the receiver clause
    of the status line of
    `docs/protocol/cloud/mokly-artifact-compatibility.md`, and B here moves
    the version gate statement of its section Version Boundary. The branch
    that lands second keeps the change of the other. That task also adds the
    lenient readers to the receiver after its version gate. An index with
    `schemaVersion` written as `11.0` passes the receiver's probe, and the
    shared gate of `crates/mokly-model` rejects it with `ReadError::Version`.
    That task answers every rejection of the content check with HTTP 400
    `upload-invalid-bundle`, whatever the reader error. So only the
    receiver's own version gates answer HTTP 426, and the gate list of the
    cloud pages stays the same. Neither item waits for the other.
  - [cloud-compatibility-stale-version-claims.md](./cloud-compatibility-stale-version-claims.md):
    the same cause and a shared wider fix. For the version gate of
    `docs/protocol/cloud/publication-review.md:26-28`, that item adds the
    spelling rule there, its A, or links that page to the gate list of B
    here, its B. Both B options add the missing refused index versions to
    the list, so the change that lands second finds it done. Neither item
    waits for the other.
  - [hosted-upload-reuse-check.md](./hosted-upload-reuse-check.md): the same
    cause. Its **Background** still gives index 9 as the only index that the
    receiver accepts, and A and B here correct it. Neither item waits for the
    other.
  - [publish-smoke-switch-waits-for-floor.md](./publish-smoke-switch-waits-for-floor.md):
    the same floor. Its option B raises the CLI floor before an index 11
    release ships, which makes the **Terms** entry of the CLI floor and the
    line "The CLI floor stays at 0.25.0" of **Background** stale. Neither
    item waits for the other.
  - [viewer-catalogue-copies-wire-version.md](./viewer-catalogue-copies-wire-version.md):
    the same class. A cloud page copies the frame probe wire version by hand.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class. It records four crate READMEs that copy the receiver's
    version numbers in five places, and their fix links the page that states
    the version gates, which B here chooses, as part of E. Neither item waits
    for the other.
  - [version-failure-card-offers-only-reload.md](./version-failure-card-offers-only-reload.md):
    a weak link, the same files. That item names `version-screen.tsx` and
    `version-failure.spec.ts`, which C here edits. The branch that lands
    second merges the edits. Neither item waits for the other.
  - [cloud-build-pages-name-code.md](./cloud-build-pages-name-code.md): a
    weak link, the same file. It rewords
    `docs/protocol/cloud/cloud-build-runner.md`, whose link B here repoints.
    Neither item waits for the other.
  - [app-logic-tests-off-the-mirrored-path.md](./app-logic-tests-off-the-mirrored-path.md):
    a weak link, the same files. It lists `publish.test.ts` and names
    `catalogue-source.test.ts`, which C here edits, and its option A moves
    neither. Neither item waits for the other.
  - [detail-position-error-not-exported.md](./detail-position-error-not-exported.md):
    a weak link, the same file. Its option A adds a row to the export list of
    `packages/viewer/docs/api/README.md`, which **Left out** here names.
    Neither item waits for the other.
- **Recommendation:** E. It leaves one home for each accepted version in the
  pages and in the code, with no new package export and no new check.
- **Action:** fix after merge, apply E, because each code copy of an
  accepted version names the current version, the three wrong copies are
  older than the change that found the hand copies, and the fix reaches
  pages, items and code outside that change.
