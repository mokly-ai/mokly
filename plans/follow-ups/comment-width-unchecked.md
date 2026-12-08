# Nothing checks the width of code comments

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-08, from branch `calummoore/zoom-on-keypad-rjji`, the wider fix of a review finding about a long comment line that the branch had added to `packages/viewer/src/shell/canvas_stage.tsx`.
- **Location:** `eslint.config.js` (the root ESLint configuration that `npm run lint` reads in the Repository suite of `cargo xtask check`); `package.json` (a new dev dependency under option B); `packages/app/playwright.config.ts:41`; `packages/viewer/src/shell/changed_steps.ts:3`; `packages/viewer/src/shell/story_rows.tsx:4`; `packages/mokly/src/sidecar/physical-inputs.ts:12`; `packages/ui/src/compare-modes/compare-modes.tsx:102`.
- **Reason:** The fix adds a lint, and the repository rules say that a new lint needs the user's approval.

- **Terms:**
  - **Comment width:** the length of a line of a code comment. The hand-written comments of the repository wrap at about 80 columns.
  - **Prettier:** the formatter of the repository. It wraps code, but it never wraps the text of a comment.
- **Background:** Prettier formats every TypeScript and JavaScript file in the Repository suite, through `npm run format:check`. It keeps each comment line as the author wrote it. So when an edit adds a clause to a comment, the line can grow past the wrap of its block, and only a reviewer notices. Reviews keep finding these lines: on 2026-12-08 a review of `calummoore/zoom-on-keypad-rjji` found a comment line of over 110 characters in `packages/viewer/src/shell/canvas_stage.tsx` (fixed there), and `plans/follow-ups/playwright-config-comment-unwrapped.md` records a 135-character line at `packages/app/playwright.config.ts:41`. The repository runs ESLint 10. ESLint deprecated its core `max-len` rule in 8.53 and keeps it only until 11.0.0; the maintained rule is `@stylistic/max-len` of `@stylistic/eslint-plugin`, which the repository does not install.
- **Problem:** On 2026-12-08, `packages/*/src` held 99 comment lines of 90 characters or more, in 84 files, and 15 of them passed 100 characters. Across every file that ESLint lints, which also covers `tests/`, `scripts/`, `apps/`, `docs/mockups/` and `examples/`, 37 comment lines in 33 files passed 100 characters. 5 of the 8 lines over 100 characters in `packages/*/src` are relative Markdown links, such as `../../../../docs/protocol/…` in `changed_steps.ts:3` and `story_rows.tsx:4`. Nothing in the gate fails on any of them.
- **Impact if no action:** Each review round can find another long comment line, and each one costs a finding, a check, and a fix.
- **Root question:** Should the gate keep code comments at the width of their block?
- **Options:**
  - **A.** Change nothing, and let reviews find long lines one at a time. Effort: Small.
  - **B.** Add `@stylistic/eslint-plugin` as a dev dependency and enable `@stylistic/max-len` for comments only: `comments: 100`, `code` set high enough that no code line fails, `ignoreUrls`, `ignoreStrings`, `ignoreTemplateLiterals`, `ignoreRegExpLiterals`, and an `ignorePattern` for a comment line that holds one relative Markdown link. Rewrap the 37 existing lines over 100 characters in the same change. Effort: Medium.
  - **C.** Add a check in `scripts/verification/` that scans only the comment lines of changed files, as the JavaScript and TypeScript file-length ratchet of `scripts/verification/repository-ratchets.mjs` does for file length, so old lines stay until someone edits their file. It needs no new dependency. Effort: Medium.
- **Left out:** A formatter that wraps comments. Prettier has no option for it, and a plugin that rewraps comment text can break tables and lists in comments.
- **Wider fix:** B. The lint stops the class in every file at once.
- **Previous examples:** `plans/follow-ups/playwright-config-comment-unwrapped.md` (a 135-character line); the review of `calummoore/zoom-on-keypad-rjji` on 2026-12-08 (a line of over 110 characters).
- **Related:**
  - `plans/follow-ups/playwright-config-comment-unwrapped.md`: one instance of this class. B fixes it.
  - `plans/follow-ups/prettier-does-not-wrap-prose.md`: the same class in Markdown prose. Its formatter rule does not reach code comments.
- **Recommendation:** B. A lint at the gate ends this review finding for good, and 37 lines is a small one-time rewrap.
- **Action:** ask the user, because the fix adds a new lint and a dev dependency, which the repository rules reserve for the user.
