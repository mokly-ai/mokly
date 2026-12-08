# Index reader scans whole lists for each record

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-02, from the check of finding 9 of round 2 of the review
  of branch `calummoore/smaller-json-milestone-7-family-files-jxf1`, which
  found it outside the scope.
- **Location:** `crates/mokly-model/src/public_validation.rs:100-147`, in
  `validate`, which `readers::index` and `readers::index_lenient` run at
  `crates/mokly-model/src/readers.rs:69`.
- **Reason:** The loops are on `origin/main`, the branch that found them did
  not add them, and no product code runs them yet.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Index reader:** `readers::index` and `readers::index_lenient` in
    `crates/mokly-model/src/readers.rs:53-71`. They decode the catalogue
    index and then run `public_validation::validate`.
  - **Receiver:** a catalogue service that accepts the uploads of
    `mokly publish`, such as Mokly Cloud.
- **Background:**
  - `public_validation::validate` checks the relations of the index records.
    Three loops scan a whole record list for each record:
    - For each screen variant, it scans `index.screens` for the parent, at
      lines 103-109. For each component variant, it scans
      `index.components` in the same way, at lines 125-131.
    - For each use case path of each screen, it scans `index.use_cases`, and
      the steps of the use case whose path matches, at lines 110-120.
    - For each step of each use case, it scans `index.screens` for the screen
      of the step, at lines 136-147.
  - So the work grows with the number of variants times the number of records
    of their kind. It also grows with the number of flow steps times the
    number of screens. A catalogue with few variants and flows does little
    extra work.
  - The function already builds `screen_paths` once, at lines 95-99, for one
    part of the flow step check. `tree_validation` uses a set of entry paths,
    at `crates/mokly-model/src/tree_validation.rs:13`.
  - No test names `ContractViolation::ScreenVariant`,
    `ContractViolation::ComponentVariant`,
    `ContractViolation::FlowMembership` or `ContractViolation::FlowStep`. The
    rejection loop of `crates/mokly-model/src/_tests_/public_reader_tests.rs`
    covers a missing screen parent, at line 112, with an `is_err()` assertion
    only. That case never reaches the `ScreenVariant` scan. Its screen keeps
    the `detailId` of `metadata()`, at line 15, so `check_id_placement`
    rejects it with `DetailIdentity` at `crates/mokly-model/src/readers.rs:67`,
    before `validate` runs. Tests with a valid index do run the four checks,
    for example the variant `home/one` of
    `index_round_trips_empty_arrays_null_comparison_and_variant_tree` at
    `crates/mokly-model/src/_tests_/public_reader_tests.rs:33-37`. But no test
    makes any of the four checks reject.
  - No product code in this repository calls the index readers yet. Step 2 of
    [receiver-read-model-validation.md](./receiver-read-model-validation.md)
    reads the index of each upload with `readers::index_lenient`.
  - The cloud quotas allow 59,999 declared files in one upload and an index
    of 64 MiB, at `docs/protocol/cloud/publication-upload-validation.md:26`
    and `:30`.
  - On 2026-12-02 the check of a review finding gave an estimate from the
    code. It is an estimate, not a measurement. It covers the family check of
    the detail files, which then scanned the whole index once for each entry.
    For an upload of tens of thousands of entries without variants, it put
    those scans at about one second for each upload.
  - The loops here scan only for each variant, each use case path and each
    flow step. So that estimate does not give their cost. Nobody estimated or
    measured these loops.
  - Commit `412ab3ff5` of 2026-12-02 fixed the same class in the family
    check. `FamilyValidation`, in
    `crates/mokly-model/src/family_validation.rs`, now builds the family
    layout and a record lookup by path once for each publication. Its commit
    message gives the checks of 751 synthetic families as 218 ms before and
    1.6 ms after. For 3,004 families it gives 4,077 ms before and 7.2 ms
    after. Those figures include a map rebuild for each file, so they do not
    measure the loops here.
  - `origin/main` has the same loops.
- **Problem:** For each variant, each use case path of a screen, and each
  flow step, the index reader scans a whole record list. So in a catalogue
  with many variants or flow steps, its work grows with the square of the
  record count.
- **Impact if no action:** Once a receiver runs the reader on each upload, a
  large catalogue with many variants costs time that grows with the square of
  its size. No product code pays this cost today.
- **Root question:** How can the index reader check the relations of all
  records with work in proportion to the index?
- **Options:**
  - **A.** Build three lookups once at the start of `validate`. Each loop then
    makes one lookup in place of a scan. Effort: Small.
    - The lookups: the set of parent paths of each visual kind, a map from
      each use case path to the set of its step screens, and a map from each
      screen path to its use case paths.
    - The checks keep their order and their typed violations.
    - Add one rejected index for each of the four violations, so that a test
      proves each check after the change.
    - Cost: three maps for each read, held while `validate` runs, and four
      new test cases. Risk: a lookup that does not keep the exact rule of its
      scan, such as the kind of a parent, changes which index the reader
      accepts. The four new rejected indexes and the valid round-trip tests
      find such a change.
  - **B.** Share one builder of the record lookup by path.
    `FamilyValidation::with_schemas` already builds such a map from
    `detail_index::records`, at
    `crates/mokly-model/src/family_validation.rs:41-43`. Move that code into
    one function of `crates/mokly-model/src/detail_index.rs`. `validate`
    calls it once for its parent checks, and `FamilyValidation` calls it too.
    The use case checks keep their own maps, as in A. Current paths are
    unique by then, because `validate` rejects a duplicate path first, at
    `crates/mokly-model/src/public_validation.rs:91-93`. Cost: it also
    changes the family check that the review fix of 2026-12-02 built.
    Effort: Small.
- **Left out:**
  - Lookups that the reader stores with its result: they go stale when a
    caller edits the index, as
    `crates/mokly-model/src/_tests_/detail_context_tests.rs:16-30` does after
    its read.
  - A parent or membership table in the index format: one pass over the
    records gives the same facts. A table only adds bytes, a format change
    and a second source of the same facts.
  - Change nothing: it fails the goal at the size that the upload quotas
    allow.
  - Fewer than three approaches remain. A reader can only build its lookups
    for each read, keep them with its result, or take them from the file.
- **Wider fix:** None. The scans sit in one function, and the other passes
  over the index already use a set or a map. No shared type stops a new scan
  inside a check, and a guard against scans would be a new gate that needs
  the user.
- **Previous examples:** Commit `412ab3ff5` replaced the map rebuild for each
  file and the member and parent scans of the family check with the
  `FamilyValidation` context.
- **Related:**
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md):
    work that runs this code. Its step 2 reads the index of each upload with
    `readers::index_lenient`, so the scans then run on every upload.
  - [contract-violation-table-test.md](./contract-violation-table-test.md):
    the same tests. Its option A adds one rejected document for each
    `ContractViolation`, which includes the four violations that A here
    tests: `ScreenVariant`, `ComponentVariant`, `FlowMembership` and
    `FlowStep`. Both items name
    `crates/mokly-model/src/public_validation.rs` and the `is_err()` loop of
    `crates/mokly-model/src/_tests_/public_reader_tests.rs`. One branch can
    add the four rows once.
  - [upload-misses-family-files.md](./upload-misses-family-files.md): work
    that runs this code. Its option B reads the index of each upload with
    `readers::index_lenient` and checks each family with `FamilyValidation`,
    so it becomes a product caller of these scans. B here changes
    `FamilyValidation::with_schemas`, which that check builds. The options do
    not conflict, and the change that lands second adapts.
  - [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md):
    the same function. Its recommended option D adds a web-address check and
    a new `ContractViolation` beside the content checks of
    `crates/mokly-model/src/public_validation.rs`, which option A here
    rewrites. The branch that lands second keeps the check of the first.
    Neither item waits for the other.
  - [usage-slot-name-check-scans-declared-slots.md](./usage-slot-name-check-scans-declared-slots.md): the same class in another function of the same crate. That item removes a scan of the declared slots in `usage_references::validate`. Each item changes its own function. Neither item waits for the other.
  - [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md): a weak link, the same code under its option B. That option replaces `public_validation::invalid` at `crates/mokly-model/src/public_validation.rs:19`, which each `return Err(invalid(...))` of the four checks at lines 100-147 calls, and A here rewrites those lines. The branch that lands second adapts. Neither item waits for the other.
- **Recommendation:** A. It removes every scan inside one function, and it
  keeps the API and the errors of the reader. B also removes a copy of the
  lookup code, but it changes the family check too.
- **Action:** fix after merge, apply A, because no product code calls the
  index readers yet, and the loops are on `origin/main`.
