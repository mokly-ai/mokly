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
  `crates/mokly-model/src/detail_context.rs` and
  `crates/mokly-model/src/usage_references.rs`.
- **Reason:** PR #223 fixed the finding itself, and no dated user choice
  approves this proposed test of the whole class or the mutation gate of
  option E.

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
- **Background:**
  - The public readers of `mokly-model` validate each payload before a
    consumer reads a field. They reject a payload with a typed
    `ContractViolation`.
  - On 2026-10-30 the enum had 59 variants. The tests under
    `crates/mokly-model/src/_tests_/` named 18 of them directly.
  - A finding of the first implementation review of PR #223, on
    2026-10-27, was fixed in that pull request. Its text was not kept in
    the repository. The review then recorded this test for its class.
  - `FamilyValidation::validate_family` at
    `crates/mokly-model/src/family_validation.rs:50` checks one read detail
    file against the installed index. It calls `validate_fence` and
    `validate_member_record` of `crates/mokly-model/src/detail_context.rs`,
    then `check_table` and `check_view` of
    `crates/mokly-model/src/detail_view_check.rs`. `check_view` calls
    `usage_references::validate` of
    `crates/mokly-model/src/usage_references.rs`. The in-memory validators
    share `validate_fence`, `validate_member_record` and the reference rules.
  - A later case, from round 1 of the review of pull request #768 on
    2026-12-08. No test made `validate_family` reject a defective file. A
    change that removed any of its checks passed every test. The fix added
    the test `a_family_check_rejects_each_usage_fence_and_member_defect` in
    `crates/mokly-model/src/_tests_/family_validation_tests.rs:91`. It feeds
    12 defective files, and it expects each exact `ContractViolation`: three
    cases of `UsageOrder`, two of `UsageKey`, two of `UsageReference`, one
    of `UsageCycle`, one of `UsageProps`, two of `DetailFence`, and one of
    `DetailReasonsPresence`.
  - Six of those seven variants already had a test in another file under
    `crates/mokly-model/src/_tests_/` or `crates/mokly-model/tests/`.
    `UsageOrder` had none. So a table with one rejected document for each
    variant, as A and D build, would have found only the `UsageOrder` part
    of this case. For the other checks, no test reached the second call
    site, although a test covered the rule.
  - An earlier case, from the re-review of the plan
    `plans/smaller-catalogue-json.md` on 2026-11-30: the planned record
    tests named no invalid table reference. The commit `bca9cf676` added
    planned tests for a bad position, a cycle, and a valid deep chain.
  - The repository runs no mutation testing. No Cargo manifest, `xtask`
    suite or workflow names `cargo mutants`.
- **Problem:** Some rules have no test with a document that breaks them.
  The tag rule at `crates/mokly-model/src/public_validation.rs:223-234` is
  one. No test feeds a reader a duplicate or invalid tag. So deleting the
  duplicate check `!tags.insert(tag)` at line 225 passes every test. Many mutation tables also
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
    `ContractViolation`. Effort: Medium.
  - **B.** Change nothing, and add tests only when a rule changes. Effort:
    Small.
  - **C.** Add rejected documents only for the rules that PR #223 changed.
    Effort: Small.
  - **D.** Apply A, and build the table through an exhaustive `match` over
    `ContractViolation`. A new variant without a row then fails to compile.
    This adds a compile-time rejection. Effort: Medium.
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
- **Left out:** A lint that counts the test rows. D gives the same guard
  through the compiler, and each of them adds a new rejection.
- **Wider fix:** E. It finds a check with no rejecting test, and it needs
  no list of rules. D only makes each variant need one rejected document,
  which six of the seven variants of the family check case had already.
- **Previous examples:** None before PR #223, as its review recorded. Later:
  the plan re-review of 2026-11-30, fixed in `bca9cf676`, and the family
  check of 2026-12-08, as the **Background** says.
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
  - [index-reader-quadratic-scans.md](./index-reader-quadratic-scans.md): the
    same tests. Its option A adds one rejected index for each of four
    violations: `ScreenVariant`, `ComponentVariant`, `FlowMembership` and
    `FlowStep`. A here adds one rejected document for each
    `ContractViolation`, so it adds the four rejected documents that its A
    needs. Both items name `crates/mokly-model/src/public_validation.rs` and
    the `is_err()` loop of
    `crates/mokly-model/src/_tests_/public_reader_tests.rs`. One branch can
    add the four rows once.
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
- **Recommendation:** A. It is the test that the review proposed,
  and it gives every rule a rejected document without a new rejection. E
  best protects the codebase, because it also finds an untested call site,
  but it adds a tool and a gate. D adds a compile-time rejection.
- **Action:** ask the user, because A adds a test for the whole
  contract-violation class. D also adds a compile-time rejection for a variant
  without a test row, and E adds a gate.

The full historical record is in the [plan at the commit before deletion](https://github.com/mokly-ai/mokly/blob/f93afceaa1d94de3526c4825cc11708c951678ba/plans/usage-list-in-parent-detail.md?plain=1#L382).
