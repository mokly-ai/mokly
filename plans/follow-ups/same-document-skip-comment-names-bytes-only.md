# Skip comment omits the route condition

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-03, from branch
  `calummoore/conductive-projection-skips-proven-base-am13`, finding 7 of its
  second review round.
- **Location:** `crates/mokly-compare/src/projection_inputs.rs:14-18`.
- **Reason:** The performance orchestrator, the agent session that runs the
  official performance checks and merges for Cal, measured commit
  `992dc9393`, and it required on 2026-12-03 that this product file stay
  equal to that commit until the merge.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Same-document skip:** the guard at
    `crates/mokly-compare/src/projection_inputs.rs:29-31`. It skips the base
    usage read of a view whose `DocumentComparison.same_document` holds.
- **Background:**
  - `Consumer::consume` sets `same_document` only when both sides hold the
    view's route and the two documents have equal bytes
    (`crates/mokly-compare/src/comparison_consumer.rs:185-187`).
  - A moved entry can keep equal bytes at a different route.
    `crates/mokly-compare/tests/document_facts_engine_tests.rs:66-77` expects
    `false` for a moved screen, so that view keeps its base usage read.
  - The README of the crate names the field as the condition
    (`crates/mokly-compare/README.md:468-471`), and its Key Code entry
    describes the field as one route with equal bytes
    (`crates/mokly-compare/README.md:535-536`).
- **Problem:** The doc comment of `append` says that "a view whose two sides
  have the same document bytes" skips the base usage read. A moved view with
  equal bytes does not skip it, because the guard reads `same_document`.
- **Impact if no action:** A maintainer can count skipped reads wrongly in a
  catalogue with moves, or use the wrong condition in a later change.
- **Root question:** How does the doc comment of `append` name the exact
  condition of the skip?
- **Options:**
  - **A.** Change the comment to name `DocumentComparison::same_document`, and
    keep its explanation of the instance markers. Effort: Small.
  - **B.** State the route and the byte conditions in the comment. A later
    change of the field must then change the comment too. Effort: Small.
- **Left out:** Extending the skip to moved views with equal bytes. Their
  markers also carry equal keys and props keys, but the performance
  orchestrator decided on 2026-12-03, under Cal's delegation, to skip only for
  `same_document`, and a route-free byte fact would need a change of
  `Consumer::consume` in `crates/mokly-compare/src/comparison_consumer.rs`.
  The pull request of the skip records that decision.
- **Wider fix:** None. The `documentation` skill already requires that a
  comment match the code.
- **Previous examples:** The README sentence of the same skip, at
  `crates/mokly-compare/README.md:468-471`, gave byte equality alone as the
  condition until the review of the skip's pull request corrected it.
- **Related:**
  - `plans/follow-ups/input-changes-from-view-comparison.md`: its option B
    removes the skip and this comment. Neither item waits for the other.
  - `plans/follow-ups/pass-writer-repeats-equality-check.md`: the same fact.
    The static writer computes the equality of this skip a second time, and
    its option B hands the comparison's `same_document` value to the writer.
    Neither item waits for the other.
  - `plans/follow-ups/compare-readme-copies-lead-read-rules.md`: its option D corrects the README line cites of this item, which the README edits of the branch `calummoore/screen-capture-optimization-dtjg` moved. Neither item waits for the other.
- **Recommendation:** A. The field holds the full condition, and its name is
  what a search finds when the field changes.
- **Action:** fix after merge, apply A, because the performance orchestrator
  required the measured product file to stay equal to `992dc9393` until the
  merge.
