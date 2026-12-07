# Index corpus still uses older detail ids

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-02, from round 1 of the implementation review of
  `calummoore/comparison-copies-by-reference-nvrk`. Narrowed after the
  index 11 and entry detail 5 merge.
- **Location:** `crates/mkc-mokly-contract/fixtures/index-cases.json`,
  `docs/protocol/fixtures/catalogue.json`, and
  `docs/protocol/fixtures/entry-details.json`.
- **Reason:** The merge corrects the example file ids. The authored index
  corpus has its own copy of the example records.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **`detailId`:** the SHA-256 of a detail file's canonical preimage. The
    preimage has a zero id and, for a current family, a zero revision.
  - **Index corpus:** test cases for the catalogue index reader. The cases
    hold a base document, edits to it and some complete input documents.
- **Background:**
  - The earlier review on `origin/main` covered the version 10 and entry
    detail 4 examples. The rule at
    `docs/protocol/mokly-catalogue-serialization.md:66-73` makes `detailId` the
    SHA-256 of canonical JSON with a zero id and, for a current detail, a zero
    revision. Canonical bytes sort object keys by UTF-16 code units, have no
    whitespace and end with one LF. `detail_preimage` and `detail_id` in
    `crates/mokly-model/src/canonical.rs` implement this rule.
  - `docs/protocol/fixtures/entry-details-v4.json` held eight current and two
    removed examples, and `catalogue-v10.json` listed the same ten ids. At
    `origin/main` commit `41d89192c`, `components/action` carried
    `7734ac0c…`, while its preimage hash began with `010c7613…`. A recomputation
    on 2026-12-02 found all ten ids stale. The ids had differed since fixture
    commit `f93afceaa`.
  - The branch `calummoore/comparison-copies-by-reference-nvrk` then added
    `sameDocument: true` to one action view and kept its id. That example's
    preimage hash began with `e98b3eda…`.
  - The Rust readers, viewer tests, cloud app test and release smoke read the
    ids as opaque values. The viewer compares a detail id only with its index
    record, and those two fixtures agree. `cargo xtask mokly-fixtures` copies
    the protocol catalogue fixture into the contract fixture and records its
    checksum. The authored version 10 corpus repeats the ids. No generator
    writes the protocol fixtures. The cloud compatibility document names the
    version 4 detail fixture.
  - The 2026-12-02 review of index 10 and entry detail 4 found that every
    one of the ten example ids differed from its detail's preimage hash.
    The `components/action` id began with `7734ac0c`, but the hash began
    with `010c7613` before #667 and `e98b3eda` after its marker edit.
  - The index 11 examples have six current family files and two historical
    files. Each matches its canonical hash and its index record. The
    contract's `catalogue.json` is a byte copy of the protocol fixture.
  - The authored index corpus still includes the old `7734ac0c` id for
    `components/action`. The matching family file now uses `57311d26`.
    The corpus checks index parsing and does not load the example detail.
- **Problem:** The earlier review found that every version 10 example detail
  used an id that differed from its canonical preimage. The current index 11
  examples have six current family files and two historical files, and each
  matches its canonical hash and index record. The separately authored index
  corpus still keeps an older copied id for `components/action`.
- **Impact if no action:** Someone who uses the corpus as an example
  alongside the current detail files sees ids that refer to different content.
  An implementation checked against the older protocol fixtures also gets a
  mismatch on every example, and a later recomputation test would fail on the
  fixtures rather than on the reader.
- **Root question:** How does the corpus keep its examples aligned with the
  detail files after the examples change?
- **Options:**
  - **A.** Keep the ids as opaque parser inputs. Effort: Small.
  - **B.** Refresh the corpus ids from the example index where a case reuses
    an example record. Keep ids that are part of a test mutation. Refresh
    the contract fixtures and check their drift. Effort: Small.
  - **C.** Derive the base records from the example index and test the
    generated corpus against its committed form. Effort: Medium.
- **Left out:** Drop required ids. The example records would then fail the
  version 11 reader.
- **Wider fix:** C. Generating the shared inputs keeps each example in one
  place. The corpus check needs its own decision.
- **Previous examples:** #667 added the marker to the version 4 action
  example without changing its id. The version 5 merge recalculated it.
- **Recommendation:** B. It keeps the corpus independent and refreshes
  the ids of records it borrows.
- **Action:** fix after merge, apply B, because it changes the separately
  authored index corpus and its derived cases.
