# Test every rejected contract document

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from PR #223 and its completed plan, the wider fix
  that its first implementation review split off finding 11. Updated on
  2026-12-02 with the variants of the element map reader, a new count of
  the variants that the tests name, and the rules that PR #223 changed.
  Updated on 2026-12-03 with the variant `ElementRegion`. Updated on
  2026-12-04 with the new test that names `SourcePath`. Updated on 2026-12-04
  on the branch `calummoore/json-data-views-mm0d`, after a call on the
  compile-time checks of internal code: the recommendation changed from A
  to D.
- **Location:** `crates/mokly-model/src/read_contract.rs:7`,
  `crates/mokly-model/src/public_validation.rs:173-184`,
  `crates/mokly-model/src/detail_context.rs:74-88`,
  `crates/mokly-model/src/detail_validation.rs:55-61`,
  `crates/mokly-model/src/versions.rs:8`,
  `crates/mokly-model/src/_tests_/public_contract_tests.rs:1`,
  `crates/mokly-model/src/_tests_/public_reader_tests.rs:138-140` and lines
  156-205 (`current_and_removed_detail_fences_are_exclusive`),
  `crates/mokly-model/src/_tests_/usage_context_tests.rs:143-148`,
  `crates/mokly-model/src/_tests_/detail_context_tests.rs:108-141`,
  `crates/mokly-model/src/_tests_/reader_tests.rs:8`,
  `crates/mokly-model/src/_tests_/comparison_eligibility_tests.rs:42-48`,
  line 60, and line 77,
  `crates/mokly-model/src/_tests_/element_map_reader_tests.rs`
  (`shared_corpus_enforces_each_element_map_rule` and `result_rule`), and
  `packages/viewer/tests/fixtures/element-maps/cases.json`.
- **Reason:** PR #223 fixed the finding itself, and no dated user choice
  approves this proposed test of the whole class.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **`ContractViolation`:** the enum in
    `crates/mokly-model/src/read_contract.rs:7`. Each variant names one
    rule that a public payload can break: an index, an entry detail, a
    live descriptor, or an element map.
  - **Rejected document:** a payload that breaks exactly one rule, so that
    the reader must return that one violation.
- **Background:**
  - The public readers of `mokly-model` validate each payload before a
    consumer reads a field. They reject a payload with a typed
    `ContractViolation`.
  - On 2026-10-30 the enum had 59 variants. The tests under
    `crates/mokly-model/src/_tests_/` named 18 of them directly.
  - On 2026-12-02 and 2026-12-03 the element map reader `element_map::read`
    added ten variants, so the enum has 69: `ElementMapSize`, `ElementShape`,
    `ElementRows`, `ElementCount`, `ElementChecksum`, `ElementReference`,
    `ElementParent`, `ElementRegion`, `ElementPlacement`, and
    `ElementSourcePath`. The test `shared_corpus_enforces_each_element_map_rule`
    in `crates/mokly-model/src/_tests_/element_map_reader_tests.rs` reads at
    least one rejected map for each of these rules from
    `packages/viewer/tests/fixtures/element-maps/cases.json`. Its `shape`
    rule accepts `ReadError::Invalid` as well as `ElementShape`.
  - The tests under `crates/mokly-model/src/_tests_/` name 37
    of the 69 variants directly, as `ContractViolation::` paths. The helper
    `reject` of `comparison_eligibility_tests.rs:42-48` checks two more by
    their error text: `ComponentComparisonEligibility` at line 60 and
    `ComparisonEligibility` at line 77. So 30 variants have no test that
    names them, `Tags` among them. To count again, run
    `grep -cE '^    [A-Z][A-Za-z]*,$' crates/mokly-model/src/read_contract.rs`
    for the variants, and
    `grep -rhoE 'ContractViolation::[A-Z][A-Za-z]+' crates/mokly-model/src/_tests_ | sort -u | wc -l`
    for the variants that the tests name.
  - Commit `0a1d351df` of PR #223, on 2026-10-28, changed these rules of the
    Rust readers:
    - It added the variant `Workspace` with three rules. The workspace of a
      current component variant has no `usedBy` and no `affected`, and the
      workspace of each other current screen or component has both
      (`crates/mokly-model/src/detail_context.rs:74-88`). The workspace of a
      removed screen or component has both
      (`crates/mokly-model/src/detail_validation.rs:55-61`).
    - It raised the entry detail version from 2 to 3. That gate rejects with
      `ReadError::Version`, not with a `ContractViolation`
      (`crates/mokly-model/src/versions.rs:8`, version 4 today).
    - The same commit added a rejected document for each of these rules.
      Today `workspace_lists_stay_on_parents_and_are_rejected_on_variants`
      (`detail_context_tests.rs:108-141`) and the removed details of
      `current_and_removed_detail_fences_are_exclusive`
      (`public_reader_tests.rs:170-194`) assert `Workspace`, and
      `all_versioned_boundaries_reject_versions_before_payloads`
      (`reader_tests.rs:8`) rejects each version below and above the current
      one. No test isolates a current screen or component parent that lacks
      only `affected`, or a current component variant with only one of the
      two lists.
  - A finding of the first implementation review of PR #223, on
    2026-10-27, was fixed in that pull request. Its text was not kept in
    the repository. The review then recorded this test for its class.
  - On 2026-12-04 the orchestrator of the element inspection work decided
    that each compile-time check of internal code that no product input can
    reach is a contract of the code. It is not a build error, rejection,
    gate, or stricter validation of the product. The call covers required
    trait methods, exhaustive destructures, exhaustive matches, and derived
    traits. This item uses the exhaustive matches. A lint and a test for the
    class still need the user. Reason:
    the compiler enforces such a check on internal code, and no input of a
    Mokly user meets it. `mokly-model` is not published.
- **Problem:** Some rules have no test with a document that breaks them.
  The tag rule at `crates/mokly-model/src/public_validation.rs:173-184` is
  one. No test feeds a reader a duplicate or invalid tag. So deleting the
  duplicate check at line 175 passes every test. Many mutation tables also
  assert only `is_err()`, for example
  `crates/mokly-model/src/_tests_/public_reader_tests.rs:138-140` and
  `crates/mokly-model/src/_tests_/usage_context_tests.rs:143-146`. Line 148
  of the same file also asserts only `is_err()`. A reader that returns the
  wrong violation then still passes.
- **Impact if no action:** A host or a receiver can accept a payload that
  the contract rejects, and the error appears only later in a consumer.
- **Root question:** How does the test suite show that each contract rule
  rejects the documents that break it?
- **Options:**
  - **A.** Add one table test with one rejected document for each
    `ContractViolation`. Its cost: a new rejected document for each of the
    30 variants that no test names, across the readers of the index, the
    entry detail, and the live descriptor. Its risk: a later variant can
    still come without a row, because nothing checks that the table is
    complete. Effort: Medium.
  - **B.** Change nothing, and add tests only when a rule changes. Its risk:
    the 30 variants that no test names keep no rejected document, so a
    deleted check, such as the duplicate check of the tag rule, still
    passes every test. Effort: Small.
  - **C.** Add rejected documents only for the rules that PR #223 changed:
    the three `Workspace` rules and the entry detail version gate of the
    Background. Its cost is low. PR #223 already added a rejected document
    for each of these rules, so C adds only the two cases that no test
    isolates: a current screen or component parent that lacks only
    `affected`, and a current component variant with only one of the two
    lists. Its risk: the other 30 variants without a test, `Tags` among
    them, keep no rejected document. Effort: Small.
  - **D.** Apply A, and build the table through an exhaustive `match` over
    `ContractViolation`. A new variant without a row then fails to compile.
    Under the call of 2026-12-04 in the Background, the exhaustive `match` is
    a contract of the code, not a rejection. D still adds a test for the
    class, as A does. Its cost: the cost of A, and each later variant needs
    its row before the tests of `mokly-model` compile. Effort: Medium.
- **Left out:** A lint that counts the test rows, because D gives the same
  guard through the compiler, with no lint to maintain. A lint also needs the
  user.
- **Wider fix:** D. Each later variant then needs its own
  rejected document.
- **Previous examples:** None found, as the review of PR #223 recorded.
- **Related:**
  - `plans/follow-ups/readers-keep-separate-version-gates.md`: the same tests.
    Its option A can move the shared corpus case `root-array` from `shape`
    to `version`, so the rejected document of `ElementShape` in that case
    can change.
  - `plans/follow-ups/region-placement-repeats-region-order.md`: the same
    variant. Its option D removes `ElementPlacement` and its rejected maps
    in `cases.json`, so the enum then has 68 variants, and the tests name
    36 of them.
  - `plans/follow-ups/tag-checksum-work-bypasses-budget.md`: the same enum.
    Its options A and D give the element map reader `element_map::read` a
    typed limit error. When that error is a new `ContractViolation`
    variant, the enum has 70 variants, and the counts of this item change.
  - `plans/follow-ups/region-key-form-and-owner-order-unchecked.md`: the
    same variants. Its option D reports the region key form and the root
    position with `ElementRegion`, and the owner order with a new variant,
    so the enum then has 70 variants. Its option F removes `ElementRegion`
    and `ElementPlacement` with the region table. Either option changes
    the counts of this item.
  - `plans/follow-ups/map-reader-skips-numbering-exclusions.md`: the same
    enum. Its option A can add a variant for the two numbering rules, so
    the counts of this item change with it.
  - `plans/follow-ups/map-decoding-can-exhaust-host-memory.md`: the same
    enum. Its options A and E give the element map reader a typed limit
    result. When that result is a new `ContractViolation` variant, the enum
    has 70 variants, and the counts of this item change.
  - `plans/follow-ups/index-readers-accept-misplaced-story.md` and
    `plans/follow-ups/index-readers-accept-any-story-url.md`: the same reader
    contract. Each asks for a new rejection of the `story` field, with a new
    `ContractViolation` variant. Under A or D here, each such variant needs
    its own rejected document.
  - [render-tests-bare-error-checks.md](./render-tests-bare-error-checks.md):
    options that interact. Its options B and C also change the `is_err()`
    mutation tables that A and D here rebuild as one table test. The branch
    that lands second keeps the tables of the first. Neither item waits for the
    other.
- **Recommendation:** D, changed from A on 2026-12-04, because the call of
  that day makes its exhaustive `match` a contract of the code, not a
  rejection. D gives every rule a rejected document, as A does, and a later
  variant without a row then fails to compile.
- **Action:** ask the user, because D adds a test for the whole
  contract-violation class, which only the user can approve.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/usage-list-in-parent-detail.md?plain=1#L382).
