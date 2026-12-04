# Mockup child drawings can match their parent

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-04, from the review of branch `calummoore/agents-panel-m37-clip-popover-and-branch-5o20`, finding 302 (its wider fix, blocked).
- **Location:** `docs/mockups/src/_tests_/product.test.ts:116-137`, `docs/mockups/src/_tests_/product-situations.ts:47-76`, `docs/mockups/src/_tests_/catalogue-variants.ts:23-27`.
- **Reason:** Both options add a test that catches a whole class of defect, and the shared `testing` skill ("a test for the class needs the user's approval") and the "Blocked options" of the shared `decisions-and-findings` skill leave each such test to the user.
- **Category:** Test.

- **Terms:**
  - **Child drawing:** A state or a variant of a cloud mockup screen under `docs/mockups`. The built catalogue index gives each one a `variantOf`, the path of its parent, which `variantParent` in `docs/mockups/src/_tests_/catalogue-variants.ts` reads. For example, the parent of `product/viewer/standalone/agent/draft/attach` is `product/viewer/standalone/agent/draft`. The product catalogue has 182 such pairs. Each child exists to show something that its parent does not.
  - **`repeatedStates`:** The list in `docs/mockups/src/_tests_/product-situations.ts` of the four child drawings that may repeat their parent, each with its reason. It names the `empty` state of `product/account/install-app` and the `empty`, `loading` and `error` states of `product/recovery/not-found`. Its type takes only the standard states (`empty`, `loading`, `error`).
  - **Built catalogue:** `npm run mockups:build` writes it to `mokly-static/` at the repository root, and the tests read each drawing from there (`docs/mockups/src/_tests_/catalogue-paths.ts`).
- **Background:**
  - The test "a state child that repeats its canonical drawing says why" in `docs/mockups/src/_tests_/product.test.ts` reads each child of `repeatedStates` and its parent from the built catalogue, in the desktop light document only, from `<main` to the end of the file. It blanks the `data-mkc-screen` values and the `href` of each catalogue link, then checks that both are equal and that the reason is longer than 20 characters.
  - No test checks the other way: that a child drawing that `repeatedStates` does not name differs from its parent.
  - The Agent tab's draft composer and the New branch dialog got child drawings on 2026-12-04 for the attach clip's "Coming soon" popover. A review removed the popover from both in memory, and every test still passed, because each drawing then matched its parent. The same branch added `docs/mockups/src/_tests_/agent-attach.test.ts`, which now catches that case for the attach clip only.
- **Problem:** A child drawing can lose the one thing that it exists to show and still pass every test. A read-only probe of the build of 2026-12-04 found only the four declared repeats equal to their parents, and both attach drawings equal to their parents once the popover was gone.
- **Impact if no action:** A broken child drawing reaches the catalogue unnoticed, and the design review reads two copies of the same screen.
- **Root question:** How can the tests catch a child drawing that no longer shows what it exists to show?
- **Options:**
  - **A.** Add the complement of the existing test to `docs/mockups/src/_tests_/product.test.ts`. For each product child drawing, with `variantOf` as its parent, that `repeatedStates` does not name, compare it with its parent in both viewports, from `<main` to the end of the file. Fail when both viewports are equal. Blank the `data-mkc-screen` values, and the values of both `href` and `data-mokly-link` on catalogue links. Without the `data-mokly-link` blanking, an attach drawing without its popover still differs from its parent, because its clip links to another drawing, so the test misses the defect. A probe with this rule gave no false failure. A parent rule of "the path without its last segment" gives false failures on `product/viewer/standalone/account`, `.../latest` and `.../agent/closed`, which are screens, not children. A strict `<main>…</main>` slice gives 17 false failures. To declare a non-state child that may repeat its parent, widen the type of `repeatedStates`. It catches only a child that becomes equal to its parent, not a wrong text. Effort: Medium.
  - **B.** Let each child drawing declare what it adds, as a selector or a text in its entry or situation, and add a test that finds that part in the child and not in its parent. It also catches a wrong or missing text, which A cannot. Each of the 182 children needs its declaration, and each new child needs one. Effort: Large.
- **Left out:** Change nothing: the focused tests, such as `agent-attach.test.ts`, cover only the drawings that someone thought to test. A screenshot baseline of each child finds the same defect as A, but it needs a baseline to refresh after each design change.
- **Wider fix:** A. It catches each child drawing that becomes equal to its parent, on any screen, for one test.
- **Previous examples:** None found.
- **Recommendation:** A. It costs one test over a build that the suite already reads, while B needs a declaration for each of 182 children.
- **Action:** ask the user, because both options add a test for a whole class of defect, which the shared `testing` skill leaves to the user.
