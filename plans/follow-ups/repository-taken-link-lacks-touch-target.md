# Repository-taken link lacks a phone target

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-09, from branch `calummoore/agents-panel-m47-open-pull-request-xn9g`, the check of review finding 3.
- **Location:** `docs/mockups/src/screens/product/account/cli-form-screen.tsx:111`, and the application screen that draws the same refusal, `packages/app/src/screens/account/existing-project.tsx`.
- **Reason:** The drawing is on `origin/main`, and the review of the Open pull request drawings does not change it.

- **Terms:**
  - **Repository-taken refusal:** the line "This repository already has a project." that the choose-repository step shows when the picked repository already has a project, followed by the inline link "Open it".
  - **`rowMin`:** the 44px minimum height that `docs/protocol/cloud/design-tokens.md` gives a row and an inline link on a touch screen, the touch target floor.
- **Background:** The account setup asks the reader to choose a repository. When the repository already has a project, the refusal line names the fact, and its inline link "Open it" opens that project. This is the one case that the link exception of the Write failure rule in `folio-chrome.md` names today.
- **Problem:** The drawing gives the inline link "Open it" the size of its text only. On a 390px phone drawing it is about one text line high, under the 44px floor of `rowMin`.
- **Impact if no action:** A reader on a phone hits a small target, and the drawing teaches the same small target to each new inline link, such as the sign-in link of the Agent tab.
- **Root question:** How does an inline link in a refusal line reach the touch target floor on a phone?
- **Options:**
  - **A.** Give this one link a 44px hit area on a touch screen, with padding that does not move the text, in the drawing and the app. Effort: Small.
  - **B.** Add a shared inline-link class to the Folio stylesheets with the 44px hit area on a touch screen, and use it in each refusal line that offers a link. Effort: Small.
- **Left out:** A button in place of the link, because the link exception of `folio-chrome.md` asks for a link in the message.
- **Wider fix:** B, because each later refusal line with a link then gets the target from one rule.
- **Previous examples:** None found.
- **Recommendation:** B. One class keeps every inline link of a refusal at the floor.
- **Action:** fix after merge, apply B, because the drawing and the app are on `origin/main` and this branch draws only the Agent tab.
