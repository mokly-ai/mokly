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
  recommendation changed from A to D. Widened on 2026-12-08 from round 1 of
  the review of pull request #768, branch
  `calummoore/smaller-json-milestone-8-records-by-qmnl`: the blocked wider
  fix D of finding 1, here option E. That review also changed the
  recommendation from A to the scheduled run, without the call of
  2026-12-04. On the merge of `main` on 2026-12-09, the scheduled run of
  that branch became option H, because `main` already used the letters F
  and G, and the merge kept that later recommendation. So the
  recommendation was A, then D from 2026-12-04, then the scheduled run from
  2026-12-08, now H. Updated on 2026-12-09 on the branch
  `calummoore/smaller-json-milestone-14-comparison-e5pq`, pull request #816:
  its fix made the two tests of `comparison_eligibility_tests.rs` assert
  the typed variant, so the counts now carry their commits, which a later
  pass of 2026-12-10 replaced with dated points in words, a command
  replaces the copied list of the variants that no test names, and the
  pointers into that file follow the rewritten test.
- **Location:** `crates/mokly-model/src/read_contract.rs:7`,
  `crates/mokly-model/src/public_validation.rs:229-240` (the tag rule),
  `crates/mokly-model/src/_tests_/public_contract_tests.rs:1`, the receiver
  check modules `crates/mokly-model/src/detail_view_check.rs`,
  `crates/mokly-model/src/family_validation.rs`,
  `crates/mokly-model/src/detail_context.rs`,
  `crates/mokly-model/src/usage_references.rs`, with `validate` at `:57`,
  `crates/mokly-model/src/detail_records.rs`, with `RecordTable::check_view`
  at `:93-112` and `positions()` at `:116-143`,
  `crates/mokly-model/src/detail_keys.rs`, with `Keys::instance_key` and
  `Keys::slot_key` at `:25-33` and their private `key_at` at `:35-39`,
  the `Workspace` checks at `crates/mokly-model/src/detail_validation.rs:54`
  and `crates/mokly-model/src/detail_decode.rs:107`, the version gate at
  `crates/mokly-model/src/versions.rs:8`, these tests under
  `crates/mokly-model/src/_tests_/`: `public_reader_tests.rs:125-127` and
  `:173-218`, `usage_context_tests.rs:126-160`,
  `detail_context_tests.rs:155-182`, `reader_tests.rs:8`, and
  `comparison_eligibility_tests.rs:54-61`, `:66` and `:143`,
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
  approves this proposed test of the whole class, the mutation gate of
  option E, the generated map cases of option F, the completeness check of
  option G, the scheduled mutation run of option H, or the property test of
  option I.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **`ContractViolation`:** the enum at
    `crates/mokly-model/src/read_contract.rs:7`, whose variants each name one
    rule of a public payload.
  - **Rejected document:** a payload that breaks exactly one rule, so that
    the reader must return that one violation.
  - **Mutation testing:** a tool, such as `cargo mutants`, that changes the
    code in small steps and reports each change that every test still
    passes.
  - **Mutant:** a copy of the code with one changed condition, such as `<`
    to `<=`, which survives when every test still passes on it.
  - **Mutation table:** a test that changes one field of a valid document
    in each row and runs the reader on each changed document.
- **Background:**
  - The public readers of `mokly-model` validate each payload before a
    consumer reads a field.
  - A reader rejects a payload with a typed `ContractViolation`. A payload
    is an index, an entry detail, a deployment file, a live descriptor, or
    an element map.
  - Counts of the variants:
    - On 2026-10-30 the enum had 59 variants, and the tests under
      `crates/mokly-model/src/_tests_/` named 18 of them directly.
    - From 2026-12-02 to 2026-12-04 the element map reader `element_map::read`
      added eleven variants: `ElementMapSize`, `ElementShape`, `ElementRows`,
      `ElementCount`, `ElementChecksum`, `ElementReference`, `ElementParent`,
      `ElementRegion`, `ElementOwner`, `ElementPlace`, and
      `ElementSourcePath`.
    - So the enum had 70 variants on `main` from #808, commit `f3dadbacb` of
      2026-12-09. The parent of that commit has 59.
    - The index 11 change added the variant `UsageRow`. So at the merge of
      the two changes on 2026-12-09 the enum had 71 variants.
    - At that merge, the merge of `main` at `c11dea03e` into the primary
      branch on 2026-12-09, the tests under
      `crates/mokly-model/src/_tests_/` named 46 of the 71 directly, as
      `ContractViolation::` paths. The helper `reject` of
      `comparison_eligibility_tests.rs` then checked two more variants,
      `ComponentComparisonEligibility` and `ComparisonEligibility`, by their
      error text only. So 23 variants had neither check.
    - Later on 2026-12-09, the change that removed the folder order of
      index 11 also removed the variant `TreeOrder`, which no test named.
    - On `origin/main` at commit `327a80652`, the enum had 59 variants, and
      the tests named 26.
    - The fix of pull request #816 on 2026-12-09 rewrote the helper `reject` of
      `crates/mokly-model/src/_tests_/comparison_eligibility_tests.rs:54-61`.
      It now asserts the typed variant,
      `assert_eq!(message, violation, "{value}")` at line 59, and then the
      error text, `assert_eq!(message.to_string(), expected, "{value}")` at
      line 60.
    - Two tests pass a typed variant to that helper:
      - `current_and_removed_component_records_require_eligible_views`
        rejects through `reject_component_record`, which passes
        `ContractViolation::ComponentComparisonEligibility` at line 66.
      - `current_and_removed_views_require_eligibility_to_match_selectable_frames`
        passes `ContractViolation::ComparisonEligibility` at line 143.
    - So on 2026-12-09, on the branch of #816 after its first merge of the
      primary branch with `main` at `c11dea03e`, the tests name 48 of the 71
      variants, and 23 variants have no test that names them, including
      `Tags`. Option A gives the command that prints them.
    - On 2026-12-10, on the branch
      `calummoore/smaller-json-milestone-14-index-types-hk0o` after its merge
      of the primary branch that held #816, the enum has 70 variants, the
      tests name 48 of them, and 22 variants have no test that names them,
      including `Tags`.
    - A later change can add or remove a variant. Three open items can add
      one: [map-reader-skips-numbering-exclusions.md](./map-reader-skips-numbering-exclusions.md),
      [index-readers-accept-misplaced-story.md](./index-readers-accept-misplaced-story.md)
      and [index-readers-accept-any-story-url.md](./index-readers-accept-any-story-url.md).
      So the work follows the live enum at its start, and the counts here
      are dated evidence.
    - To count the variants again, run
      `grep -cE '^    [A-Z][A-Za-z]*,$' crates/mokly-model/src/read_contract.rs`.
    - To count the variants that the tests name, run
      `grep -rhoE 'ContractViolation::[A-Z][A-Za-z]+' crates/*/src/_tests_ crates/*/tests | sort -u | wc -l`.
    - To list the variants that no test names, run this in `bash`:
      `comm -23 <(awk '/^pub enum ContractViolation/,/^}/' crates/mokly-model/src/read_contract.rs | grep -oE '^    [A-Z][A-Za-z]*' | tr -d ' ' | sort) <(grep -rhoE 'ContractViolation::[A-Z][A-Za-z]+' crates/*/src/_tests_ crates/*/tests | sed 's/ContractViolation:://' | sort -u)`.
  - The element map variants:
    - `ElementRegion` covers the region key form and the root position.
    - `ElementOwner` covers the owner order of a row.
    - `ElementPlace` covers the place of a region that holds no element.
    - The test `shared_corpus_enforces_each_element_map_rule` in
      `crates/mokly-model/src/_tests_/element_map_reader_tests.rs` reads at
      least one rejected map for each of these rules from
      `packages/viewer/tests/fixtures/element-maps/cases.json`.
    - Its `shape` rule accepts `ReadError::Invalid` as well as
      `ElementShape`.
    - The NUL source path test names `SourcePath` for the strict index
      reader and `PublicPath` for the lenient index reader.
  - On 2026-12-04 the map reader also got a memory limit. Past the memory
    budget of one element reference lookup, it returns `ReadError::TooLarge`.
  - `ReadError::TooLarge` is a `ReadError` variant, not a
    `ContractViolation`, so that limit changes none of the counts here.
  - Commit `0a1d351df` of PR #223, on 2026-10-28, changed these rules of the
    Rust readers:
    - It kept the `usedBy` and `affected` workspace lists of a component
      variant only in the detail of its parent.
    - It added the variant `Workspace`, "workspace lists are misplaced or
      incomplete", with three conditions.
    - The workspace of a current component variant has no `usedBy` and no
      `affected`.
    - The workspace of each other current screen or component has both
      lists.
    - The workspace of a removed screen or component has both lists.
    - The rule is checked at `crates/mokly-model/src/detail_context.rs:137`
      and `:140`, `crates/mokly-model/src/detail_validation.rs:54` and
      `crates/mokly-model/src/detail_decode.rs:107`. Option C covers this
      rule.
    - It raised the entry detail version from 2 to 3. That gate rejects with
      `ReadError::Version`, not with a `ContractViolation`
      (`crates/mokly-model/src/versions.rs:8`, version 5 today).
    - It added a rejected document for each of these rules.
  - Today three tests hold those documents:
    - `workspace_lists_stay_on_parents_and_are_rejected_on_variants`
      (`detail_context_tests.rs:155-182`) asserts `Workspace`.
    - The removed details of `current_and_removed_detail_fences_are_exclusive`
      (`public_reader_tests.rs:173-218`) assert `Workspace`, at lines 194 and 204.
    - `all_versioned_boundaries_reject_versions_before_payloads`
      (`reader_tests.rs:8`) rejects each version below and above the current
      one.
  - No test isolates a current screen or component parent that lacks only
    `affected`, or a current component variant with only one of the two
    lists.
  - A finding of the first implementation review of PR #223, on 2026-10-27,
    was fixed in that pull request. Its text was not kept in the repository,
    and the review then recorded this test for its class.
  - The family check:
    - `FamilyValidation::validate_family` at
      `crates/mokly-model/src/family_validation.rs:50` checks one read detail
      file against the installed index.
    - It calls `validate_fence` and `validate_member_record` of
      `crates/mokly-model/src/detail_context.rs`, then `check_table` and
      `check_view` of `crates/mokly-model/src/detail_view_check.rs`.
    - `check_view` calls `usage_references::validate` of
      `crates/mokly-model/src/usage_references.rs`.
    - The in-memory validators share `validate_fence`,
      `validate_member_record` and the reference rules.
    - They are `detail_context::validate` and `validate_with` at
      `crates/mokly-model/src/detail_context.rs:36` and `:70`, and
      `usage_context::validate` and `validate_with` at
      `crates/mokly-model/src/usage_context.rs:22` and `:32`.
  - A later case, from round 1 of the review of pull request #768 on
    2026-12-08:
    - No test made `validate_family` reject a defective file. A change that
      removed any of its checks passed every test.
    - The fix added the test
      `a_family_check_rejects_each_usage_fence_and_member_defect` in
      `crates/mokly-model/src/_tests_/family_validation_tests.rs:91`.
    - It feeds 12 defective files, and it expects each exact
      `ContractViolation`: three cases of `UsageOrder`, two of `UsageKey`,
      two of `UsageReference`, one of `UsageCycle`, one of `UsageProps`, two
      of `DetailFence`, and one of `DetailReasonsPresence`.
    - A later fix added a 13th case: a component variant whose props break
      the schema of its parent, which expects `PropsSchema`. So the test, at
      lines 91 to 216, now covers eight variants.
    - Six of the seven variants of the first 12 cases already had a test in
      another file under `crates/mokly-model/src/_tests_/` or
      `crates/mokly-model/tests/`. `UsageOrder` had none.
    - So a table with one rejected document for each variant, as A and D
      build, would have found only the `UsageOrder` part of this case.
    - For the other checks, no test reached the second call site, although
      a test covered the rule.
  - A later case, from round 2 of the review of pull request #768 on
    2026-12-08:
    - No Rust test made `RecordTable::check_view` at
      `crates/mokly-model/src/detail_records.rs:93-112` reject a slot or a
      range position of a view outside its table.
    - `positions()` in the same file checks seven record position fields:
      the owner and the slot of an instance, the instance, the owner and the
      source slot of a slot, and the instance or slot target of a range.
    - Only one of the seven had a rejecting case, although `UsageReference`
      had tests.
    - The fix of that round added the test
      `both_readers_stop_on_a_view_or_record_position_outside_its_table` in
      `crates/mokly-model/tests/detail_files/outside_table_tests.rs`.
    - Its eight cases set the slot list and the range list of a view, the
      owner of an instance, the receiving instance, the owner and the source
      slot of a slot, and the instance target and the slot target of a range
      to the length of their table. Both readers must give `UsageReference`.
    - The test
      `a_forwarded_slot_and_a_slot_that_an_instance_supplies_keep_their_source_and_owner`
      in `crates/mokly-model/tests/detail_files/slot_round_trip_tests.rs`
      checks the decoded owner and source slot.
  - Checks that repeat each other:
    - For the slot owner, the source slot and the two range targets,
      removing the condition of `positions()` alone changes no result,
      because `key_at` at `crates/mokly-model/src/detail_keys.rs:35-39`,
      which `Keys::instance_key` and `Keys::slot_key` call, repeats the
      check.
    - For the slot of an instance, the key walk `detail_keys::compute` runs
      directly after `positions()`
      (`crates/mokly-model/src/detail_records.rs:54-55`). It refuses a slot
      past the table with `UsageReference` at
      `crates/mokly-model/src/detail_keys.rs:69-71`.
    - So those five cases prove that the reader refuses the field, not that
      one condition works.
  - An earlier case, from a review on 2026-11-30 of the written design of
    records that name each other by position, before their code existed:
    the record tests that the design listed named no invalid table
    reference.
  - The fix of that review, on the same day, added a bad position, a cycle,
    and a valid deep chain to that list.
  - Since 2026-12-09, four tests in
    `crates/mokly-model/src/_tests_/public_validation_tests.rs` read an index
    through `readers::index` and expect one exact violation for each case:
    - `rejects_a_screen_variant_without_a_screen_parent_one_level_up`, five
      cases of `ScreenVariant`.
    - `rejects_a_component_variant_without_a_component_parent_one_level_up`,
      five cases of `ComponentVariant`.
    - `rejects_a_screen_that_lists_a_use_case_without_a_step_for_the_screen`,
      two cases of `FlowMembership`.
    - `rejects_a_use_case_step_without_a_screen_that_lists_the_use_case`, two
      cases of `FlowStep`.
  - So these four relation checks of `public_validation::validate` each
    have a rejected document.
  - Tables that assert only `is_err()`:
    - The loop at `crates/mokly-model/src/_tests_/public_reader_tests.rs:125-127`.
    - The table of
      `recorded_material_requires_matching_keys_schema_and_complete_regions`
      at `crates/mokly-model/src/_tests_/usage_context_tests.rs:126-160`.
    - A reader that returns the wrong violation then still passes.
  - On 2026-12-04 a review of the element inspection work found that a rule
    with a rejected document can still miss a condition. The shared map
    corpus held rejected maps for `ElementOwner` and `ElementPlace`, but no
    map broke two of their conditions:
    - The index comparison of the owner order
      (`crates/mokly-model/src/element_map_validation.rs:56`). A row whose
      parent has an owner region needs an owner region with the same or a
      higher index.
    - The only rejected `owner` case gave the child no owner. In a scratch
      copy, a change of the condition to `region.is_none()` passed all 108
      tests of `mokly-model` and all tests of `mokly-element-match`.
    - The bound of a place whose parent is null (line 121). Its position
      must be at most the number of rows with no parent.
    - In a scratch copy, a change of that bound to `usize::MAX` passed all
      108 tests of `mokly-model`.
  - That branch added one rejected map for each condition to `cases.json`.
    One map gives a child an owner below its parent's owner. The other gives
    the place `[null, 2]` in a map whose only row has no parent.
  - Nothing finds the next such condition.
  - Round 2 of the same review found two more groups of conditions without
    a case of their own. In each group, many checks share one result label,
    and a case for one check passes a reader that skips another:
    - The field checks of the format. No case omitted `count`,
      `tagChecksum`, `strings`, or `regions`.
    - Only `count` and `schemaVersion` had a repeat case.
    - Of the tuple kinds, only the place had a non-array case.
    - No case gave `null` to a named field, or to a slot that must hold a
      value.
    - So a reader that gives an omitted or null `regions` an empty list,
      such as `map.regions ?? []`, passed.
    - So did a reader that checks only `length`, which accepts an array-like
      object such as
      `{"0":0,"1":0,"2":null,"3":null,"4":null,"5":null,"6":null,"7":0,"length":8}`
      as a row.
    - The fix round of that review added 25 literal cases, each with the
      rule `shape`: a repeat of `tagChecksum`, `strings`, `regions`, and
      `rows`, an omission of `count`, `tagChecksum`, `strings`, and
      `regions`, a `null` in each named field other than `schemaVersion` and
      in each slot that must hold a value, and an array-like object for the
      region, the place, the row, and the source.
    - The path rule of a source location. The three `path` cases reject an
      absolute path, a `..` segment, and a drive prefix.
    - No case breaks only the NUL, backslash, empty-segment, or `.` check of
      `is_repository_path` (`crates/mokly-model/src/paths.rs:34-39`). These
      cases are older than that branch.
    - `plans/follow-ups/map-corpus-misses-path-and-nesting-cases.md` adds
      them.
  - On 2026-12-04 the orchestrator of the element inspection work decided
    that each compile-time check of internal code that no product input can
    reach is a contract of the code:
    - It is not a build error, rejection, gate, or stricter validation of
      the product.
    - The call covers required trait methods, exhaustive destructures,
      exhaustive matches, and derived traits. This item uses the exhaustive
      matches.
    - A lint and a test for the class still need the user.
    - Reason: the compiler enforces such a check on internal code, and no
      input of a Mokly user meets it. `mokly-model` is not published.
  - The repository runs no mutation testing. No Cargo manifest, `xtask`
    suite or workflow names `cargo mutants`.
  - The workspace has no property-test library.
- **Problem:** Some rules have no test with a document that breaks them.
  The tag rule at `crates/mokly-model/src/public_validation.rs:229-240` is
  one, because no test feeds a reader a duplicate or invalid tag. So
  deleting the duplicate check `!tags.insert(tag)` at line 231 passes every
  test.
- **Impact if no action:** A host or a receiver can accept a payload that
  the contract rejects, and the error appears only later in a consumer.
- **Root question:** How does the test suite show that each contract rule
  rejects the documents that break it?
- **Options:**
  - **A.** Add one table test with one rejected document for each variant
    of the live `ContractViolation` that no test expects when the work
    starts. `ScreenVariant`,
    `ComponentVariant`, `FlowMembership` and `FlowStep` already have their
    rejected documents in `public_validation_tests.rs`, as the
    **Background** says, so the table needs no row for them. Effort: Medium.
    - On 2026-12-09, at the merge of `main` at `c11dea03e`, which brought
      the element inspection work into the index 11 change, `ContractViolation` in
      `crates/mokly-model/src/read_contract.rs` had 71 variants. A test under
      `crates/*/src/_tests_/` or `crates/*/tests/` named 46 of them as
      `ContractViolation::X`. Each element map variant was among them.
    - On 2026-12-09, on the branch of #816 after the merge that the
      **Background** names, the enum still has 71 variants, and
      the tests name 48. The two new names are `ComparisonEligibility` and
      `ComponentComparisonEligibility`, which the tests of
      `comparison_eligibility_tests.rs` now assert as typed variants, as the
      **Background** says. So A gives neither of them a row.
    - On 2026-12-10, after the merge that the **Background** names, the enum
      has 70 variants, because `TreeOrder` is gone, and the tests name 48.
    - The table gets one row for each variant that no test names when the
      work starts, not for each name of a dated count here. This command,
      run in Bash from the repository root, prints those variants, one name
      on each line:
      `comm -23 <(grep -oE '^    [A-Z][A-Za-z]*,$' crates/mokly-model/src/read_contract.rs | tr -d ' ,' | sort -u) <(grep -rhoE 'ContractViolation::[A-Z][A-Za-z]+' crates/*/src/_tests_ crates/*/tests | sed 's/.*:://' | sort -u)`.
      Its first list holds the variants of the enum, and its second list
      holds the names that the tests give as `ContractViolation::X`. Add
      `| wc -l` for the count. On 2026-12-09, at that point of the branch of
      #816, it prints 23 names, `Tags` among them, and on 2026-12-10 it prints 22. The
      commands at the end of the counts of the **Background** give the same
      counts. A `git grep` misses a test file that Git does not track yet,
      so the command reads the working tree.
    - Cost: one new rejected document for each name that the command
      prints, 23 on the branch of #816 at that point and 22 on 2026-12-10,
      across the
      index, detail and live descriptor readers. Each row proves one call
      site of its rule, so A
      misses a second call site that no test reaches, as in the family check
      case. A new variant gets no row unless its author adds one, because
      nothing checks that the table is complete. A also adds a test for the
      whole contract-violation class, which only the user can approve.
  - **B.** Change nothing, and add tests only when a rule changes. Its risk:
    the variants without a rejected document keep none, so a deleted check,
    such as the duplicate check of the tag rule, still passes every test.
    Effort: Small.
  - **C.** Add rejected documents only for the rules that PR #223 changed:
    the three `Workspace` rules and the entry detail version gate of the
    Background. Its cost is low. PR #223 already added a rejected document
    for each of these rules, so C adds only the two cases that no test
    isolates: a current screen or component parent that lacks only
    `affected`, and a current component variant with only one of the two
    lists. Its risk: the other variants without a rejected document,
    including `Tags`, keep none. Effort: Small.
  - **D.** Apply A, and build the table through an exhaustive `match` over
    `ContractViolation`. A new variant without a row then fails to compile.
    The `match` needs one rejected document for each variant of the live
    enum, 71 on the branch of #816 at that point and 70 on 2026-12-10, not
    only for the variants that the command of A prints. The variants that a
    test names, 48 on the branch of #816 at that point and 48 on 2026-12-10,
    already have
    documents in other tests: for example the four of
    `public_validation_tests.rs`, the two of `comparison_eligibility_tests.rs`,
    the eight variants of
    `a_family_check_rejects_each_usage_fence_and_member_defect` in
    `crates/mokly-model/src/_tests_/family_validation_tests.rs:91`, and the
    rejected maps of `cases.json`. D moves each such document into a fixture
    that both the old test and the arm reuse, or writes a new document for
    the arm. Under the call of 2026-12-04 in the Background, the exhaustive
    `match` is a contract of the code, not a rejection. D still adds a test
    for the class, as A does. Its cost: the cost of A, and each later variant
    needs its row before the tests of `mokly-model` compile. Effort: Medium.
  - **E.** Add a scoped mutation-testing check to the gate, for example
    `cargo mutants`, limited to the receiver check modules of **Location**,
    to the map reader modules of `crates/mokly-model/src`, such as
    `element_map_validation.rs`, or to the changed lines of a branch. The
    check runs the tests on each mutant in its scope, and it fails when a
    mutant survives. The `--package` and `--file` filters of `cargo mutants`
    set the scope, and a new suite of `cargo xtask check` runs it.
    `VerificationSuite` in `xtask/src/check/request.rs` declares the suites.
    The scope can grow later to the other reader modules, such as
    `public_validation.rs`. Effort: Large.
    - It finds a check that no test makes reject, without a list of the
      rules. It finds the family check case, because `check_view` has no
      other caller.
    - It can also catch a dropped condition inside a rule that already has a
      rejected document, of the kind of the two map conditions of the
      Background. A test of each variant does not catch them. `cargo mutants`
      changes operators and replaces function bodies. Its own mutants differ
      from the hand-written changes of the Background, and no run on these
      modules has shown which of its mutants survive today.
    - It misses a removed call inside a function that another test still
      runs. For example, a deleted call of `validate_member_record` in
      `validate_family` is not a mutant. A mutant inside
      `validate_member_record` can die in the tests of the in-memory
      validators, which call it too.
    - It cannot find the field checks of the Background. In the Rust reader,
      the presence, repeat, and array checks of every field run through
      shared helpers: `set`, `required`, `TableSeed`, `TupleVisitor`, and
      `RegionSeed`. So no mutant skips the check of one field. A mutant of
      the Rust reader also cannot reach the viewer's map reader,
      `packages/viewer/src/catalogue/element_map_reader.ts`.
    - Some mutants are equivalent today. A removed condition of `positions()`
      for the slot of an instance, the slot owner, the source slot or a range
      target survives every test, because the key walk or `key_at`
      repeats the check, as the **Background** says.
    - Cost: a new tool and a new gate.
    - Cost: gate time for a build and a test run of each mutant, with a CI
      job timeout under section "Hang Guards And Budgets" of
      `docs/protocol/ci-test-timing.md`.
    - Cost: the triage of each surviving or equivalent mutant. An equivalent
      mutant changes no behaviour and so always survives.
  - **F.** Generate the field-level cases of the map corpus. A generator
    builds one map that holds every tuple kind through
    `ElementMapV1::encode_canonical`. For each named field and tuple kind,
    it writes the omission, repeat, null, and array-like object cases into
    the corpus. A drift check in the gate, like `npm run palette:check`,
    fails when the corpus is stale. A field that a later change adds then
    gets its cases. F adds a gate check, so it needs the user's approval.
    Cost: a generator and a drift check to maintain, and the generated cases
    cover only the field checks of the map format, not the rule conditions.
    Effort: Medium.
  - **G.** Add a completeness check to
    `shared_corpus_enforces_each_element_map_rule`. It takes the fields and
    the tuple kinds from a map that `encode_canonical` writes. It fails when
    the corpus has no omission, repeat, null, or non-array case for one of
    them. It keeps the literal cases. Cost: each new kind of check, such as
    a null case, needs a new rule in G. G is a test for the class, so it
    needs the user's approval. Effort: Medium.
  - **H.** Run E on a schedule, as the design attribution matrix runs
    nightly, and report each surviving mutant. A gap shows after the merge.
    Effort: Medium.
    - `.github/workflows/design-attribution.yml` runs that matrix each night
      with the cron `17 3 * * *`, and on a manual dispatch.
    - It finds the same gaps as E, and it misses the same removed calls and
      field checks.
    - Cost: a new tool, a new scheduled workflow, and the triage of each
      surviving or equivalent mutant, with the equivalent mutants of E. No
      pull request waits for the run.
  - **I.** Add a property test of the element map rules against a reference
    model. The test generates maps, runs the Rust reader and a small model of
    each rule, and fails when the two disagree. It can find a dropped
    condition inside a rule that has a rejected document, such as the owner
    and place conditions of the **Background**, which F and G cannot find.
    Cost: a new test dependency, because the workspace has no property-test
    library, and a reference model that each rule change must also change.
    The test protects only the Rust reader. The viewer's map reader reads
    the same corpus, in `packages/viewer/tests/element_map_reader.test.ts`.
    I is a test for the class, so it needs the user's approval. Effort:
    Large.
- **Left out:** A lint that counts the test rows, because D gives the same
  guard through the compiler, with no lint to maintain. A lint also needs the
  user.
- **Wider fix:** E. It finds a check with no rejecting test, and it needs
  no list of rules. It can also find a dropped condition inside a rule that
  has a rejected document. D only makes each variant need one rejected
  document, which six of the seven variants of the first 12 cases of the
  family check case had already. F covers the field checks of the map
  corpus, which neither D nor E finds: it derives the cases from the format,
  so a field that a later change adds gets its cases. G is the cheaper
  detection form of F.
- **Previous examples:** None before PR #223, as its review recorded. Later:
  the two conditions of the owner and place rules of the element map,
  found on 2026-12-04, and the field checks and the path forms of the map
  corpus, found in round 2 of the same review, inside rules that had a
  rejected document; the design review of 2026-11-30, fixed on the same day;
  the family check of 2026-12-08; and the record position checks of
  `RecordTable` of 2026-12-08, as the **Background** says. The shared corpus
  test of the element map reader, `shared_corpus_enforces_each_element_map_rule`,
  already holds one rejected map for each variant of that reader.
- **Related:**
  - [gate-test-release-order-proof.md](./gate-test-release-order-proof.md):
    the same option and a shared tool. Its option C proposes the same
    mutation-testing gate, a `cargo-mutants` suite, for a test of a gate that
    opens too early. One decision and one suite can serve both: an answer to
    E here also answers C there.
  - [static-sequence-tests-untyped-errors.md](./static-sequence-tests-untyped-errors.md):
    a shared wider fix, a weak link. That item records the same class in the
    static build tests of `crates/mokly-cli`: a failure loop that accepts any
    error. Its option B, one lint against Rust test assertions that stop at
    `is_err()`, also covers the mutation tables here.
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
  - [readers-build-checked-positions.md](./readers-build-checked-positions.md): the structural fix of one gap that E and H here detect. That item makes each reader build checked positions, so that no position list or field skips the check. Neither item waits for the other.
  - [upload-misses-family-files.md](./upload-misses-family-files.md): the same file. Both items name `crates/mokly-model/src/family_validation.rs`. Its options add an upload rejection, and under A or D here that rule gets its own rejected document. Neither item waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md): the same rules. Its task runs the checks of `detail_context.rs` and `family_validation.rs` on each upload, the checks that this item tests. A check with no rejecting test can let a receiver accept a payload that the contract rejects. Neither item waits for the other.
  - [usage-slot-name-check-scans-declared-slots.md](./usage-slot-name-check-scans-declared-slots.md): the same file. Both items name `crates/mokly-model/src/usage_references.rs`. That item changes the slot name check, which rejects with `UsageReference`, and A or D here needs a rejected document for that rule. Neither item waits for the other.
  - [readers-skip-component-variant-props.md](./readers-skip-component-variant-props.md): a gap that A or D here does not close. The family check is the only check of a component variant's own props in a read file, at `crates/mokly-model/src/detail_context.rs:161-166`. `UsageProps` and `PropsSchema` each already have a rejected document, so the table of A or D still passes when that variant branch goes. That item makes the structural readers the one check of member props. Neither item waits for the other.
  - [historical-file-unchecked-against-index.md](./historical-file-unchecked-against-index.md): the same rules. That item adds a core check of a historical file against its removed index record, which refuses with `ContractViolation::DetailFence`. A table here then needs a historical case of that violation. Neither item waits for the other.
  - [rust-readers-accept-position-cycles.md](./rust-readers-accept-position-cycles.md): the same file and a shared fix. Its options change `positions()` of `crates/mokly-model/src/detail_records.rs` and the key walk `detail_keys::compute` at `crates/mokly-model/src/detail_keys.rs:57`, beside `key_at`, the checks that the **Background** here says repeat each other. Its option H reads every refused file of `docs/protocol/fixtures/detail-records/` with the violation that its name gives, a table of rejected documents as A here builds. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records text problems of this item that a later branch fixes. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-09-index-types.md](./follow-up-text-errors-2026-12-09-index-types.md): it records older text problems of this item, in lines that the branch of its **Added** line did not change. Neither item waits for the other.
  - [rust-test-only-items.md](./rust-test-only-items.md): a weak link, the same file at other lines. Its **Location** names the test-only counter of `crates/mokly-model/src/detail_records.rs`, the file whose `check_view` and `positions()` this item cites. Neither item waits for the other.
  - [usage-check-reencodes-props.md](./usage-check-reencodes-props.md): the same code and tests. It changes `validate_with` of `crates/mokly-model/src/usage_context.rs`, and its A adds a `UsageProps` test. Neither item waits for the other.
  - [variant-one-segment-rule-untested.md](./variant-one-segment-rule-untested.md): the same tests and violations. Its option A adds a case of a variant two segments below its parent to `rejects_a_screen_variant_without_a_screen_parent_one_level_up` and `rejects_a_component_variant_without_a_component_parent_one_level_up`, so the five cases of each that the **Background** here counts become six. The branch that lands second updates the count. Neither item waits for the other.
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
  - `plans/follow-ups/sidecar-method-test-inventory.md`: the same shape of
    fix as D here. Its option B builds an exhaustive `match` over an enum,
    so that each variant needs a test row. Neither item waits for the other.
  - `plans/follow-ups/valid-map-cases-pin-no-records.md`: the same corpus
    and test. That item pins the records of the valid cases, and this item
    covers the rejected ones. If both change the case format, design one
    format. Neither item waits for the other.
  - `plans/follow-ups/viewer-mutation-check.md`: the same kind of tool, a mutation run over the changed files of `packages/viewer/src` and `packages/ui/src`, as option E here adds a `cargo-mutants` suite. One approval can serve both. Neither item waits for the other.
  - [order-tests-skip-step-swaps.md](./order-tests-skip-step-swaps.md): the same option and a shared tool. Its option D adds a mutation-testing gate, such as `cargo-mutants` on the changed lines, as option E here adds a `cargo-mutants` suite that can run on the changed lines of a branch. One decision and one suite can serve both. Neither item waits for the other.
  - A shared prerequisite, a new property-test library: option C of [layout-order-class-tests.md](./layout-order-class-tests.md), option G of [fallback-tests-hand-write-each-wrapper-tree.md](./fallback-tests-hand-write-each-wrapper-tree.md), option C of [blocked-move-candidates-stay-open.md](./blocked-move-candidates-stay-open.md) and option B of [two-decoders-for-tagged-props.md](./two-decoders-for-tagged-props.md) each need such a library, such as `proptest`, as option I here does. The workspace has none. One approval of that library can cover each of these items. Neither item of a link waits for the other.
  - Items that record this item as a case. Neither item of a link waits for the other:
    - [follow-up-checks-miss-claim-conditions.md](./follow-up-checks-miss-claim-conditions.md): its **Previous examples** record the counts, the pointers and the claim of this item that the fix of pull request #816 on 2026-12-09 made false, as a case for its options D, E and H. It is also the same case as the merge of the primary branch on 2026-12-09 that brought the removed variant `TreeOrder` and its old count back into option A here, after the branch that removed it had searched for the name. Option E there repeats such a search after each merge.
    - [follow-up-code-lists-go-stale.md](./follow-up-code-lists-go-stale.md): its **Previous examples** record the same case. The list of the variants that no test names went stale, although this item gave its count command next to the list.
    - [follow-up-reason-action-sentence-rule.md](./follow-up-reason-action-sentence-rule.md): its **Previous examples** record the **Action** of this item, which had three sentences after the merge of the fix pass of the final review, #806, into the primary branch, two after the merge of `main` at `c11dea03e`, and one after the last outcome pass, all on 2026-12-09.
  - [detail-contract-error-helper-copies.md](./detail-contract-error-helper-copies.md): a weak link, the same files at other lines. Its option B changes the helper import and the error calls of `crates/mokly-model/src/detail_records.rs` and `crates/mokly-model/src/family_validation.rs`, and its option A only the helper import at `detail_records.rs:5`. The **Location** here names `RecordTable::check_view` at `detail_records.rs:93-112` and `family_validation.rs`. Neither item waits for the other.
  - [repository-path-rule-copies-differ.md](./repository-path-rule-copies-differ.md): a weak link, the same rule. Its option A makes three more checks call `is_repository_path` at `crates/mokly-model/src/paths.rs:34-39`, with no change of result. The **Background** here says that no map case breaks only the NUL, backslash, empty-segment or `.` check of that predicate. Neither item waits for the other.
- **Recommendation:** H. It finds the call-site gaps that A and D miss,
  such as the record position checks of `RecordTable` and the `check_table`
  and `check_view` part of the family check, without slowing each pull
  request. E best protects the codebase, because it finds each gap before
  the merge, but it adds a gate to each pull request.
- **Action:** decide after merge, because the recommended H adds a new
  check, a scheduled mutation run that finds each contract check with no
  rejecting test, and only the user can add a new check or a test for a
  whole class.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/usage-list-in-parent-detail.md?plain=1#L382).
