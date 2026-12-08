# Comments name plan milestones and decisions

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-08, from the branch `calummoore/agents-panel-m8-model-gateway-hf2i`, a new problem that the finding check of review finding 1105 found outside the scope, completed by the fresh check of follow-up items of the same day.
- **Location:** Plan pointers: `docs/mockups/src/_tests_/folio-inventory.ts:45-48`, `docs/mockups/src/_tests_/owners/viewer-panels.ts:147`, `docs/mockups/src/_tests_/owners/viewer-stage.ts:4`, `docs/mockups/src/_tests_/product-families.ts:7`, `docs/mockups/src/_tests_/design-site-parity.test.ts:29`, `packages/app/src/_tests_/harness.ts:18`, `packages/viewer/tests/affected_comparison.test.ts:4`, `tests/helpers/branch_point_sources.ts:26`, `tests/browser/affected_comparison_cases.ts:2`, `tests/browser/comparison_sibling_variants.spec.ts:113`, `tests/browser/component_controls_cases.ts:155`, `tests/browser/design_highlight.spec.ts:2`, `tests/browser/details_implementation.spec.ts:64`, `tests/rust/registry_fixture.rs:1`, `crates/mokly-compare/src/_tests_/projection/affected_detail_tests.rs:1`, `crates/mokly-compare/tests/branch_point_cases_tests.rs:201`, `crates/mokly-render/tests/integration/containment_tests.rs:1` and `docs/mockups/src/fixtures/README.md:192`. Decision numbers of protocol pages: `docs/mockups/src/_tests_/responsive.spec.ts:66`, `tests/browser/design_links_cases.ts:73`, `tests/browser/design_portable_cases.ts:109`, `docs/mockups/src/_tests_/shared-ui-theme.test.ts:137`, `docs/mockups/styles/site/buttons.css:3`, `docs/mockups/src/screens/design/site/parts/docs-sample.tsx:2` and `docs/mockups/src/entries/design/site/home.mockup.tsx:18`.
- **Reason:** The comments are already on `origin/main`, and the change that found them touches none of these files.

- **Terms:**
  - **Decision pointer:** a milestone name or a decision number, such as "Milestone 11C", "user decision 103 C" or "decision 38", in a code comment, a test string, a stylesheet comment or a `README.md`.
- **Background:**
  - The `documentation` skill says that a `README.md` or a code comment holds no decision number, decision status, milestone name or branch status. It holds a current fact about the code, or a link to the protocol doc that holds the requirement.
  - A plan is deleted when its work merges, so a pointer to a plan milestone or a plan decision points at a page that no longer exists.
  - Sixteen comments and one test string in the Location name plan milestones, such as Milestones 1, 5, 11C, 11D, 11F and 13, or plan decisions, such as "user decision 103 C", "user decision 82 B", "decision 16 = B" and "Decision 96".
  - `docs/mockups/src/fixtures/README.md:192` says that fixtures were removed "in Milestone 11C".
  - Six comments and one description string name decision numbers that a protocol page records, such as "decision 38" for the focus glow and "decision 4" for the white label. A protocol page can cite such a number next to its requirement, but a comment cannot.
  - `packages/app/src/viewer/panels/switcher.tsx:116` names "Milestone 13J" too, and `plans/follow-ups/reference-search-stops-at-the-cap.md` owns that comment.
- **Problem:** Twenty-four comments and strings and one README line point at plan milestones and decision numbers, in place of a current fact or a link to the protocol doc.
- **Impact if no action:** A reader cannot learn why the code is as it is without the deleted plan, and new code copies the pattern.
- **Root question:** How does each of these places say why the code is as it is, with no pointer into a plan or a decision list?
- **Options:**
  - **A.** Reword each place to a current fact, or to a link to the protocol doc section that holds the requirement, as the `documentation` skill says. For `packages/app/src/_tests_/harness.ts:18`, use the wording that `plans/follow-ups/harness-comment-names-wrong-literal.md` chooses, without its milestone name. Effort: Small.
- **Left out:** A lint that refuses decision pointers in comments, because the `documentation` skill rule is already in force, and the `implementation-review` skill proposes no other wider fix for a class whose rule is in force. Change nothing, because it fails the goal. Only one approach is real, because the fix is a wording change at each place.
- **Wider fix:** None, because the `documentation` skill rule for code comments is already in force.
- **Previous examples:** `bbcc95691 docs: remove implementation plan references from READMEs (#258)`, and the `expect(dead_code)` reasons of the model gateway change, which its review reworded to a current fact.
- **Related:** `plans/follow-ups/harness-comment-names-wrong-literal.md`, the same line `packages/app/src/_tests_/harness.ts:18`: its recommended option D keeps a milestone name, so the two options conflict there, and one branch applies both. `plans/follow-ups/reference-search-stops-at-the-cap.md`, which removes the Milestone 13J comment of `switcher.tsx:116` with its own work.
- **Recommendation:** A. It applies the rule in force at the lowest cost.
- **Action:** fix after merge, apply A, because the places are on `origin/main` outside the files of the change that found them.
