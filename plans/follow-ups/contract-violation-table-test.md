# Test every rejected contract document

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from PR #223 and its completed plan, the wider fix
  that its first implementation review split off finding 11. Updated on
  2026-12-02 with the variants of the element map reader, a new count of
  the variants that the tests name, and the rules that PR #223 changed.
  Updated on 2026-12-03 with the variant `ElementRegion`. Updated on
  2026-12-04 with the element map variants `ElementOwner` and
  `ElementPlace`, which replaced `ElementPlacement`. Updated again on
  2026-12-04 with option E, from the branch
  `calummoore/element-inspection-core-answers-m25-g9kh`, review finding 2.
  Option E is the blocked wider fix of a map corpus that missed a condition
  of the owner rule and a condition of the place rule. Updated a third time
  on 2026-12-04, from the same branch, pull request #715, review round 2:
  options F and G, which are options E and F of finding 402, with the field
  checks of that finding and the path forms of finding 405 as occurrences.
  Updated on 2026-12-04 with the new test that names `SourcePath`.
  Updated on 2026-12-04 on the branch `calummoore/json-data-views-mm0d`,
  after a call on the compile-time checks of internal code: the
  recommendation changed from A to D.
- **Location:** `crates/mokly-model/src/read_contract.rs:7`,
  `crates/mokly-model/src/public_validation.rs:173-184`,
  `crates/mokly-model/src/detail_context.rs:74-88`,
  `crates/mokly-model/src/detail_validation.rs:55-61`,
  `crates/mokly-model/src/versions.rs:8`,
  `crates/mokly-model/src/_tests_/public_contract_tests.rs:1`,
  `crates/mokly-model/src/_tests_/public_reader_tests.rs:18-49` (the NUL
  case), lines 138-140, and lines 156-205
  (`current_and_removed_detail_fences_are_exclusive`),
  `crates/mokly-model/src/_tests_/usage_context_tests.rs:143-148`,
  `crates/mokly-model/src/_tests_/detail_context_tests.rs:108-141`,
  `crates/mokly-model/src/_tests_/reader_tests.rs:8`,
  `crates/mokly-model/src/_tests_/comparison_eligibility_tests.rs:42-48`,
  line 60, and line 77,
  `crates/mokly-model/src/_tests_/element_map_reader_tests.rs`
  (`shared_corpus_enforces_each_element_map_rule` and `result_rule`),
  `crates/mokly-model/src/element_map_validation.rs:56` and line 121,
  `crates/mokly-model/src/element_map_decode.rs` (`set` and `required`),
  `crates/mokly-model/src/element_map_seed.rs` (`TableSeed` and
  `RegionSeed`),
  `crates/mokly-model/src/element_map_wire.rs` (`TupleVisitor`),
  `crates/mokly-model/src/element_map_encoding.rs`
  (`ElementMapV1::encode_canonical`),
  `crates/mokly-model/src/paths.rs:34-39` (`is_repository_path`),
  `packages/viewer/tests/fixtures/element-maps/cases.json`, and
  `docs/protocol/ci-test-timing.md` (section "Hang Guards And Budgets").
- **Reason:** PR #223 fixed the finding itself, and no dated user choice
  approves this proposed test of the whole class.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **`ContractViolation`:** the enum in
    `crates/mokly-model/src/read_contract.rs:7`. Each variant names one
    rule that a public payload can break: an index, an entry detail, a
    deployment file, a live descriptor, or an element map.
  - **Rejected document:** a payload that breaks exactly one rule, so that
    the reader must return that one violation.
  - **Mutant:** a copy of the code with one changed condition, such as `<`
    to `<=`, which survives when every test still passes on it.
- **Background:**
  - The public readers of `mokly-model` validate each payload before a
    consumer reads a field. They reject a payload with a typed
    `ContractViolation`.
  - On 2026-10-30 the enum had 59 variants. The tests under
    `crates/mokly-model/src/_tests_/` named 18 of them directly.
  - From 2026-12-02 to 2026-12-04 the element map reader `element_map::read`
    added eleven variants, so the enum has 70: `ElementMapSize`,
    `ElementShape`, `ElementRows`, `ElementCount`, `ElementChecksum`,
    `ElementReference`, `ElementParent`, `ElementRegion`, `ElementOwner`,
    `ElementPlace`, and `ElementSourcePath`. `ElementRegion` covers the region
    key form and the root position, `ElementOwner` the owner order of a row,
    and `ElementPlace` the place of a region that holds no element. The test
    `shared_corpus_enforces_each_element_map_rule` in
    `crates/mokly-model/src/_tests_/element_map_reader_tests.rs` reads at
    least one rejected map for each of these rules from
    `packages/viewer/tests/fixtures/element-maps/cases.json`. Its `shape`
    rule accepts `ReadError::Invalid` as well as `ElementShape`.
  - On 2026-12-04 the map reader also got a memory limit. Past the memory
    budget of one element reference lookup, it returns `ReadError::TooLarge`,
    a `ReadError` variant, not a `ContractViolation`. So that limit changes
    none of the counts here.
  - The tests under `crates/mokly-model/src/_tests_/` name 38 of the 70
    variants directly, as `ContractViolation::` paths. The NUL source path
    test names `SourcePath` for the strict index reader and `PublicPath`
    for the lenient index reader. On `origin/main` at commit
    `327a80652`, the enum has 59 variants, and the tests name 26. The helper
    `reject` of `comparison_eligibility_tests.rs:42-48` checks two more by
    their error text: `ComponentComparisonEligibility` at line 60 and
    `ComparisonEligibility` at line 77. This leaves 30 variants without
    either check, including `Tags`. To count again, run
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
  - On 2026-12-04 a review of the element inspection work found that a rule
    with a rejected document can still miss a condition. The shared map
    corpus held rejected maps for `ElementOwner` and `ElementPlace`, but no
    map broke two of their conditions:
    - The index comparison of the owner order
      (`crates/mokly-model/src/element_map_validation.rs:56`). A row whose
      parent has an owner region needs an owner region with the same or a
      higher index. The only rejected `owner` case gave the child no owner.
      In a scratch copy, a change of the condition to `region.is_none()`
      passed all 108 tests of `mokly-model` and all tests of
      `mokly-element-match`.
    - The bound of a place whose parent is null (line 121). Its position
      must be at most the number of rows with no parent. In a scratch copy,
      a change of that bound to `usize::MAX` passed all 108 tests of
      `mokly-model`.
  - That branch added one rejected map for each condition to `cases.json`.
    One map gives a child an owner below its parent's owner. The other gives
    the place `[null, 2]` in a map whose only row has no parent. Nothing
    finds the next such condition.
  - Round 2 of the same review found two more groups of conditions without
    a case of their own. In each group, many checks share one result label,
    and a case for one check passes a reader that skips another:
    - The field checks of the format. No case omitted `count`,
      `tagChecksum`, `strings`, or `regions`. Only `count` and
      `schemaVersion` had a repeat case. Of the tuple kinds, only the place
      had a non-array case. No case gave `null` to a named field, or to a slot that must
      hold a value. So a reader that gives an omitted or null `regions` an
      empty list, such as `map.regions ?? []`, passed. So did a reader that
      checks only `length`, which accepts an array-like object such as
      `{"0":0,"1":0,"2":null,"3":null,"4":null,"5":null,"6":null,"7":0,"length":8}`
      as a row.
    - The fix round of that review added 25 literal cases, each with the
      rule `shape`: a repeat of `tagChecksum`, `strings`, `regions`, and
      `rows`, an omission of `count`, `tagChecksum`, `strings`, and
      `regions`, a `null` in each named field other than `schemaVersion` and
      in each slot that must hold a value, and an array-like object for the
      region, the place, the row, and the source.
    - The path rule of a source location. The three `path` cases reject an
      absolute path, a `..` segment, and a drive prefix. No case breaks only
      the NUL, backslash, empty-segment, or `.` check of
      `is_repository_path` (`crates/mokly-model/src/paths.rs:34-39`). These
      cases are older than that branch.
      `plans/follow-ups/map-corpus-misses-path-and-nesting-cases.md` adds
      them.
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
    30 uncovered variants, across the readers of the index, the entry
    detail, the deployment file, and the live descriptor. Its risk: a later
    variant can still come without a row, because nothing checks that the
    table is complete. Effort: Medium.
  - **B.** Change nothing, and add tests only when a rule changes. Its risk:
    the 30 uncovered variants keep no rejected document, so a deleted
    check, such as the duplicate check of the tag rule, still passes every
    test. Effort: Small.
  - **C.** Add rejected documents only for the rules that PR #223 changed:
    the three `Workspace` rules and the entry detail version gate of the
    Background. Its cost is low. PR #223 already added a rejected document
    for each of these rules, so C adds only the two cases that no test
    isolates: a current screen or component parent that lacks only
    `affected`, and a current component variant with only one of the two
    lists. Its risk: the 30 uncovered variants, including `Tags`, keep no
    rejected document. Effort: Small.
  - **D.** Apply A, and build the table through an exhaustive `match` over
    `ContractViolation`. A new variant without a row then fails to compile.
    Under the call of 2026-12-04 in the Background, the exhaustive `match` is
    a contract of the code, not a rejection. D still adds a test for the
    class, as A does. Its cost: the cost of A, and each later variant needs
    its row before the tests of `mokly-model` compile. Effort: Medium.
  - **E.** Add a scoped mutation-testing check to the gate, for example
    `cargo-mutants` on the map reader modules of `crates/mokly-model/src`,
    such as `element_map_validation.rs`. The check runs the tests on each
    mutant of those modules, and it fails when a mutant survives. So it
    can also catch a dropped condition inside a rule that already has a
    rejected document, of the kind of the two conditions of the Background.
    A test of each variant does not catch them. `cargo mutants` changes
    operators and replaces function bodies. Its own mutants differ from the
    hand-written changes of the Background, and no run on these modules has
    shown which of its mutants survive today. E cannot find the field
    checks of the Background. In the Rust reader, the presence, repeat, and
    array checks of every field run through shared helpers: `set`,
    `required`, `TableSeed`, `TupleVisitor`, and `RegionSeed`. So no mutant
    skips the check of one field. A mutant of the Rust reader also cannot
    reach the viewer's map reader,
    `packages/viewer/src/catalogue/element_map_reader.ts`. The `--package`
    and `--file` filters of `cargo mutants` set the scope, and a new suite of
    `cargo xtask check` runs it. `VerificationSuite` in
    `xtask/src/check/request.rs` declares the suites. The scope can grow later to the other
    reader modules, such as `public_validation.rs`.
    - Cost: a new tool and a new gate.
    - Cost: gate time for a build and a test run of each mutant, with a CI
      job timeout under section "Hang Guards And Budgets" of
      `docs/protocol/ci-test-timing.md`.
    - Cost: the triage of equivalent mutants, which change no behaviour and
      so always survive.
    - Effort: Large.
  - **F.** Generate the field-level cases of the map corpus. A generator
    builds one map that holds every tuple kind through
    `ElementMapV1::encode_canonical`. For each named field and tuple kind,
    it writes the omission, repeat, null, and array-like object cases into
    the corpus. A drift check in the gate, like `npm run palette:check`,
    fails when the corpus is stale. A field that a later change adds then
    gets its cases. F adds a gate check, so it needs the user's approval.
    Effort: Medium.
  - **G.** Add a completeness check to
    `shared_corpus_enforces_each_element_map_rule`. It takes the fields and
    the tuple kinds from a map that `encode_canonical` writes. It fails when
    the corpus has no omission, repeat, null, or non-array case for one of
    them. It keeps the literal cases. Cost: each new kind of check, such as
    a null case, needs a new rule in G. G is a test for the class, so it
    needs the user's approval. Effort: Medium.
- **Left out:** A lint that counts the test rows, because D gives the same
  guard through the compiler, with no lint to maintain. A lint also needs the
  user. A property test of the map rules against a reference model. The
  workspace has no property-test library. The test protects only the Rust
  reader. The viewer's map reader reads the same corpus, in
  `packages/viewer/tests/element_map_reader.test.ts`.
- **Wider fix:** D, because each later variant of every reader then needs
  its own rejected document. E adds a second guard inside its scope: it can
  also find a dropped condition inside a rule that has a rejected document.
  With a scope over every reader module, such as `public_validation.rs`, E
  would also cover the variants that D covers. F covers the field checks of
  the map corpus, which neither D nor E finds: it derives the cases from the
  format, so a field that a later change adds gets its cases. G is the
  cheaper detection form of F.
- **Previous examples:** None found for the whole enum. The shared corpus
  test of the element map reader, `shared_corpus_enforces_each_element_map_rule`,
  already holds one rejected map for each variant of that reader. The two
  conditions of the owner and place rules in the Background, found on
  2026-12-04, show the class inside rules that had a rejected document. The
  field checks and the path forms of the Background, found in round 2 of
  the same review, show it again.
- **Related:**
  - `plans/follow-ups/readers-keep-separate-version-gates.md`: the same tests.
    Its option A gives every reader one version gate, and it keeps each
    result of the shared corpus: the cases `root-array`,
    `root-array-with-unsupported-version`, and `repeated-schema-version`
    stay `shape`. So the rejected documents of
    `ElementShape` stay, and neither item waits for the other.
  - `plans/follow-ups/map-reader-skips-numbering-exclusions.md`: the same
    enum. Its option A can add a variant for the two numbering rules, so
    the counts of this item change with it.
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
  - `plans/follow-ups/tree-order-check-has-two-copies.md`: the same variants.
    Its option A shares one tree-order validator, whose reports each reader
    maps to `ElementParent`, `ElementOwner`, or `UsageRange`. No test names
    `UsageRange` yet, so A here gives that validator a rejected document for
    each of the three.
  - `plans/follow-ups/map-integers-depend-on-pointer-width.md`: the same
    code. Its option D rewrites the conditions at
    `crates/mokly-model/src/element_map_validation.rs:56` and line 121 with
    fixed-width integers, and it adds a corpus case under the rule
    `reference`. No option of either item depends on the other.
  - `plans/follow-ups/rendered-maps-skip-place-rule.md`: the same test. Its
    option A adds a core map to `shared_corpus_enforces_each_element_map_rule`.
    That item checks the writer side of the place rule, and E here checks
    the reader side. No option of either item depends on the other.
  - `plans/follow-ups/map-corpus-misses-path-and-nesting-cases.md`: the
    same class. It adds the four path cases of the Background, a direct fix
    of one occurrence. Neither item waits for the other.
  - `plans/follow-ups/map-reader-string-work-rests-on-memos.md`: the same
    function. Its **Left out** says that E here cannot find a dropped memo,
    and its option B rewrites the tables of `validate`, whose conditions
    the rejected maps here test. Neither item waits for the other.
  - The deleted item `gate-test-release-order-proof.md`: a shared tool. Its
    option C would have added a `cargo-mutants` gate, as E here does. Cal
    chose its option A on 2026-12-04, a rule of the shared `testing` skill,
    which `Firna-AI/skills` pull request #116 added, so no approval of that
    item covers E here.
  - `plans/follow-ups/sidecar-method-test-inventory.md`: the same shape of
    fix as D here. Its option B builds an exhaustive `match` over an enum,
    so that each variant needs a test row. Neither item waits for the other.
  - `plans/follow-ups/valid-map-cases-pin-no-records.md`: the same corpus
    and test. That item pins the records of the valid cases, and this item
    covers the rejected ones. If both change the case format, design one
    format. Neither item waits for the other.
  - `plans/follow-ups/viewer-mutation-check.md`: the same kind of tool, a mutation run over the changed files of `packages/viewer/src` and `packages/ui/src`, as option E here adds a `cargo-mutants` suite. One approval can serve both. Neither item waits for the other.
- **Recommendation:** D, changed from A on 2026-12-04, because the call of
  that day makes its exhaustive `match` a contract of the code, not a
  rejection. D gives every rule a rejected document, as A does, and a later
  variant without a row then fails to compile.
  E can catch a missed condition within a rule and adds gate time.
  F and G cover the field checks of the map corpus.
- **Action:** ask the user, because D adds a test for the whole
  contract-violation class, which only the user can approve. E adds a gate,
  F adds a gate check, and G also adds a test for the class.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/usage-list-in-parent-detail.md?plain=1#L382).
