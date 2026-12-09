# Reuse charge misses new fields of kept views

- **Severity:** Low. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-projection-skips-proven-base-am13`, the wider fix of
  finding 1 of its first review round.
- **Location:** `crates/mokly-compare/src/reuse_weight.rs:16-71`,
  `crates/mokly-compare/src/rule_weight.rs`,
  `crates/mokly-compare/src/owned_styles.rs:89-103`,
  `crates/mokly-compare/src/owned_style_instances.rs:118`,
  `crates/mokly-compare/src/comparison_views.rs:91-100`, and
  `crates/mokly-compare/src/comparison_types.rs:31-48`.
- **Reason:** No branch waits for the fix and its severity is Low, and each option that closes the class adds a compile-time guard, a test for the class, or a derive that fails the build for an uncharged type, which needs the user's approval.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Kept view comparison:** an `ImmutableView` that Serve keeps from its
    last accepted classification, so that the next classification can reuse
    it (`docs/protocol/mokly-comparison-reuse.md`).
  - **Reuse charge:** the byte count that `reuse_weight::owned` and
    `reuse_weight::shared` compute for each kept view comparison.
- **Background:**
  - Serve keeps the view comparisons of its last accepted classification.
    The kept comparisons and the ones that a running classification collects
    share one fixed byte bound of at most 32 MiB, and the collected
    comparisons never pass it (`docs/protocol/mokly-comparison-reuse.md`).
  - `reuse_weight::owned` computes the charge of one `ImmutableView` as a
    hand-written sum of named fields: the routes, the ignore ids, the
    resource evidence, the observation component, the observation rules
    (`rule_weight::rules`), the proofs, the owned-style changes, and the
    warnings. The owned-style changes add two more hand-written sums:
    `Changes::retained_bytes` (`crates/mokly-compare/src/owned_styles.rs:89-103`)
    and `Compact::retained_bytes`
    (`crates/mokly-compare/src/owned_style_instances.rs:118`).
  - The caller adds `size_of::<SavedView>() + 64` to that sum
    (`crates/mokly-compare/src/reuse_collection.rs:140`). The tests of the
    charge are in `crates/mokly-compare/src/_tests_/reuse/weight_tests.rs`.
  - `ViewEvidence.rules` (`crates/mokly-model/src/evidence.rs:59`) has no
    charge, because `Consumer::consume` leaves it empty on the kept copy
    (`crates/mokly-compare/src/comparison_consumer.rs:198-201`).
  - `ImmutableView` holds a `DocumentComparison`, a `PageObservation`, four
    flags, the proofs, and the owned-style changes
    (`crates/mokly-compare/src/comparison_views.rs:91-100`).
    `DocumentComparison` is at
    `crates/mokly-compare/src/comparison_types.rs:31-48`.
- **Problem:** A new field of a kept type adds heap that the charge does not
  count until a change also edits `reuse_weight.rs`. Commit `90509eac9`
  added `same_document` and `before_embed_markup` to `DocumentComparison`
  and did not change `reuse_weight.rs`. Two booleans have no heap, but a
  field with heap would pass the bound without a charge.
- **Impact if no action:** A later field with heap can let Serve's kept
  comparisons pass the 32 MiB bound without the fallback that keeps none of
  them. The changed caller props that
  `plans/follow-ups/input-changes-from-view-comparison.md` first planned to
  carry on `DocumentComparison` were such a field.
- **Root question:** How does the reuse charge count every field of a kept
  view comparison, also a field that a later change adds?
- **Options:**
  - **A.** Keep the hand-written sums, and add a sentence to
    `crates/mokly-compare/README.md` that each new field of a kept type needs
    a charge. Effort: Small.
  - **B.** Make `reuse_weight::owned` destructure `ImmutableView`,
    `DocumentComparison`, and `ViewEvidence` without `..`, so that a new
    field fails to compile until the weight charges it. The destructure must
    name `ViewEvidence.rules` too. It is a compile-time guard, so it needs the
    user's approval like a lint. It does not see new fields of types that it
    does not destructure, such as `PageObservation`, and `field: _` can
    silence it. Effort: Small.
  - **C.** Add a unit test that measures the real heap of one kept view with
    a counting allocator and checks that the charge covers it.
    `crates/mkc-mokly-contract/tests/memory.rs` measures allocations this
    way, with `stats_alloc`. The check must add the caller's
    `size_of::<SavedView>() + 64`. It is a test for the class, so it needs
    the user's approval. The allocator applies to the whole test binary, and
    the allowed margin needs a decision. Effort: Medium.
  - **D.** Replace the hand-written sums in `reuse_weight.rs`,
    `rule_weight.rs`, `Changes::retained_bytes`, and
    `Compact::retained_bytes` with a derived heap-size trait on each kept
    type, so that each field counts by construction. It needs a derive or a
    new dependency in `mokly-compare`, `mokly-model`, `mokly-css`, and
    `mokly-catalogue`, and opt-outs for the shared containment allocations
    that `reuse_weight::shared`, at `crates/mokly-compare/src/reuse_weight.rs:73`,
    charges once. A later field whose type lacks
    the trait then fails to compile, so D is a compile-time guard too and
    needs the user's approval. Effort: Large.
- **Left out:** A Serve measurement, because the kept-bytes fields of
  `ReuseWork` (`crates/mokly-compare/src/comparison_reuse.rs:31-60`) report
  the charge itself, so they cannot show bytes that escape it.
- **Wider fix:** D. It counts each field of each kept type by construction,
  whatever shape the next field takes.
- **Previous examples:**
  - Commit `90509eac9`, which added two fields to `DocumentComparison`
    without a change of the charge. Commit `ddb4bd310` of #734 later deleted one of
    them, `before_embed_markup`.
  - `plans/follow-ups/restore-decoder-charge.md`, where restores of compact
    documents run uncharged.
- **Related:**
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    carries changed caller props in a record for publication only, so that
    they stay out of the kept types that this item charges. Neither item
    waits for the other.
  - `plans/follow-ups/capture-own-stylesheet-charge-untested.md`: the same
    class, a hand-written charge that a later change can shrink with no
    failing test, there in the comparison capture. Neither item waits for the
    other.
  - `plans/follow-ups/capture-summary-charge-skips-block-rounding.md` and
    `plans/follow-ups/capture-route-store-order-and-charge.md`: hand-written
    charges of the comparison capture's bound, which option D could also
    derive. Neither item waits for this one.
  - `plans/follow-ups/kept-views-skip-identity-interner.md`: the same
    `ImmutableView` fields, and the same kind of choice, a compile-time
    guard on a kept view. Its option A changes the type of `observation`, so
    the charge in `reuse_weight.rs` reads the rules through that type, and
    the options here that charge each field must charge inside it. One
    answer of the user can settle the guard question of both items.
  - [capture-style-buffers-charge-length.md](./capture-style-buffers-charge-length.md): a weak link, the same kind. Its hand-written charges of stylesheet buffers count the length and miss the heap block overhead, as the capture items above that option D could also derive. Neither item waits for the other.
  - [rust-test-only-items.md](./rust-test-only-items.md): a weak link, the same file at other lines. Its option A moves the test-only items out of a file that this item names, so the branch that lands second updates its line numbers. Neither item waits for the other.
  - [rust-full-field-pattern-rule.md](./rust-full-field-pattern-rule.md): the same class. Its option B adds a rule to the shared `rust` skill: a function that compares, copies, hashes or charges every field names each field in a pattern with no `..`. B here applies that pattern to one site. Work that waits for the answer: the answer there settles whether such a pattern needs the user's approval, as B here says.
- **Recommendation:** D. It closes the class for every kept type by
  construction, while B sees only the direct fields of three types and C
  only catches a gap after a test run.
- **Action:** decide after merge, because B, C, and D each add a compile-time guard
  or a test for the class, which only the user can approve.
