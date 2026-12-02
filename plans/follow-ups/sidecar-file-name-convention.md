# Sidecar file names contradict the written naming rule

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from finding 11 of the review of the branch
  `calummoore/conductive-captures-at-full-cpu-75ve` and its check. The branch
  applied the direct fix: it named its new sidecar module `heap_growth.ts`, as
  the written rule says.
- **Location:** `AGENTS.md:182-185`, `packages/mokly/src/sidecar/`,
  `eslint.config.js:196-204`, `packages/frame/README.md:142`, and
  `packages/model/README.md:84`.
- **Reason:** Each wider fix changes a repository rule in force or widens a
  lint, and only the user can approve either.

- **Terms:**
  - **kebab-case:** a file name whose words are joined by hyphens, such as
    `parent-input.ts`.
  - **snake_case:** a file name whose words are joined by underscores, such as
    `html_input.ts`.
- **Background:**
  - `AGENTS.md` says that files under `packages/ui` use kebab-case names, and
    that the other packages keep snake_case. The `mokly/kebab-case-file-names`
    lint checks the rule only for `packages/ui`, at `eslint.config.js:196-204`.
    No lint checks the snake_case part.
  - At the commit that deleted `heap_growth.ts`, on 2026-12-02,
    `packages/mokly/src/sidecar` holds 142 module files. 121 of their names
    have more than one word. 120 of these names use hyphens, and the only
    snake_case name is `html_input.ts`. When commit `e4c6d2c85` wrote the
    rule, 60 of the 80 sidecar modules already used hyphens, and none used
    underscores.
  - `packages/viewer/scripts/clean-dist.mjs` and three
    `packages/frame/scripts/probe-*` files also use hyphens.
  - The branch above first named its new module `heap-growth.ts`, after the
    folder. Its review asked for the written rule, so the module became
    `heap_growth.ts`, the second snake_case name in the folder. A later change
    deleted `heap_growth.ts`, so `html_input.ts` is again the only snake_case
    module.
- **Problem:** The written rule and the sidecar folder disagree, and no check
  tells an author which one wins.
- **Impact if no action:** Each new sidecar module follows either the folder or
  the rule, so the folder keeps two conventions, and reviews keep raising the
  same question.
- **Root question:** Which file-name convention applies in
  `packages/mokly/src/sidecar`, so that its modules, the written rule, and a
  check agree?
- **Options:**
  - **A.** Keep the written rule. New sidecar modules use snake_case, and the
    existing names stay. Effort: Small.
  - **B.** Record kebab-case for `packages/mokly/src/sidecar` in `AGENTS.md`,
    and state the rule in `packages/mokly/README.md`, as
    `packages/frame/README.md:142` and `packages/model/README.md:84` state
    theirs. Correct their words "every package except `@mokly/ui`". Rename
    `html_input.ts` to `html-input.ts`, with its 11 import lines: 6 in
    `packages/mokly/src/sidecar` and 5 under `tests/`. Effort: Small.
  - **C.** B, and apply the existing `mokly/kebab-case-file-names` lint to
    `packages/mokly/src/sidecar/**` in `eslint.config.js`, with accepted and
    rejected paths for that folder in `tests/ui_file_names_lint.test.ts`.
    Effort: Small.
  - **D.** Keep the written rule, rename the 120 hyphenated sidecar modules to
    snake_case, and add a snake_case file-name lint for package sources
    outside `packages/ui`. At the commit that deleted `heap_growth.ts`, this
    changes about 900 lines that name these module files, in about 240 files,
    78 other follow-up items among them. Effort: Medium.
- **Left out:** Putting new helpers in `sidecar.ts` to avoid new file names,
  because that module starts the request loop when it is imported, so a unit
  test could not import a helper.
- **Wider fix:** C. No structural fix stops an author from typing a wrong
  name, so the lint is the detection fix, and it then checks every name in
  the folder.
- **Previous examples:** `e4c6d2c85` introduced the kebab-case rule for
  `packages/ui` and wrote the sentence for the other packages.
- **Recommendation:** C. It makes the rule match the convention that 120 of
  the 121 names already use, and the lint catches the next mismatch.
- **Action:** ask the user, because C changes a repository rule in force and
  widens a lint.
