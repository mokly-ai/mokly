# Test every rejected contract document

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-10-29, from PR #223 and its completed plan, the wider fix
  that its first implementation review split off finding 11. Widened on
  2026-12-08 from round 1 of the review of pull request #768, branch
  `calummoore/smaller-json-milestone-8-records-by-qmnl`: the blocked wider
  fix D of finding 1, here option E.
- **Location:** `crates/mokly-model/src/read_contract.rs:7`,
  `crates/mokly-model/src/_tests_/public_contract_tests.rs:1`, and the
  receiver check modules `crates/mokly-model/src/detail_view_check.rs`,
  `crates/mokly-model/src/family_validation.rs`,
  `crates/mokly-model/src/detail_context.rs`,
  `crates/mokly-model/src/usage_references.rs` and
  `crates/mokly-model/src/detail_records.rs`, with `RecordTable::check_view`
  at `:76-92`, `positions()` at `:96-123` and `computed()` at `:190-194`.
- **Reason:** PR #223 fixed the finding itself, and no dated user choice
  approves this proposed test of the whole class, the mutation gate of
  option E, or the scheduled mutation run of option F.

- **Source:** Review.
- **Category:** Test.
- **Terms:**
  - **`ContractViolation`:** the enum in
    `crates/mokly-model/src/read_contract.rs:7`. Each variant names one
    semantic rule that a decoded index, entry detail, or live descriptor
    can break.
  - **Rejected document:** a payload that breaks exactly one rule, so that
    the reader must return that one violation.
  - **Mutation testing:** a tool, such as `cargo mutants`, that changes the
    code in small steps and runs the tests. A change that every test still
    passes is a surviving mutant, and it shows an untested line.
  - **Mutation table:** a test that changes one field of a valid document
    in each row and runs the reader on each changed document.
- **Background:**
  - The public readers of `mokly-model` validate each payload before a
    consumer reads a field. They reject a payload with a typed
    `ContractViolation`.
  - On 2026-10-30 the enum had 59 variants. The tests under
    `crates/mokly-model/src/_tests_/` named 18 of them directly.
  - A finding of the first implementation review of PR #223, on
    2026-10-27, was fixed in that pull request. Its text was not kept in
    the repository. The review then recorded this test for its class.
  - PR #223, commit `0a1d351df` of 2026-10-28, kept the `usedBy` and
    `affected` workspace lists of a component variant only in the detail of
    its parent. It added one rule: `ContractViolation::Workspace`, "workspace
    lists are misplaced or incomplete". A current component variant must not
    carry either list, and each other detail with a workspace must carry
    both. The
    rule is checked at `crates/mokly-model/src/detail_validation.rs:54`,
    `crates/mokly-model/src/detail_decode.rs:107` and
    `crates/mokly-model/src/detail_context.rs:137` and `:140`. Option C
    covers this rule.
  - `FamilyValidation::validate_family` at
    `crates/mokly-model/src/family_validation.rs:50` checks one read detail
    file against the installed index. It calls `validate_fence` and
    `validate_member_record` of `crates/mokly-model/src/detail_context.rs`,
    then `check_table` and `check_view` of
    `crates/mokly-model/src/detail_view_check.rs`. `check_view` calls
    `usage_references::validate` of
    `crates/mokly-model/src/usage_references.rs`. The in-memory validators
    share `validate_fence`, `validate_member_record` and the reference rules.
    They are `detail_context::validate` and `validate_with` at
    `crates/mokly-model/src/detail_context.rs:36` and `:70`, and
    `usage_context::validate` and `validate_with` at
    `crates/mokly-model/src/usage_context.rs:21` and `:31`.
  - A later case, from round 1 of the review of pull request #768 on
    2026-12-08. No test made `validate_family` reject a defective file. A
    change that removed any of its checks passed every test. The fix added
    the test `a_family_check_rejects_each_usage_fence_and_member_defect` in
    `crates/mokly-model/src/_tests_/family_validation_tests.rs:91`. It feeds
    12 defective files, and it expects each exact `ContractViolation`: three
    cases of `UsageOrder`, two of `UsageKey`, two of `UsageReference`, one
    of `UsageCycle`, one of `UsageProps`, two of `DetailFence`, and one of
    `DetailReasonsPresence`. A later fix added a 13th case to the same test:
    a component variant whose props break the schema of its parent, which
    expects `PropsSchema`. So the test now covers eight variants.
  - Six of the seven variants of the first 12 cases already had a test in
    another file under
    `crates/mokly-model/src/_tests_/` or `crates/mokly-model/tests/`.
    `UsageOrder` had none. So a table with one rejected document for each
    variant, as A and D build, would have found only the `UsageOrder` part
    of this case. For the other checks, no test reached the second call
    site, although a test covered the rule.
  - A later case, from round 2 of the review of pull request #768 on
    2026-12-08. No Rust test made `RecordTable::check_view` at
    `crates/mokly-model/src/detail_records.rs:76-92` reject a slot or a
    range position of a view outside its table. `positions()` in the same
    file checks seven record position fields: the owner and the slot of an
    instance, the instance, the owner and the source slot of a slot, and the
    instance or slot target of a range. Only one of the seven had a
    rejecting case, although `UsageReference` had tests. The fix of that
    round added the test
    `both_readers_stop_on_a_view_or_record_position_outside_its_table` in
    `crates/mokly-model/tests/detail_files/outside_table_tests.rs`. Its eight
    cases set the slot list and the range list of a view, the owner of an
    instance, the receiving instance, the owner and the source slot of a
    slot, and the instance target and the slot target of a range to the
    length of their table, and both readers must give `UsageReference`. The
    test
    `a_forwarded_slot_and_a_slot_that_an_instance_supplies_keep_their_source_and_owner`
    in `crates/mokly-model/tests/detail_files/slot_round_trip_tests.rs`
    checks the decoded owner and source slot.
  - For the slot owner, the source slot and the two range targets, removing
    the condition of `positions()` alone changes no result, because
    `computed()` at `crates/mokly-model/src/detail_records.rs:190-194`
    repeats the check. For the slot of an instance, the key walk
    `detail_keys::compute` runs directly after `positions()`
    (`detail_records.rs:53-54`), and it refuses a slot past the table with
    `UsageReference` at `crates/mokly-model/src/detail_keys.rs:42-44`. So
    those five cases prove that the reader refuses the field, not that one
    condition works.
  - An earlier case, from a review on 2026-11-30 of the written design of
    records that name each other by position, before their code existed:
    the record tests that the design listed named no invalid table
    reference. The commit `bca9cf676` added a bad position, a cycle, and a
    valid deep chain to that list.
  - Since 2026-12-09, four tests in
    `crates/mokly-model/src/_tests_/public_validation_tests.rs` read an index
    through `readers::index` and expect one exact violation for each case:
    `rejects_a_screen_variant_without_a_screen_parent_one_level_up`, five
    cases of `ScreenVariant`,
    `rejects_a_component_variant_without_a_component_parent_one_level_up`,
    five cases of `ComponentVariant`,
    `rejects_a_screen_that_lists_a_use_case_without_a_step_for_the_screen`,
    two cases of `FlowMembership`, and
    `rejects_a_use_case_step_without_a_screen_that_lists_the_use_case`, two
    cases of `FlowStep`. So these four relation checks of
    `public_validation::validate` each have a rejected document.
  - The repository runs no mutation testing. No Cargo manifest, `xtask`
    suite or workflow names `cargo mutants`.
- **Problem:** Some rules have no test with a document that breaks them.
  The tag rule at `crates/mokly-model/src/public_validation.rs:237-248` is
  one. No test feeds a reader a duplicate or invalid tag. So deleting the
  duplicate check `!tags.insert(tag)` at line 239 passes every test. Many mutation tables also
  assert only `is_err()`, for example the loop at
  `crates/mokly-model/src/_tests_/public_reader_tests.rs:128-130` and the
  table of `recorded_material_requires_matching_keys_schema_and_complete_regions`
  at `crates/mokly-model/src/_tests_/usage_context_tests.rs:126-160`. A reader
  that returns the wrong violation then still passes. A check can also have
  a test at one call site and none at another, as the family check had
  until 2026-12-08.
- **Impact if no action:** A host or a receiver can accept a payload that
  the contract rejects, and the error appears only later in a consumer.
- **Root question:** How does the test suite show that each contract rule
  rejects the documents that break it?
- **Options:**
  - **A.** Add one table test with one rejected document for each
    `ContractViolation` that no test expects yet. `ScreenVariant`,
    `ComponentVariant`, `FlowMembership` and `FlowStep` already have their
    rejected documents in `public_validation_tests.rs`, as the
    **Background** says, so the table needs no row for them. Effort: Medium.
    - On 2026-12-09, `ContractViolation` in
      `crates/mokly-model/src/read_contract.rs` has 60 variants. A test under
      `crates/*/src/_tests_/` or `crates/*/tests/` names 34 of them as
      `ContractViolation::X`.
    - The 26 variants that no test names are `ColorSchemes`,
      `ComparisonEligibility`, `ComponentComparisonEligibility`,
      `DetailPath`, `DetailReasons`, `DocumentKeys`, `DuplicateCurrentPath`,
      `EmptyChildren`, `EntryMetadata`, `Identity`, `LiveGeneration`,
      `PageDocumentKey`, `ParentSlots`, `RemovedVariant`,
      `RenderCapability`, `SourcePath`, `Tags`, `TreeEntries`, `TreeEntry`,
      `TreeFolder`, `TreeIndex`, `TreeOrder`, `TreeVariant`, `UsageRange`,
      `UsageSource` and `Views`. The table gets one row for each.
    - To count again, list the variants of the enum and compare them with
      `grep -rhoE "ContractViolation::[A-Za-z]+" crates/*/src/_tests_ crates/*/tests | sort -u`.
      A `git grep` misses a test file that Git does not track yet.
    - Cost: 26 new rejected documents across the index, detail and live
      descriptor readers. Each row proves one call site of its rule, so A
      misses a second call site that no test reaches, as in the family check
      case. A new variant gets no row unless its author adds one. A also adds
      a test for the whole contract-violation class, which only the user can
      approve.
  - **B.** Change nothing, and add tests only when a rule changes. Effort:
    Small.
  - **C.** Add rejected documents only for the rules that PR #223 changed.
    Effort: Small.
  - **D.** Apply A, and build the table through an exhaustive `match` over
    `ContractViolation`. A new variant without a row then fails to compile.
    The `match` needs one rejected document for each of the 60 variants,
    not only for the 26 that A adds. The 34 variants that a test names
    already have documents in other tests: for example the four of
    `public_validation_tests.rs`, and the seven variants of
    `a_family_check_rejects_each_usage_fence_and_member_defect` in
    `crates/mokly-model/src/_tests_/family_validation_tests.rs:91`. D moves
    each such document into a fixture that both the old test and the arm
    reuse, or writes a new document for the arm. This adds a compile-time
    rejection. Effort: Medium.
  - **E.** Add a mutation-testing gate, for example `cargo mutants`,
    limited to the receiver check modules of **Location** or to the changed
    lines of a branch. Effort: Large.
    - It finds a check that no test makes reject, without a list of the
      rules. It finds the family check case, because `check_view` has no
      other caller.
    - It misses a removed call inside a function that another test still
      runs. For example, a deleted call of `validate_member_record` in
      `validate_family` is not a mutant. A mutant inside
      `validate_member_record` can die in the tests of the in-memory
      validators, which call it too.
    - Cost: a new tool, a new gate, its run time under
      `docs/protocol/ci-test-timing.md`, and the triage of each surviving or
      equivalent mutant.
    - Some mutants are equivalent today. A removed condition of `positions()`
      for the slot of an instance, the slot owner, the source slot or a range
      target survives every test, because the key walk or `computed()`
      repeats the check, as the **Background** says.
  - **F.** Run E on a schedule, as the design attribution matrix runs
    nightly, and report each surviving mutant. A gap shows after the merge.
    Effort: Medium.
    - `.github/workflows/design-attribution.yml` runs that matrix each night
      with the cron `17 3 * * *`, and on a manual dispatch.
    - It finds the same gaps as E, and it misses the same removed calls.
    - Cost: a new tool, a new scheduled workflow, and the triage of each
      surviving or equivalent mutant, with the equivalent mutants of E. No
      pull request waits for the run.
- **Left out:** A lint that counts the test rows. D gives the same guard
  through the compiler, and each of them adds a new rejection.
- **Wider fix:** E. It finds a check with no rejecting test, and it needs
  no list of rules. D only makes each variant need one rejected document,
  which six of the seven variants of the first 12 cases of the family check
  case had already.
- **Previous examples:** None before PR #223, as its review recorded. Later:
  the design review of 2026-11-30, fixed in `bca9cf676`,
  the family check of 2026-12-08, and the record position checks of
  `RecordTable` of 2026-12-08, as the **Background** says.
- **Related:**
  - [gate-test-release-order-proof.md](./gate-test-release-order-proof.md):
    the same option. Its option C proposes the same mutation-testing gate,
    for a test of a gate that opens too early. One decision covers both: an
    answer to E here also answers C there.
  - [static-sequence-tests-untyped-errors.md](./static-sequence-tests-untyped-errors.md):
    a shared wider fix, a weak link. That item records the same class in the
    static build tests of `crates/mokly-cli`: a failure loop that accepts any
    error. Its option B, one lint against Rust test assertions that stop at
    `is_err()`, also covers the mutation tables here.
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
  - [readers-build-checked-positions.md](./readers-build-checked-positions.md): the structural fix of one gap that E and F here detect. That item makes each reader build checked positions, so that no position list or field skips the check. Neither item waits for the other.
  - [upload-misses-family-files.md](./upload-misses-family-files.md): the same file. Both items name `crates/mokly-model/src/family_validation.rs`. Its options add an upload rejection, and under A or D here that rule gets its own rejected document. Neither item waits for the other.
  - [receiver-read-model-validation.md](./receiver-read-model-validation.md): the same rules. Its task runs the checks of `detail_context.rs` and `family_validation.rs` on each upload, the checks that this item tests. A check with no rejecting test can let a receiver accept a payload that the contract rejects. Neither item waits for the other.
  - [usage-slot-name-check-scans-declared-slots.md](./usage-slot-name-check-scans-declared-slots.md): the same file. Both items name `crates/mokly-model/src/usage_references.rs`. That item changes the slot name check, which rejects with `UsageReference`, and A or D here needs a rejected document for that rule. Neither item waits for the other.
  - [readers-skip-component-variant-props.md](./readers-skip-component-variant-props.md): a gap that A or D here does not close. The family check is the only check of a component variant's own props in a read file, at `crates/mokly-model/src/detail_context.rs:161-166`. `UsageProps` and `PropsSchema` each already have a rejected document, so the table of A or D still passes when that variant branch goes. That item makes the structural readers the one check of member props. Neither item waits for the other.
  - [historical-file-unchecked-against-index.md](./historical-file-unchecked-against-index.md): the same rules. That item adds a core check of a historical file against its removed index record, which refuses with `ContractViolation::DetailFence`. A table here then needs a historical case of that violation. Neither item waits for the other.
  - [rust-readers-accept-position-cycles.md](./rust-readers-accept-position-cycles.md): the same file and a shared fix. Its options change `positions()` and the key walk of `crates/mokly-model/src/detail_records.rs`, the checks that the **Background** here says repeat each other. Its option H reads every refused file of `docs/protocol/fixtures/detail-records/` with the violation that its name gives, a table of rejected documents as A here builds. Neither item waits for the other.
  - [follow-up-text-errors-2026-12-08.md](./follow-up-text-errors-2026-12-08.md): it records text problems of this item that a later branch fixes. Neither item waits for the other.
  - [variant-one-segment-rule-untested.md](./variant-one-segment-rule-untested.md): the same tests and violations. Its option A adds a case of a variant two segments below its parent to `rejects_a_screen_variant_without_a_screen_parent_one_level_up` and `rejects_a_component_variant_without_a_component_parent_one_level_up`, so the five cases of each that the **Background** here counts become six. The branch that lands second updates the count. Neither item waits for the other.
- **Recommendation:** F, changed from A. F finds the call-site gaps that A
  misses, such as the record position checks of `RecordTable` and the
  `check_table` and `check_view` part of the family check, without slowing
  each pull request. E best protects the codebase, because it finds
  each gap before the merge, but it adds a gate to each pull request. D adds
  a compile-time rejection.
- **Action:** ask the user, because the recommended F adds a new check: a
  scheduled mutation run that finds each contract check with no rejecting
  test, and only the user can add a new check or a test for a whole class. A
  adds a test for the whole contract-violation class. D also adds a
  compile-time rejection for a variant without a test row, and E adds a gate.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/usage-list-in-parent-detail.md?plain=1#L382).
