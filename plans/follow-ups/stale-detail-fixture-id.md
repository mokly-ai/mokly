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
- **Problem:** The corpus keeps older copied ids for records also shown in
  the protocol examples.
- **Impact if no action:** Someone who uses the corpus as an example
  alongside those files sees ids that refer to different content.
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
