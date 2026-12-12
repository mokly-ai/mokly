# App spec lacks the Navigation API type

- **Severity:** Low. **Effort:** Small. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-12-03, from the branch `calummoore/adding-agents-panel-plan-brrd`, found while Milestone 25 of the agents panel ran `tsc` on `packages/app`.
- **Location:** `packages/app/src/_tests_/write-in-progress.spec.ts:147`.
- **Reason:** The file is the same as on `origin/main`, so the agents panel branch does not cause or own the problem.

- **Terms:**
  - **Navigation API:** the browser's `navigation` global, with its `navigate` event. Chromium supports it, and newer TypeScript `lib.dom` versions declare it.
- **Background:** The Playwright spec `write-in-progress.spec.ts` records a cross-origin trip with `navigation.addEventListener("navigate", ...)` inside `page.evaluate`. The Milestone 25 session ran `tsc` on `packages/app` and got two errors at line 147: "Cannot find name 'navigation'". It did not check whether CI typechecks this spec.
- **Problem:** The TypeScript setup that `tsc` used for `packages/app` has no declaration of the `navigation` global, so a plain `tsc` run on the package fails.
- **Impact if no action:** A typecheck of the app package reports errors that no change on a branch caused, which hides real errors.
- **Root question:** How does the app's spec code get a type for the Navigation API?
- **Options:**
  - **A.** Read the global through `window` with a narrow local type in the spec, such as a small interface for `addEventListener("navigate", ...)`. Effort: Small.
  - **B.** Raise the `lib` setting of the app's test `tsconfig` to a version that declares the Navigation API, if the pinned TypeScript has it. Effort: Small.
- **Left out:** A cast to `any`, because the `typescript` skill rejects it.
- **Wider fix:** B, if the pinned TypeScript declares it, because every spec then gets the type.
- **Previous examples:** None found.
- **Recommendation:** B, after a check of the pinned TypeScript version, and A if it does not declare the API.
- **Action:** fix after merge, apply B, because the file is outside the scope of the agents panel branch.
