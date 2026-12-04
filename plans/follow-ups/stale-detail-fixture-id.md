# Fixture detail ids differ from their content hashes

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from round 1 of the implementation review of the
  branch `calummoore/comparison-copies-by-reference-nvrk`: an outside-scope
  note of the docs and plans review, checked again at the code.
- **Location:** `docs/protocol/fixtures/entry-details-v4.json:13` and the
  `detailId` of each other example in that file,
  `docs/protocol/fixtures/catalogue-v10.json` (the same ids),
  `crates/mkc-mokly-contract/fixtures/catalogue-v10.json` and
  `crates/mkc-mokly-contract/fixtures/index-v10-cases.json` (copies of the
  ids), and `docs/protocol/mokly-catalogue-serialization.md:66-73`.
- **Reason:** The stale ids are on `origin/main`, and the branch that found
  them did not add them.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Entry detail:** the JSON file of one catalogue entry under
    `mokly-viewer/entries/`, with its views and its Changes evidence.
  - **`detailId`:** the content id of an entry detail. The index record of
    the entry lists the same id.
  - **Protocol fixtures:** the authored example files under
    `docs/protocol/fixtures/`. Tests of the Rust readers, the viewer, and
    Mokly Cloud, and the release smoke, read them.
- **Background:**
  - The rule, at `docs/protocol/mokly-catalogue-serialization.md:66-73`:
    `detailId` is the SHA-256 of the detail's canonical JSON after
    `detailId` is set to 64 zeros and, for a current detail, `revision` to
    `0`. Under the section "Canonical Bytes" of the same page, at `:5-27`,
    canonical JSON sorts object keys by UTF-16 code units, has no whitespace
    between tokens, and ends with one LF. `detail_preimage` and `detail_id`
    in `crates/mokly-model/src/canonical.rs` implement it.
    `detailId` in `tests/helpers/static_identity.ts` computes it the same way
    for built output.
  - `docs/protocol/fixtures/entry-details-v4.json` holds 8 current and 2
    removed example details. `docs/protocol/fixtures/catalogue-v10.json`
    lists the same 10 ids in its records.
  - On `origin/main` at `41d89192c`, the `components/action` example carries
    the `detailId` `7734ac0c…` at line 13. The hash of its preimage starts
    with `010c7613…`. A recomputation of all ten examples on 2026-12-02 found
    that none carries the hash of its preimage. The ids have differed since
    the fixture was added in `f93afceaa` (PR #224, 2026-10-29).
  - On 2026-12-02 the branch `calummoore/comparison-copies-by-reference-nvrk`
    added `sameDocument: true` to one view of the `components/action` example
    and kept its id. The hash of that example now starts with `e98b3eda…`.
  - No test recomputes these ids. The Rust readers
    (`crates/mokly-model/src/_tests_/reader_fixtures.rs:35-38`), the viewer
    tests (`packages/viewer/tests/catalogue_v10_fixture.ts:50-54`),
    `tests/helpers/viewer_catalogue.ts:35`, the cloud app test
    (`packages/app/src/_tests_/viewer/catalogue-source.test.ts:22`), and the
    release smoke (`scripts/release/smoke_browser.mjs:19`) read them as
    opaque values. The viewer compares the id of a detail only with its index
    record, and the two fixtures agree.
  - `cargo xtask mokly-fixtures` copies
    `docs/protocol/fixtures/catalogue-v10.json` into
    `crates/mkc-mokly-contract/fixtures/catalogue-v10.json`, in
    `xtask/scripts/mokly-fixtures.mjs:113-123`, and records its checksum at
    `:137-149`. The authored
    cloud corpus `crates/mkc-mokly-contract/fixtures/index-v10-cases.json`
    repeats the same ids. No generator writes `docs/protocol/fixtures/`.
  - `docs/protocol/cloud/mokly-artifact-compatibility.md:45` names
    `entry-details-v4.json` in the public contract of the viewer.
- **Problem:** No example detail of
  `docs/protocol/fixtures/entry-details-v4.json` carries the SHA-256 of its
  canonical preimage as its `detailId`, against the rule. The review found
  the `components/action` example, and a recomputation found all ten.
- **Impact if no action:** An author of a receiver or a viewer who checks an
  implementation of the rule against the protocol fixtures gets a mismatch
  on every example. A later test that recomputes the ids fails on the
  fixtures, not on the code.
- **Root question:** How do the protocol fixtures carry correct content ids,
  also after an example changes?
- **Options:**
  - **A.** Change nothing. The ids stay opaque labels that agree between the
    two fixtures. Effort: Small.
  - **B.** Recompute the ten ids with the rule. Write them into
    `entry-details-v4.json` and `catalogue-v10.json`, and into
    `index-v10-cases.json` where it repeats them. Run
    `cargo xtask mokly-fixtures` and commit its output, because the drift
    check of the gate fails until then. The next edit of an example can make
    its id stale again. Effort: Small.
  - **C.** Do B. Also add a test that recomputes the id of each fixture
    detail and compares it with the stored id and the index record. It
    catches every stale id, so it is a test for the class, which needs the
    user. Effort: Small.
  - **D.** Generate the ids. A script writes the `detailId` of each fixture
    detail and of its index record from the content, and the drift check of
    the gate compares the output, as it does for
    `cargo xtask mokly-fixtures`. A hand edit then cannot leave a stale id.
    It adds a check to the gate, which needs the user. Effort: Medium.
- **Left out:**
  - Mark the ids as placeholders, such as 32 repeats of `0f`. The examples
    still break the rule, and a reader cannot check an implementation
    against them.
  - Drop `detailId` from the fixtures. The readers require it, so the
    fixtures would no longer read.
- **Wider fix:** D. A generated id cannot go stale. C is the detection fix.
- **Previous examples:** The edit of the `components/action` example on
  2026-12-02 kept its stale id. No other case was found.
- **Recommendation:** B. It makes every example follow the rule in one small
  edit. D protects best.
- **Action:** fix after merge, apply B, because the ids were stale before the
  branch that found them, since `f93afceaa`, and B also edits
  the authored index fixtures `catalogue-v10.json` and `index-v10-cases.json`.
  The branch that applies B records D as a Needs decision item, because D adds
  a check to the gate.
