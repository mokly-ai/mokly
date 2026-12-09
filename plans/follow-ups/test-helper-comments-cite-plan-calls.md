# Test comments cite plan decisions that get deleted

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-layers-mark-check-m32-ie6u`, review round 2:
  a problem that the review listed outside its scope. A search of the test
  code on the same day, and the check of this item, added the other
  comments.
- **Location:**
  - `tests/helpers/`: `design_layers.ts:139` and `:211`,
    `design_label_places.ts:27`, `:118`, and `:161`, and
    `branch_point_sources.ts:26`.
  - `tests/`: `static_base_secrets.test.ts:91`.
  - `tests/browser/`: `affected_comparison_cases.ts:2`,
    `branch_point_destinations.ts:6-7`,
    `comparison_sibling_variants.spec.ts:113`,
    `component_controls_cases.ts:177`, `design_highlight.spec.ts:2`,
    `design_links_cases.ts:73`, `design_portable_cases.ts:128`,
    `details_implementation.spec.ts:64`, and `details_reasons.spec.ts:3`.
  - `tests/rust/`: `registry_fixture.rs:1`.
  - `packages/viewer/tests/`: `affected_comparison.test.ts:2` and `:4`,
    `detail_reasons.test.ts:104`, and
    `details_reasons_presentation.test.tsx:4`.
  - `crates/mokly-compare/`: `src/_tests_/projection/affected_detail_tests.rs:1`
    and `tests/branch_point_cases_tests.rs:201`.
  - `crates/mokly-render/`: `tests/integration/containment_tests.rs:1`.
  - `docs/mockups/src/_tests_/`: `responsive.spec.ts:66`,
    `shared-ui-theme.test.ts:137`, `folio-inventory.ts:45-48`,
    `owners/viewer-panels.ts:143`, `owners/viewer-stage.ts:4`, and
    `product-families.ts:7`.
  - `packages/app/src/_tests_/`: `harness.ts:18` and
    `setup-mobile.spec.ts:8`.
- **Reason:** The comments are in test files that the branch that found
  them did not change, and they change no behaviour.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Design call:** a choice that an agent made on its own and recorded in
    a plan under `plans/`, with its date.
  - **Plan decision:** a numbered decision, item, finding, or milestone of a
    plan or a review. The pull request that completes a plan deletes the
    plan.
- **Background:**
  - The `documentation` skill says that a code comment holds no decision
    number, decision status, milestone name, or branch status. A comment
    states a current fact about the code, or it links the protocol doc that
    holds the requirement. A protocol doc can cite a decision number next to
    a requirement.
  - Five comments in two design check helpers cite design calls of
    [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md). That plan is deleted when its pull
    request merges.
    - `tests/helpers/design_layers.ts:139`: "The line of the design call of
      2026-12-04 while element details load."
    - `tests/helpers/design_layers.ts:211`: "draws otherwise than the design
      calls of 2026-12-04 on item 127 say". Item 127 of the plan is
      [the item `inspect-first-click-before-map.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/inspect-first-click-before-map.md).
      Milestone 19 of the element inspection plan built its answer on
      2026-12-09 and deleted the item.
    - `tests/helpers/design_label_places.ts:27`: "under the design calls of
      2026-12-04 on item 123". Item 123 of the plan is
      [the item `nested-highlight-tags-overlap.md` at commit `d98d6dd3c`](https://github.com/mokly-ai/mokly/blob/d98d6dd3cd6e757333daf76cd80b3eb6f0397afe/plans/follow-ups/nested-highlight-tags-overlap.md).
      Milestone 19 of the element inspection plan built its answer on
      2026-12-09 and deleted the item.
    - `tests/helpers/design_label_places.ts:118` and `:161`: "otherwise than
      the design calls say".
    - Commit `e974f7b0f` of 2026-12-04 wrote the comments that now stand at
      `design_layers.ts:139` and `:211` and at `design_label_places.ts:27`.
      Commit `e82e9a1de` of the same day wrote `design_label_places.ts:118`
      and `:161`.
  - What the five design calls say, so that a branch can reword each
    comment without the plan:
    - `design_layers.ts:139`: while a frame's element details load, the
      head of the Layers tree shows the line `Loading element details…` as
      a polite status, in the place of the unavailable line. The line reads
      as the product's other loading lines read, such as `Loading props…`.
      The section "Head" of `docs/protocol/mokly-viewer-layers.md` states
      it.
    - `design_layers.ts:211`: while element details load, the tree lists the
      component rows alone, with no element row and no slot row. The section
      "Frames Without Element Details" of
      `docs/protocol/mokly-viewer-layers.md` states it. A selection marks
      its own row, as the section "Open Rows" of the same page states. The
      Selection section shows the same loading line as a plain note
      directly below its head, in every state of the section, and above the
      hint while nothing is selected. The section "Selection" of
      `docs/protocol/mokly-component-inspector-design.md` states it.
    - `design_label_places.ts:27`: a highlight label is 19px high, and its
      place is 22px above the top edge of its instance's first box, at the
      box's left edge. A label moves 3px below the boxes of its instance
      when its place above overlaps a box of another highlighted instance of
      the same frame. The name tag of a selection takes the place of the
      selected instance's label. Cal chose these rules on 2026-12-04. The
      section "Frames Filter And Highlighting" of
      `docs/protocol/mokly-component-workspace-design.md` states them.
    - `design_label_places.ts:118`: each stage frame of the nested states
      draws the labels of that rule, and no other label, each at its place
      above or below its box.
    - `design_label_places.ts:161`: each view of the nested states draws its
      stage with the highlight on, and the phone documents of
      `design/canvas/layers/default/highlight-nested-closed` draw no Inspect
      sheet. The section "Artboards" of
      `docs/protocol/mokly-component-inspector-mockups.md` states the closed
      state.
  - The other 26 citations, by what they cite:
    - User decision 82 B: `packages/viewer/tests/affected_comparison.test.ts:2`
      and `tests/browser/affected_comparison_cases.ts:2`. The section
      "Comparison Availability" of
      `docs/protocol/mokly-component-workspace-design.md` states the rule.
    - User decision 103 C: `packages/viewer/tests/affected_comparison.test.ts:4`,
      `tests/helpers/branch_point_sources.ts:26`,
      `crates/mokly-compare/src/_tests_/projection/affected_detail_tests.rs:1`,
      and `crates/mokly-compare/tests/branch_point_cases_tests.rs:201`.
    - Decision D1: `packages/viewer/tests/detail_reasons.test.ts:104`,
      `packages/viewer/tests/details_reasons_presentation.test.tsx:4`, and
      `tests/browser/details_reasons.spec.ts:3`. The section "Comparison
      Details" of `docs/protocol/mokly-component-workspace-design.md`
      states the rule.
    - Decision 16: `tests/browser/comparison_sibling_variants.spec.ts:113`.
      The section "Changes Tab" of `docs/protocol/mokly-changes-controls.md`
      states the rule.
    - Decision 19: `tests/browser/component_controls_cases.ts:177`.
    - Decision 20: `tests/browser/details_implementation.spec.ts:64` and
      `tests/browser/branch_point_destinations.ts:6-7`, where the citation
      wraps over two lines.
    - Decision 6 of the shell views plan:
      `tests/browser/design_highlight.spec.ts:2`.
    - Decision 38: `tests/browser/design_links_cases.ts:73`,
      `tests/browser/design_portable_cases.ts:128`, and
      `docs/mockups/src/_tests_/responsive.spec.ts:66`.
      `docs/protocol/mokly-shell-design-focus.md:18` states it.
    - Decision 4 of the cloud theme:
      `docs/mockups/src/_tests_/shared-ui-theme.test.ts:137`.
      `docs/protocol/cloud/site-design.md:90` and
      `docs/protocol/cloud/shared-controls.md:110` state it.
    - Decision 96: `crates/mokly-render/tests/integration/containment_tests.rs:1`.
    - Decision 110: `tests/rust/registry_fixture.rs:1`.
    - Finding 2 of a review: `tests/static_base_secrets.test.ts:91`.
    - Milestones: `docs/mockups/src/_tests_/folio-inventory.ts:45-48`, 11C,
      11F, and 11D; `docs/mockups/src/_tests_/owners/viewer-panels.ts:143`
      and `docs/mockups/src/_tests_/owners/viewer-stage.ts:4`, 13;
      `docs/mockups/src/_tests_/product-families.ts:7`, 11D; and
      `packages/app/src/_tests_/harness.ts:18`, "the Milestone 1 review".
    - The `docs/mockups` and `packages/app` files are under AGPL paths.
  - So 31 citations stand in 27 files. Two borderline cases have no number:
    - `packages/app/src/_tests_/setup-mobile.spec.ts:8`: "The setup screens
      this plan added". It points at a plan that is gone, so this item
      covers it too.
    - `packages/app/src/_tests_/build-clock.ts:17-18`: it names the open
      item `plans/follow-ups/build-poll-three-second-boundary-untested.md`
      by its path. This item does not cover it, because it names a live
      file, not a plan decision. The branch that fixes that item updates
      the comment.
  - To repeat the search, run this command from the repository root. It
    joins each comment block into one line, so that it finds a citation that
    wraps, and it prints each file with what the comment cites:

    ```sh
    git ls-files -- 'tests/**' 'packages/*/tests/**' 'crates/**/tests/**' \
        '**/_tests_/**' ':!**/fixtures/**' ':!**/*.snap' ':!**/*.json' |
      xargs perl -0777 -ne '$t = $_;
        $t =~ s/\n[ \t]*(?:\*(?!\/)|\/\/[\/!]?)[ \t]*/ /g;
        while ($t =~ /((?:user )?decision|finding|item|milestone|design call)s?\s+(D?\d+[A-Z]?\b|of \d{4}|say\b)/gi) {
          print "$ARGV: $1 $2\n" }'
    ```

    On 2026-12-08 its 36 lines named each of the 31 citations of this item,
    some comments on more than one line, and one milestone in the string
    literal at
    `docs/mockups/src/_tests_/design-site-parity.test.ts:29`, which is no
    comment.
- **Problem:** 31 comments in 27 test files cite a plan decision, a design
  call, a review finding, or a milestone instead of a current fact or a
  protocol doc. Most of the cited plans are gone, and
  [`plans/element-inspection.md`](https://github.com/mokly-ai/mokly/blob/16a65a2f05c3aad26079bd3b34c82ca0e50ae911/plans/element-inspection.md) goes when its pull request merges.
- **Impact if no action:** A reader of these tests cannot find the rule that
  a comment names. Each new test that copies the pattern adds another
  reference that breaks when its plan goes.
- **Root question:** How does each test comment tell a reader which rule the
  test checks, also after the plan that chose the rule is gone?
- **Options:**
  - **A.** Change nothing. The comments keep pointing at plans that are
    gone or will go. Effort: Small.
  - **B.** Reword each comment as a current fact about what the test checks,
    with no decision, item, finding, or milestone number. The reader then
    learns what the test checks, but not where the requirement lives, so a
    change of the requirement can leave the comment behind. Effort: Medium.
  - **C.** Do B, and link the protocol section that holds the rule wherever
    one exists: the sections that **Background** names for the five design
    check comments, decisions D1, 82 B, and 16, decision 38, and decision 4.
    A comment whose rule no protocol doc states keeps the current fact of
    B. A renamed section can still leave a link stale, because the Markdown
    link test does not read code comments. Effort: Medium.
  - **D.** Add a lint that rejects a decision, item, finding, or milestone
    number and the words "design call" in the comments of test files. It
    stops new cases. It is a new check, so the user must approve it. It
    needs B or C for the comments of today. Effort: Medium.
- **Left out:**
  - A permalink to the plan at its last commit in each comment. It keeps
    the decision number in the comment, which the `documentation` skill
    rules out.
  - A new protocol section for each rule that has none, such as decisions
    19, 20, 96, and 110. A new requirement needs the user, and a comment
    only needs to say what its test checks.
- **Wider fix:** D, a detection fix, and it needs the user. The rule of the
  `documentation` skill was in force when the comments of 2026-12-04 broke
  it, so the rule alone did not stop new cases. No structural fix exists
  for free text.
- **Previous examples:** Commit `bbcc95691` of 2026-11-01, pull request
  #258, "docs: remove implementation plan references from READMEs", removed
  the same kind of reference from the README files.
- **Related:**
  - `plans/follow-ups/design-helpers-copy-html-reads.md`: the same files.
    Its option C changes the reads of `tests/helpers/design_layers.ts` and
    `tests/helpers/design_label_places.ts`, and C here rewords five comments
    of the same files. The changes touch other lines and do not conflict.
    One branch can do both.
  - `plans/follow-ups/harness-comment-names-wrong-literal.md`: options that
    conflict, on `packages/app/src/_tests_/harness.ts:18`. Its recommended D
    writes "the Billing plan's Milestone 1 review" into the comment, which C
    here rules out. Its option E drops the clause and agrees with C here.
    The user decides that item, so its comment waits for that answer.
  - `plans/follow-ups/settings-skip-link-outside-open-modal.md`: the same
    lines. Its location names the link rule of
    `docs/mockups/src/_tests_/responsive.spec.ts:61-76`, which holds the
    comment at `:66` that cites decision 38. Its option A changes
    the link check of the same block, so the branch that comes second
    rewords the comment on the code of the other.
  - `plans/follow-ups/row-link-press-sweep.md`: the same range. Its options
    B and C add steps to the responsive sweep at
    `docs/mockups/src/_tests_/responsive.spec.ts:44-96`, which holds the
    comment at `:66`. The branch that comes second keeps the comment true
    for the steps of the other.
  - `plans/follow-ups/saved-view-test-terms.md`: the same file and the same
    kind of fix. It rewords comments of
    `tests/browser/details_implementation.spec.ts` at `:2` and `:89`, and C
    here rewords `:64`. Its option B, a check that rejects a term in test
    titles, matches D here, so one approval can cover both checks.
  - `plans/follow-ups/affected-link-axis-tests.md`: the same files and the
    same facts. Its option B gives the Affected links of
    `tests/browser/branch_point_destinations.ts` and
    `packages/viewer/tests/affected_comparison.test.ts` independent
    viewport and scheme expectations in one shared helper. The comments of
    those files at `:6-7` and `:2-4` cite decisions 20, 82 B, and 103 C,
    and the comment at `:6-7` says which viewport column an Affected link
    shows. The branch that comes second rewords those comments for the
    tests of the other.
- **Recommendation:** C. A current fact and a link to the rule keep each
  comment true after its plan is gone, and **Background** holds the facts
  of the five design calls for the branch that applies it. D best protects
  the codebase, because it stops new cases, but it needs the user.
- **Action:** fix after merge, apply C, because the comments are in 27 test
  files outside the diff of the branch that found them, and none changes
  behaviour. The comment at `packages/app/src/_tests_/harness.ts:18` waits
  for the answer of `plans/follow-ups/harness-comment-names-wrong-literal.md`.
