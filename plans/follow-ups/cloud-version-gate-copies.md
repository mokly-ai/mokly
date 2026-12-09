# Pages and code copy the accepted format versions

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from finding 86 of round 2 of the implementation
  review of the branch `calummoore/comparison-copies-by-reference-nvrk`,
  "Cloud compatibility leaves out the ownership gate": the wider fix that the
  branch split off, and two problems outside the scope of its check. Widened
  on 2026-12-09 from the final review of the smaller catalogue JSON change,
  branch `calummoore/json-optimisation-plan-4bg8`: the hand copies of the
  index version in the code, and option D.
- **Location:**
  - The gate text: `docs/protocol/cloud/publication-upload.md:53-61`,
    `docs/protocol/cloud/mokly-artifact-compatibility.md:108-113`, and
    `docs/protocol/cloud/cloud-build-runner.md:150-151`.
  - The links to the section Version Boundary:
    `docs/protocol/cloud/publication-ingest-lifecycle.md:127`,
    `docs/protocol/cloud/publication-upload-exchange.md:28`,
    `docs/protocol/cloud/repository-typescript.md:46`,
    `docs/protocol/cloud/cloud-build-runner.md:151` and
    `docs/protocol/cloud/publication-upload.md:62`.
  - The comments `docs/mockups/src/_tests_/catalogue-index.ts:5`,
    `packages/app/src/viewer/catalogue-source.web.ts:115`,
    `packages/app/src/viewer/host.ts:71`,
    `packages/app/src/_tests_/viewer/fixtures.ts:8` and
    `packages/app/src/_tests_/viewer/version-failure.spec.ts:22`.
  - The test title `packages/app/src/_tests_/publish.test.ts:24`, and the
    expected message `packages/app/src/_tests_/viewer/catalogue-source.test.ts:59`.
  - The drawn message `docs/mockups/src/screens/product/viewer/version-screen.tsx:20`
    and its check `docs/mockups/src/_tests_/viewer-recovery.spec.ts:120`.
  - The gate constant `packages/viewer/src/catalogue/index_reader.ts:11`, and
    the protocol fixture `docs/protocol/fixtures/catalogue.json:203`.
- **Reason:** Each copy names the version that its gate accepts today, so no
  reader meets a wrong version before the next format change.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Version gate:** a check that refuses a format version that it does not
    accept, such as the HTTP 426 `upload-unsupported-version` of the Mokly
    Cloud receiver.
  - **Upload envelope:** the file `mokly-upload.json` of an upload, now at
    version 3, which the text calls "envelope 3".
  - **Ownership marker:** the `.mokly-export-artifact` file of an upload, now
    at version 3, which the text calls "marker 3".
  - **Index gate:** `readCatalogueIndex` in
    `packages/viewer/src/catalogue/index_reader.ts`, which refuses each index
    version other than `CATALOGUE_INDEX_VERSION`, 11.
  - **CLI floor:** `MIN_MOKLY_VERSION` at
    `crates/mkc-build-sandbox/src/versions.rs:6`, now 0.25.0, the oldest
    repository CLI that the cloud build runner runs.
- **Background:**
  - The catalogue index is the file `mokly-viewer/index.json`. "Index 10"
    and "index 11" are its format versions. The receiver accepts envelope 3,
    marker 3 and index 11 only.
  - On 2026-12-02 the review of pull request #667, commit `deb0bcc13`, found
    that two pages described the receiver gates of envelope 3, marker 3 and
    index 10. Two copies left out marker 3: the build runner page and the item
    `plans/follow-ups/unsupported-version-message-blames-service.md`.
  - The index 11 merge is the merge `bb1ff176b` of `main` with pull request #667
    into the branch `calummoore/json-optimisation-plan-4bg8` on 2026-12-02. It
    corrected the two copies. Since then, three pages link the section Version
    Boundary of `mokly-artifact-compatibility.md` for the accepted versions:
    `publication-ingest-lifecycle.md:127`,
    `publication-upload-exchange.md:28` and `repository-typescript.md:46`.
    `cloud-build-runner.md:151` links it for the refusal of index 10.
    `publication-upload.md:62` links it for the reason that the receiver has
    no producer version floor.
  - Two pages still each state the gate list and the HTTP 426 outcome:
    `publication-upload.md:53-61` and `mokly-artifact-compatibility.md:108-113`.
    The compatibility page also owns the rule that an artifact must be a JSON
    object before its version is read, and the decision that artifact versions
    are the boundary.
  - Release 0.14.0 shipped marker 3 with envelope 2. Each producer that
    writes envelope 3 already writes marker 3.
  - The CLI floor stays at 0.25.0 until a cutover step raises it after the
    first release that writes index 11. Releases 0.25.0 to 0.26.0 write
    index 10, so the receiver refuses them, also when they meet the CLI
    floor. `cloud-build-runner.md:150-151` states this.
  - The code holds the accepted index version once, in the index gate. The
    package entry `packages/viewer/src/index.ts` exports `readCatalogueIndex`
    at line 25 and `MoklyVersionError` at line 30, but not
    `CATALOGUE_INDEX_VERSION`. Repository specs import the constant by source
    path, for example `tests/browser/static_cors.spec.ts:6`. The app and the
    cloud mockups import the package as `@mokly/viewer`.
  - The protocol fixture `docs/protocol/fixtures/catalogue.json` is the
    published example index. Its `schemaVersion` is 11, at line 203, and the
    contract check reads it through `readCatalogueIndex`. The app test file
    `catalogue-source.test.ts` already reads it as `indexFile`, through
    `packages/app/src/_tests_/viewer/catalogue-source-fixture.ts:8`.
  - Nine places in the app and the cloud mockups name index version 11 by
    hand:
    - Five comments: "index 11 and detail 5" at
      `docs/mockups/src/_tests_/catalogue-index.ts:5`, "catalogue index v11"
      at `catalogue-source.web.ts:115`, `host.ts:71` and `fixtures.ts:8`, and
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
      its check at `viewer-recovery.spec.ts:120`.
  - The comments, the title and the drawn message go stale with no failing
    check. The test at `catalogue-source.test.ts:59` fails at each raise, so
    each raise edits it by hand, but it finds no defect.
  - On 2026-12-09 a review fix deleted six test assertions that compared an
    index read through the index gate with 11. It made
    `tests/helpers/static_exchange.ts` read the uploaded index through
    `readCatalogueIndex`. It replaced the versions in
    `docs/mockups/README.md` with a link to the version inventory,
    `docs/protocol/mokly-format-versions.md#version-inventory`.
  - The shared `testing` skill says: "Read ... file formats through the
    product's readers and builders, or through one test helper." It also
    says: "Never compute an expected value with the code under test."
- **Problem:** Two protocol pages still state the same receiver version
  gates: envelope 3, marker 3, index 11 and HTTP 426, at
  `docs/protocol/cloud/publication-upload.md:53-59` and
  `docs/protocol/cloud/mokly-artifact-compatibility.md:110-112`. Nine places
  in the app and the cloud mockups also name index version 11 by hand, beside
  the one constant of the index gate.
- **Impact if no action:** A later format change must update both page
  copies and the nine code copies. A missed copy states a wrong version, as
  the mockups README did on `main`.
- **Root question:** Where does each accepted format version live, so that a
  version change edits one place?

- **Options:**
  - **A.** Keep both page copies with the corrected marker rule, and keep the
    nine code copies. Cost: each format change edits two pages and nine code
    places by hand, and a missed copy states a wrong version with no failing
    check. Effort: Small.
  - **B.** State the version gates once in the section "Envelope And
    Versions" of `publication-upload.md`, and link that section from the
    section Version Boundary of `mokly-artifact-compatibility.md`. Keep the
    object rule and the decision on artifact versions in the compatibility
    page. Effort: Small.
    - Point the links of `publication-ingest-lifecycle.md:127`,
      `publication-upload-exchange.md:28`, `repository-typescript.md:46` and
      `cloud-build-runner.md:151` at the section of `publication-upload.md`.
      `publication-upload.md:62` keeps its link, because the decision about
      the producer floor stays in the compatibility page.
    - Cost: four links change, and `cloud-build-runner.md` is at the 250-line
      cap, so its edit must add no line. B does not reach the code copies.
  - **C.** Name the index version in the code only through the index gate
    and the protocol fixture, with no new export. Effort: Small.
    - Drop the number from the five comments. They then say "the catalogue
      index" or "the index that the viewer accepts". The version inventory
      holds the number.
    - Rename the test of `publish.test.ts:24` to "the test publisher sends
      the envelope, the marker and the index that the receiver accepts". The
      body keeps its literal asserts of envelope 3 and marker 3.
    - In `catalogue-source.test.ts:59`, take the supported version from
      `indexFile.schemaVersion`, and loop over the version before it and the
      version after it. The expected message then comes from the protocol
      fixture, a spec file, not from the gate, so the test keeps the rule
      that no expected value comes from the code under test.
    - In `version-screen.tsx:20`, build the drawn message from the
      `schemaVersion` of the protocol fixture, imported by path as
      `docs/mockups/src/screens/design/site/parts/version.ts:3` imports
      `packages/mokly/package.json`. Export the drawn message, and make
      `viewer-recovery.spec.ts:120` expect it. The spec then checks that the
      screen shows its own sample data.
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
    - It does not reach the Rust and Python tests.
  - **E.** Do B and C in one branch, so that the pages and the code each
    state each accepted version once. Cost: the costs of B and C together.
    Effort: Medium.
- **Left out:**
  - Remove the marker gate. It breaks the marker contract of
    `docs/protocol/cloud/publication-upload-validation.md:98-99`, which
    stays.
  - A "gated" column in the Version Boundary table of
    `mokly-artifact-compatibility.md:89-99`. It adds another copy of the
    list.
  - A test that compares the pages. The repository rules forbid a test that
    asserts the words of a protocol page.
  - A generated record of the index version for the app and the mockups. The
    index gate constant already is one source, and a generated file adds a
    second.
  - Export `CATALOGUE_INDEX_VERSION` from `@mokly/viewer`. It adds a public
    name to the export lists of `docs/protocol/mokly-viewer.md:15-17` and
    `packages/viewer/docs/api/README.md:52`, which needs the user, and C
    reaches the same result with no new export.
  - Read the supported version from the `supported` field of a
    `MoklyVersionError` that the index gate throws. The app test would then
    compute its expected message with the gate that its read runs, which the
    `testing` skill forbids, and C has a spec source.
- **Wider fix:** E. B leaves one list of the receiver gates in the pages, and
  C leaves the index gate and the protocol fixture as the sources of the
  index version in the code. D only detects new copies of one form in the
  TypeScript tests, and a structural fix ranks above a detection fix. D needs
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
    before its deletion on 2026-12-09: `6aae9c8bb` and #646 (`a52bb078a`)
    from 9 to 10, and `c55ee81fd` from 10 to 11.
- **Related:**
  - `plans/follow-ups/unsupported-version-message-blames-service.md`: the merge corrected its marker gate. Its own question, the 426 message,
    does not wait for this item.
  - `plans/follow-ups/upload-plan-index-version-status.md`: the same cause, a
    list of the version gates that leaves out one gate. There, the rejection
    table at `docs/protocol/mokly-upload-validation.md:22` names the 426 of
    the envelope and the marker, but not of the index. Neither item waits for
    the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    the same page. Its step 9 removes the status line of
    `docs/protocol/cloud/mokly-artifact-compatibility.md`, and B here moves
    the version gate statement of its section Version Boundary. The branch
    that lands second keeps the change of the other. Neither item waits for
    the other.
  - [publish-smoke-switch-waits-for-floor.md](./publish-smoke-switch-waits-for-floor.md):
    the same floor. Its option B raises the CLI floor before an index 11
    release ships, which makes the line "The CLI floor stays at 0.25.0" of
    **Background** stale. Neither item waits for the other.
  - [viewer-catalogue-copies-wire-version.md](./viewer-catalogue-copies-wire-version.md):
    the same class. A cloud page copies the frame probe wire version by hand.
    Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md):
    the same class. It records four crate READMEs that copy the receiver's
    version numbers in five places, and their fix links the page that states
    the version gates, which B here chooses, as part of E. Neither item waits
    for the other.
- **Recommendation:** E. It leaves one home for each accepted version in the
  pages and in the code, with no new export and no new check.
- **Action:** fix after merge, apply E, because each copy names the current
  version, and the fix reaches pages and code outside the change that found
  it. D is `decide after merge`, because it adds a new lint, which only the
  user can approve.
