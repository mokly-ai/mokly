# Large React edits with head validation facts are unmeasured

- **Severity:** Low. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Post-merge task.
- **Added:** 2026-11-22, from the branch
  `calummoore/mokly-edit-comparison-cost-bo07`, an unchecked acceptance task
  of its plan. The computer that ran the measurements failed before the large
  React timing pairs ran.
- **Location:** `crates/mokly-compare/src/validation_head.rs`,
  `crates/mokly-compare/src/reuse_optional.rs`,
  `crates/mokly-compare/src/comparison_reuse.rs:120` to line 184
  (`Attempt::compare_prepared`), the `review.compare-views` span and its fact
  fields, and `tests/fixtures/large/README.md`.
- **Reason:** #466 merged on the official `mokly-cloud` and Basic results,
  and the large React check needs a long local run that did not complete.

- **Terms:**
  - **Validation facts:** the closure files, the ordered closure warnings,
    the lexical observer paths, and the walk reads of one head view. Serve
    keeps them after a classification. `src/validation_head.rs` in
    `crates/mokly-compare` reuses them only after a complete content proof.
  - **Large fixture:** the generated HTML and React catalogues of
    `tests/fixtures/large/README.md`. The default dimensions give 1,620 routes
    and 5,850 documents.
  - **Comparison bound:** the fixed 32 MiB bound of kept comparisons, in
    `docs/protocol/mokly-comparison-reuse.md:38-47`. The optional fact store
    shares it, and facts never displace a kept comparison, under
    `crates/mokly-compare/README.md:602-604`.
  - **Proven view:** a head view whose kept validation facts still match, by
    a replay of its document key, closure reads, and link check inputs.
  - **Adopted kept check:** the kept validated output of a proven view, which
    a classification uses in place of a new document read.
- **Background:**
  - #466 merged as `27ffad4b2` on 2026-11-21. The change lets a Serve edit
    reuse the validation facts of a head view instead of a new closure walk.
    Every ordered and global check and every comparison step that combines
    views still runs.
  - The acceptance criteria of the change, set by the performance
    orchestrator on 2026-11-21:
    - At least 60 ms less mean warm edit time on `mokly-cloud`.
    - No regression beyond noise on Basic and on the large React fixture.
    - The whole-tree peak of cold ten-edit sessions within 2% of `main`.
  - The official results on `mokly-cloud` and Basic met these criteria. For
    example, warm `mokly-cloud` edits went from 2.10 to 1.97 s.
  - Large HTML, three local rounds at the default dimensions: Ready went
    from 2.82 to 2.46 s, and the comparison went from 561 to 338 ms. The
    fact peak was 16.07 MiB.
  - The large React timing pairs did not run. So no result shows the edit
    time, the fact peak, or the kept comparison bytes on the large React
    fixture.
  - When space in the bound is tight, the bound clears facts first. Then
    the next edit walks again. Nobody measured how often this happens on
    the large React fixture. This is a concern, not a result.
  - The `review.compare-views` span records `validation_fact_bytes`,
    `validation_fact_peak_bytes`, `comparison_kept_bytes`,
    `validation_reused`, `validation_walks`, and `validation_documents`.
    Serve writes them with `--debug-timings` as `validationFactBytes`,
    `validationFactPeakBytes`, `comparisonKeptBytes`, `validationReused`,
    `validationWalks`, and `validationDocuments`.
  - On 2026-11-22, #472 also kept the validated outputs of each head view. A
    classification then skips the document fetch and the digest of a proven
    view. Four fields changed with it:
    - `validationFactBytes` and `validationFactPeakBytes` also count the kept
      outputs.
    - `validationReused` also counts the kept views.
    - `validationDocuments` counts each head document once, by a checked read
      or an adopted kept check.
- **Task:**
  1. Build two native cores and distributions with one profile, each in its
     own checkout. One arm is `d596e4aa3`, the `main` commit before #466. The
     other arm is `27ffad4b2`, the merge commit of #466. Record each commit.
     #472 merged later, on 2026-11-22. Neither arm holds its changes to the
     fact fields.
  2. In each checkout, generate the default large React fixture with
     `npm run fixture:large -- --variant react --root .context/large-react`.
     The default workspace mode links the fixture's `node_modules` to its
     checkout, at `scripts/large/toolchain.ts:33` (`prepareToolchain`).
  3. Run at least four interleaved pairs of warm edits. Each run uses
     `npm run benchmark:large -- --root .context/large-react --scenario watch`
     in the checkout of its arm. The harness starts Serve with
     `--debug-timings`, in `scripts/large/benchmark.ts`. With `watch` alone,
     the harness builds no release binary, at
     `scripts/large/benchmark.ts:122` to line 128 (`benchmark`). So each arm
     runs the native binary of its own host native package.
  4. For each edit, record the edit time, `review.compare-views`,
     `changes.classify`, and the six fact fields above.
  5. Compare `comparisonKeptBytes` with and without facts. Report whether
     facts ever made the bound refuse or drop a comparison.
  6. Repeat the fact peak record on the default large HTML fixture, for one
     result per variant from the same machine.
- **Impact if no action:** A slowdown or a fact store that does not fit the
  bound on large React catalogues can stay hidden.
- **Needs:** A machine that can run the default large React fixture, and two
  native builds of one profile.
- **Done when:** A report gives the large React edit time of both cores, the
  fact peak, and the kept bytes with and without facts. Then one of these is
  true:
  - The edit time does not regress beyond noise and facts drop no
    comparison. Delete this item.
  - A regression shows. Replace this item with a fix item that gives the
    measured split.
- **Related:**
  - [kept-head-view-trace-count.md](./kept-head-view-trace-count.md): the
    same code, the fields of `review.compare-views`. Step 4 cannot count kept
    head views, because both arms of this task precede the kept head views
    of #472.
  - [background-walk-records-from-kept-facts.md](./background-walk-records-from-kept-facts.md):
    the same code, the `validationWalks` and `validationReused` counts. This
    task cannot measure the fix of that item, because both arms of this task
    precede the walk records of #472.
  - [eager-base-competes-with-head-usage.md](./eager-base-competes-with-head-usage.md):
    the same code. Both tasks run the large React benchmark from one checkout
    for each arm.
  - [validation-identity-holds-input-lock.md](./validation-identity-holds-input-lock.md):
    the same code, the arena of head validation facts. A run of this task can
    also time the wait of the input lock of that item.
  - `plans/follow-ups/compare-readme-copies-lead-read-rules.md`: its option D corrects the README line cites of this item, which the README edits of the branch `calummoore/screen-capture-optimization-dtjg` moved. Neither item waits for the other.
