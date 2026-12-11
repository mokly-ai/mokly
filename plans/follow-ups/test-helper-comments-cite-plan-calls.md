# Comments cite plan decisions that get deleted

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch
  `calummoore/element-inspection-layers-mark-check-m32-ie6u`, review round 2:
  a problem that the review listed outside its scope. A search of the test
  code on the same day, and the check of this item, added the other
  comments. On 2026-12-11 the branch
  `calummoore/agents-panel-m22-first-pull-request-into-m898`, review round 2,
  merged its own item `comments-name-plan-milestones.md` on the same work
  into this one. That item came on 2026-12-08 from the branch
  `calummoore/agents-panel-m8-model-gateway-hf2i`: the finding check of
  review finding 1105 found it outside the scope, and the fresh check of
  follow-up items of the same day completed it. On 2026-12-11 review finding
  4011 of the agents panel branch took out of it the four test files that
  commit `90fe4090f` (#791) deleted, and corrected its moved lines and
  counts. The merge brought the places outside test code and the `git grep`
  search. The search of this item then found the comment at
  `docs/mockups/src/_tests_/agent-tab.test.ts:263`. Later on 2026-12-11 the
  same review round reworded that comment to state the rule of
  `docs/protocol/cloud/viewer-chrome-agent.md`, so the item no longer lists
  it.
- **Location:**
  - `tests/helpers/`: `branch_point_sources.ts:26`.
  - `tests/`: `static_base_secrets.test.ts:91`.
  - `tests/browser/`: `affected_comparison_cases.ts:2`,
    `branch_point_destinations.ts:6-7`,
    `comparison_sibling_variants.spec.ts:113`,
    `details_implementation.spec.ts:64`, and `details_reasons.spec.ts:3`.
  - `tests/rust/`: `registry_fixture.rs:1`.
  - `packages/viewer/tests/`: `affected_comparison.test.ts:2-3` and `:4`,
    `detail_reasons.test.ts:127`, and
    `details_reasons_presentation.test.tsx:4`.
  - `crates/mokly-compare/`: `src/_tests_/projection/affected_detail_tests.rs:1`
    and `tests/branch_point_cases_tests.rs:201`.
  - `crates/mokly-render/`: `tests/integration/containment_tests.rs:1`.
  - `docs/mockups/src/_tests_/`: `responsive.spec.ts:66`,
    `shared-ui-theme.test.ts:137`, `folio-inventory.ts:45-48`,
    `owners/viewer-panels.ts:149`, `owners/viewer-stage.ts:4`,
    `product-families.ts:7`, and the test string at
    `design-site-parity.test.ts:29`.
  - `docs/mockups/`, outside the tests: `src/fixtures/README.md:192`,
    `styles/site/buttons.css:3`,
    `src/screens/design/site/parts/docs-sample.tsx:2`, and the description
    string at `src/entries/design/site/home.mockup.tsx:18`.
  - `packages/app/src/_tests_/`: `harness.ts:18` and
    `setup-mobile.spec.ts:8`.
- **Reason:** The places change no behaviour, and the branches that found
  them wrote none of them.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Design call:** a choice that an agent made on its own and recorded in
    a plan under `plans/`, with its date.
  - **Plan decision:** a numbered decision, item, finding, or milestone of a
    plan or a review, such as "Milestone 11C", "user decision 103 C", or
    "decision 38". The pull request that completes a plan deletes the plan,
    so a citation of a plan decision points at a page that no longer exists.
- **Background:**
  - The `documentation` skill says that a `README.md` or a code comment
    holds no decision number, decision status, milestone name, or branch
    status. It states a current fact about the code, or it links the
    protocol doc that holds the requirement. A protocol doc can cite a
    decision number next to a requirement, but a comment cannot.
  - The search on 2026-12-08 found 31 citations in 27 files. Five comments
    in two design check helpers cited the element inspection plan. Commits
    `e974f7b0f` and `e82e9a1de` wrote those comments.
  - On 2026-12-10 Cal decided to remove the Mokly design mockup tests.
    Commit `90fe4090f` (#791) removed them, with those five comments and four
    more browser comments in `tests/browser/component_controls_cases.ts`,
    `tests/browser/design_highlight.spec.ts`,
    `tests/browser/design_links_cases.ts` and
    `tests/browser/design_portable_cases.ts`. No copy of these comments
    survived. The item `design-helpers-copy-html-reads.md` covered the same
    helpers, and it closed when the design tests were removed. The cloud
    mockup tests under `docs/mockups/src/_tests_/` stay, so their places
    stay.
  - The remaining citations, by what they cite:
    - User decision 82 B: `packages/viewer/tests/affected_comparison.test.ts:2-3`
      and `tests/browser/affected_comparison_cases.ts:2`. The section
      "Comparison Availability" of
      `docs/protocol/mokly-component-workspace-design.md` states the rule.
    - User decision 103 C: `packages/viewer/tests/affected_comparison.test.ts:4`,
      `tests/helpers/branch_point_sources.ts:26`,
      `crates/mokly-compare/src/_tests_/projection/affected_detail_tests.rs:1`,
      and `crates/mokly-compare/tests/branch_point_cases_tests.rs:201`. The
      section "Changes Membership" of `docs/protocol/mokly-component-changes.md`
      states the rule: each Affected link names the entry whose views its
      evidence names.
    - Decision D1: `packages/viewer/tests/detail_reasons.test.ts:127`,
      `packages/viewer/tests/details_reasons_presentation.test.tsx:4`, and
      `tests/browser/details_reasons.spec.ts:3`. The section "Comparison
      Details" of `docs/protocol/mokly-component-workspace-design.md`
      states the rule.
    - Decision 16: `tests/browser/comparison_sibling_variants.spec.ts:113`.
      The section "Changes Tab" of `docs/protocol/mokly-changes-controls.md`
      states the rule.
    - Decision 20: `tests/browser/details_implementation.spec.ts:64` and
      `tests/browser/branch_point_destinations.ts:6-7`, where the citation
      wraps over two lines.
    - Decision 38, the focus glow: `docs/mockups/src/_tests_/responsive.spec.ts:66`.
      `docs/protocol/mokly-shell-design-focus.md:20` states it.
    - Decision 4 of the cloud theme, the white label:
      `docs/mockups/src/_tests_/shared-ui-theme.test.ts:137` and
      `docs/mockups/styles/site/buttons.css:3`.
      `docs/protocol/cloud/site-design.md:90` and
      `docs/protocol/cloud/shared-controls.md:110` state it.
    - Decision 10, the HTML sample fence:
      `docs/mockups/src/screens/design/site/parts/docs-sample.tsx:2`. The
      section "HTML Samples" of `docs/protocol/mokly-guides.md` states it.
    - Decision 2, the demo app drawn as static components: the description
      string at `docs/mockups/src/entries/design/site/home.mockup.tsx:18`.
      The section "Boundary" of `docs/protocol/cloud/site.md` states it.
    - Decision 96: `crates/mokly-render/tests/integration/containment_tests.rs:1`.
    - Decision 110: `tests/rust/registry_fixture.rs:1`.
    - Finding 2 of a review: `tests/static_base_secrets.test.ts:91`.
    - Milestones: `docs/mockups/src/_tests_/folio-inventory.ts:45-48`, 11C,
      11F, and 11D; `docs/mockups/src/_tests_/owners/viewer-panels.ts:149`
      and `docs/mockups/src/_tests_/owners/viewer-stage.ts:4`, 13;
      `docs/mockups/src/_tests_/product-families.ts:7`, 11D;
      `packages/app/src/_tests_/harness.ts:18`, "the Milestone 1 review";
      the skip reason of the test string at
      `docs/mockups/src/_tests_/design-site-parity.test.ts:29`, Milestone 5;
      and `docs/mockups/src/fixtures/README.md:192`, which says that the
      comment and approval fixtures were removed "in Milestone 11C".
    - The `docs/mockups` and `packages/app` files are under AGPL paths.
  - Two borderline cases have no number:
    - `packages/app/src/_tests_/setup-mobile.spec.ts:8`: "The setup screens
      this plan added". It points at a plan that is gone, so this item
      covers it too.
    - `packages/app/src/_tests_/build-clock.ts:17-18`: it names the open
      item `plans/follow-ups/build-poll-three-second-boundary-untested.md`
      by its path. This item does not cover it, because it names a live
      file, not a plan decision. The branch that fixes that item updates
      the comment.
  - `packages/app/src/viewer/panels/switcher.tsx:32` names "Milestone 13J"
    too. This item leaves it out, because
    `plans/follow-ups/reference-search-stops-at-the-cap.md` removes that
    comment with its own work.
  - Merges move these lines. Two searches rebuild the list at any commit.
    Each misses places that the other finds, so run both and read the files
    of the **Location** around each hit.
  - The first search reads only test code. Run it from the repository root.
    It joins each comment block into one line, so that it finds a citation
    that wraps, and it prints each file with what the comment cites:

    ```sh
    git ls-files -- 'tests/**' 'packages/*/tests/**' 'crates/**/tests/**' \
        '**/_tests_/**' ':!**/fixtures/**' ':!**/*.snap' ':!**/*.json' |
      xargs perl -0777 -ne '$t = $_;
        $t =~ s/\n[ \t]*(?:\*(?!\/)|\/\/[\/!]?)[ \t]*/ /g;
        while ($t =~ /((?:user )?decision|finding|item|milestone|design call)s?\s+(D?\d+[A-Z]?\b|of \d{4}|say\b)/gi) {
          print "$ARGV: $1 $2\n" }'
    ```

    On 2026-12-08 its 36 lines named each of the 31 citations of that day,
    some comments on more than one line, and the milestone of the test
    string at `docs/mockups/src/_tests_/design-site-parity.test.ts:29`. On
    2026-12-11, after the reword of the comment at `agent-tab.test.ts:263`,
    its 25 lines named each place of the **Location** in test code, except
    `setup-mobile.spec.ts:8`, which has no number. It misses the four places
    outside test code.

  - The second search reads every tracked file outside `plans/` and
    `docs/protocol/`:
    `git grep -n -E "Milestone [0-9]+[A-Z]?\b|[Dd]ecision [0-9]+" -- ':!plans/' ':!docs/protocol/'`.
    On 2026-12-11 its 28 lines printed the places of the **Location** at
    their current lines, `switcher.tsx:32`, and four lines of the operations
    record `docs/ops/publish-smoke.md`, which are not code comments. Leave
    out the last two kinds by hand. It misses a citation that wraps across
    two lines, such as "User decision / 82 B" at
    `packages/viewer/tests/affected_comparison.test.ts:2-3` and "decision /
    20 = A" at `tests/browser/branch_point_destinations.ts:6-7`. It also
    misses a lettered decision, such as "decision D1" at
    `packages/viewer/tests/detail_reasons.test.ts:127`, a finding, such as
    "Finding 2" at `tests/static_base_secrets.test.ts:91`, and
    `setup-mobile.spec.ts:8`.
- **Problem:** The comments, the two strings, and the README line of the
  **Location** cite a plan decision, a design call, a review finding, or a
  milestone instead of a current fact or a protocol doc. Most of the cited
  plans are gone.
- **Impact if no action:** A reader of these places cannot find the rule
  that a comment names. Each new comment that copies the pattern adds
  another reference that breaks when its plan goes, as the comment of
  2026-12-10 of **Previous examples** did.
- **Root question:** How does each comment tell a reader which rule the
  code or the test follows, also after the plan that chose the rule is
  gone?
- **Options:**
  - **A.** Change nothing. The comments keep pointing at plans that are
    gone or will go. Effort: Small.
  - **B.** Reword each place as a current fact about what the code or the
    test does, with no decision, item, finding, or milestone number. The
    reader then learns what the test checks, but not where the requirement
    lives, so a change of the requirement can leave the comment behind.
    Effort: Medium.
  - **C.** Do B, and link the protocol section that holds the rule wherever
    one exists: the sections that **Background** names for decisions D1,
    82 B, 103 C, 16, 38, 4, 10, and 2.
    A comment whose rule no protocol doc states keeps the current fact of
    B. A renamed section can still leave a link stale, because the Markdown
    link test does not read code comments. A change to the stylesheet or to
    a mockup source runs the check that `docs/mockups/README.md` gives,
    such as `npm run mockups:check`. The comment at
    `packages/app/src/_tests_/harness.ts:18` waits for the answer of
    `plans/follow-ups/harness-comment-names-wrong-literal.md`. Effort:
    Medium.
  - **D.** Add a lint that rejects a decision, item, finding, or milestone
    number and the words "design call" in code comments and test strings.
    It stops new cases. It must leave out `plans/`, `docs/protocol/`, and
    the operations records under `docs/ops/`. It is a new check, so the
    user must approve it. It needs B or C for the comments of today.
    Effort: Medium.
- **Left out:**
  - A permalink to the plan at its last commit in each comment. It keeps
    the decision number in the comment, which the `documentation` skill
    rules out.
  - A new protocol section for each rule that has none, such as decisions
    20, 96, and 110. A new requirement needs the user, and a comment
    only needs to say what its test checks.
- **Wider fix:** None, because the rule of the `documentation` skill for
  code comments and READMEs is in force, and the `implementation-review`
  skill proposes no other wider fix for a class whose rule is in force. D
  stays an option for the user, because that rule did not stop the comments
  of 2026-12-04 and of 2026-12-10. No structural fix exists for free text.
- **Previous examples:** Commit `bbcc95691` of 2026-11-01, pull request
  #258, "docs: remove implementation plan references from READMEs", removed
  the same kind of reference from the README files. Commit `e51f2a984` of
  2026-12-08, the fix of the review of the model gateway change, reworded its
  `expect(dead_code)` reasons from "Milestone 11 issues the credential of
  each turn." to the current fact "No production path starts a turn yet."
  Commit `cbb51fd95` of the agents panel branch added a comment at
  `docs/mockups/src/_tests_/agent-tab.test.ts:263` on 2026-12-10 that cited
  review finding 2745, and commit `fc494348d` rewrote it the same day and
  kept the citation. On 2026-12-11 the same branch reworded it to state its
  rule: a draft tab that is the row's only tab draws no ×, as the section
  "The Agent Tab" of `docs/protocol/cloud/viewer-chrome-agent.md` says.
- **Related:**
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
  - `plans/follow-ups/reference-search-stops-at-the-cap.md`: the same
    class. Its work removes the Milestone 13J comment of
    `packages/app/src/viewer/panels/switcher.tsx:32`, so this item leaves
    that comment out.
  - `plans/follow-ups/deleted-path-references-have-no-report.md`: a
    previous case of that item. Until 2026-12-11 the item that merged into
    this one named the four test files that `90fe4090f` deleted.
- **Recommendation:** C. A current fact and a link to the rule keep each
  comment true after its plan is gone. D stops new cases and needs the
  user's approval.
- **Action:** fix after merge, apply C, because none of the places changes
  behaviour, and the branches that found them wrote none of them. The
  comment at `packages/app/src/_tests_/harness.ts:18`
  waits for the answer of
  `plans/follow-ups/harness-comment-names-wrong-literal.md`.
