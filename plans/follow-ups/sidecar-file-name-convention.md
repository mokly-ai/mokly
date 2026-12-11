# Sidecar file names contradict the written naming rule

- **Severity:** Low. **Effort:** Small. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-12-02, from finding 11 of the review of the branch
  `calummoore/conductive-captures-at-full-cpu-75ve` and its check. The branch
  applied the direct fix: it named its new sidecar module `heap_growth.ts`, as
  the written rule says. Pull request #662 merged that branch as commit
  `09dffa72d`, which added this item.
- **Location:**
  - The rule: the last rule of the section `## Repository rules` of
    `AGENTS.md`, `packages/ui/README.md:597-600`,
    `packages/frame/README.md:171`, `packages/model/README.md:95`, and
    `packages/mokly/README.md`, which states no rule yet.
  - The lint: `eslint.config.js:20` and `:194-204`,
    `scripts/eslint/kebab-case-file-names.mjs`, and
    `tests/ui_file_names_lint.test.ts`.
  - The modules: `packages/mokly/src/sidecar/`, and the five test files that
    import its `html_input.ts`: `tests/sidecar_registry.test.ts`,
    `tests/sidecar_registry_index.test.ts`,
    `tests/sidecar_registry_index_bounds.test.ts`,
    `tests/sidecar_registry_index_edge_cases.test.ts`, and
    `tests/sidecar_splice.test.ts`. The files that name its `heap_growth.ts`
    are `packages/mokly/src/sidecar.ts`,
    `packages/mokly/src/sidecar/README.md:21`, and
    `tests/sidecar_heap_growth.test.ts`.
- **Reason:** Each wider fix changes a repository rule in force or widens a
  lint, and only the user can approve either.

- **Terms:**
  - **Sidecar:** the render sidecar, the Node process that the Mokly binary
    starts to run the JavaScript of a catalogue, with its modules in
    `packages/mokly/src/sidecar`.
  - **kebab-case:** a file name whose words are joined by hyphens, such as
    `parent-input.ts`.
  - **snake_case:** a file name whose words are joined by underscores, such as
    `html_input.ts`.
  - **Cloud packages:** the Mokly Cloud packages `packages/app`,
    `packages/desktop`, and `packages/tokens`, which share `packages/` with
    the Mokly packages.
- **Background:**
  - `AGENTS.md` says that files under `packages/ui` use kebab-case names, and
    that the other packages keep snake_case. The `mokly/kebab-case-file-names`
    lint checks the rule only for `packages/ui`, at `eslint.config.js:196-204`.
    No lint checks the snake_case part.
  - On 2026-12-10, a user decision moved each rule for one area out of
    `AGENTS.md`, as the shared `agents-md` skill says. `AGENTS.md` kept the
    snake_case rule, because it covers every package, and it now points to
    `packages/ui/README.md` for the kebab-case rule and its lint sentence.
    The shared `documentation` skill puts a rule for one package, such as
    the sidecar rule of B and C, in the README next to its code.
  - `packages/ui/README.md:597-600` repeats the kebab-case rule.
    `packages/frame/README.md:171` and `packages/model/README.md:95` repeat
    the snake_case rule, "as `AGENTS.md` says for every package except
    `@mokly/ui`". The other package READMEs state no file-name rule.
  - On 2026-12-08, after the second merge of the smaller catalogue JSON
    branch into the branch of #767 that day, `packages/mokly/src/sidecar` holds 250 module files. 229 of their names have more than one word. 227 of
    these names use hyphens, and 2 use snake_case: `heap_growth.ts` and
    `html_input.ts`. At commit `deb0bcc13`, the merge of #667 on 2026-12-02,
    the folder held 143 module files, and 120 of its 122 names with more
    than one word used hyphens. When commit
    `e4c6d2c85`, #243 on 2026-10-29, wrote the rule, 60 of the 80 sidecar
    modules already used hyphens, and none used underscores. On 2026-12-08
    the folder holds 250 module files. 229 of their names have more than one
    word, 227 of these use hyphens, and the same 2 use snake_case.
  - Hyphens also occur outside the sidecar folder.
    `packages/viewer/scripts/clean-dist.mjs` and three
    `packages/frame/scripts/probe-*` files use them. On 2026-12-08, in
    `packages/app/src`, 440 of the 606 JavaScript and TypeScript files use
    them. So do 21 of 50 in `packages/desktop/src`, and 2 of 4 in `packages/tokens/src`, the other
    cloud packages. No file name in these `src` folders uses snake_case, and
    the READMEs of the cloud packages state no file-name rule. The `AGENTS.md`
    words "the other packages" still cover them.
  - The branch above first named its new module `heap-growth.ts`, after the
    folder. Its review asked for the written rule, so the module is now
    `heap_growth.ts`, the second snake_case name in the folder.
- **Problem:** `AGENTS.md` gives snake_case to every package except
  `packages/ui`. In `packages/mokly/src/sidecar`, 227 of the 229 module names
  with more than one word use hyphens on 2026-12-08. No check tells an author which
  convention wins.
- **Impact if no action:** Each new sidecar module follows either the folder or
  the rule, so the folder keeps two conventions, and reviews keep raising the
  same question. Each new snake_case module adds a rename to B, C, and E, as
  `html_input.ts` and `heap_growth.ts` did. Each new hyphenated module adds
  one to D.
- **Root question:** Which file-name convention applies in
  `packages/mokly/src/sidecar`, so that its modules, the written rule, and a
  check agree?
- **Options:**
  - **A.** Keep the written rule. New sidecar modules use snake_case, and the
    existing names stay. Cost: 227 names keep breaking the rule, and no check
    catches the next hyphenated name. Effort: Small.
  - **B.** Change the `AGENTS.md` sentence "The other packages keep
    snake_case" so that it excepts `packages/mokly/src/sidecar`, and state the
    kebab-case rule of that folder in `packages/mokly/README.md`, as
    `packages/frame/README.md:171` and `packages/model/README.md:95` state
    theirs. Correct their words "every package except `@mokly/ui`". Rename
    `html_input.ts` to `html-input.ts`, with its 10 import lines: 5 in
    `packages/mokly/src/sidecar` and 5 under `tests/`. Rename `heap_growth.ts`
    to `heap-growth.ts`, with its import lines in
    `packages/mokly/src/sidecar.ts` and `tests/sidecar_heap_growth.test.ts`
    and its link at `packages/mokly/src/sidecar/README.md:21`. Cost: no check
    catches the next snake_case name. Effort: Small.
  - **C.** B, and apply the existing `mokly/kebab-case-file-names` lint to
    `packages/mokly/src/sidecar/**` in `eslint.config.js`, with accepted and
    rejected paths for that folder in `tests/ui_file_names_lint.test.ts`. The
    lint needs a `root` option for that folder, as `uiPackage` gives one at
    `eslint.config.js:20` and `:202`. C also updates the sentence of
    `packages/ui/README.md` that says the lint checks only that package, and the comment at
    `eslint.config.js:194-195`. Cost: one more lint scope to keep, and only
    the user can approve a wider lint. Effort: Small.
  - **D.** Keep the written rule, and rename the 227 hyphenated sidecar
    modules to snake_case. Add a snake_case file-name lint, a new rule beside
    `scripts/eslint/kebab-case-file-names.mjs`, for the sources of
    `packages/mokly`, `packages/viewer`, `packages/model`, and
    `packages/frame`. The lint leaves out their generated type modules under
    `src/generated`, which take PascalCase names from the Rust types. It also
    leaves out the cloud packages, so the written rule still contradicts
    them. Update the lint sentence of `packages/ui/README.md`, as C does. On 2026-12-08,
    after that merge, 2357 lines in 480 files name the hyphenated modules, and
    212 of these files are other follow-up items. At commit `deb0bcc13` the
    counts were 904 lines, 239 files, and 78 follow-up items, so the work of
    D grows with each new module. Effort: Medium. These commands count the
    lines, the files, and the follow-up items at the commit in `rev`, without
    this item. With `rev=HEAD` they count the head. On 2026-12-10, at the
    head of the smaller catalogue JSON branch, they print 2446 lines, 495
    files and 223 follow-up items:

    ```sh
    rev=HEAD
    names=$(git ls-tree --name-only "$rev" packages/mokly/src/sidecar/ | sed -n 's#.*/\(.*-.*\)\.ts$#\1#p' | paste -sd '|' -)
    pattern="(^|[^a-z0-9_-])($names)\.(ts|js)([^a-z0-9_-]|$)"
    skip=':!plans/follow-ups/sidecar-file-name-convention.md'
    git grep -E "$pattern" "$rev" -- . "$skip" | wc -l
    git grep -l -E "$pattern" "$rev" -- . "$skip" | wc -l
    git grep -l -E "$pattern" "$rev" -- plans/follow-ups "$skip" | wc -l
    ```

  - **E.** Remove the sentence "The other packages keep snake_case" from
    `AGENTS.md`, and let each package README state its own rule. Bound
    each rule by folder and by file kind, as the lint sentence of
    `packages/ui/README.md` bounds the lint of `packages/ui`, and leave out
    `src/generated`.
    - `packages/mokly/README.md` states kebab-case for the modules of
      `packages/mokly/src/sidecar`, and snake_case for the other JavaScript
      and TypeScript files of the package.
    - `packages/viewer/README.md` states snake_case for the JavaScript and
      TypeScript files under `src` and `tests`. Its build script
      `scripts/clean-dist.mjs` stays outside that bound.
    - The frame and model READMEs state snake_case for the JavaScript and
      TypeScript files under `src` and `tests`, without the `AGENTS.md`
      reference. `packages/frame/scripts/probe-*` and the PascalCase modules
      of `packages/model/src/generated` stay outside that bound.
    - Rename `html_input.ts` and `heap_growth.ts` as in B. Apply the lint as
      in C, to `packages/mokly/src/sidecar` only.
    - No written rule then claims snake_case for the cloud packages.
    - Cost: an agent finds the rule of each package other than `packages/ui`
      only in its README, and only the sidecar folder gets a lint. Effort:
      Small.
- **Left out:**
  - Kebab-case for every package, with the lint on each package. It renames
    680 snake_case files in `packages/viewer`, `packages/frame`,
    `packages/model`, and `packages/mokly`, counted on 2026-12-08. At commit
    `deb0bcc13` they were 545, and about 3,000 lines in about 790 files
    named them. The lint would also reject the
    `_tests_` folders of `packages/app/src` and `packages/desktop/src`, and
    the Expo Router files `packages/app/app/_layout.tsx` and
    `packages/app/app/_sitemap.tsx`. It breaks a rule that stays: the names
    of `packages/viewer`, `packages/model`, and `packages/frame` follow their
    snake_case rule, and no fact here questions that rule.
  - Putting new helpers in `sidecar.ts` to avoid new file names. A unit test
    could not import such a helper, because `sidecar.ts` starts the request
    loop when it is imported. `configureHeapGrowth` in `heap_growth.ts` is such a
    helper: `tests/sidecar_heap_growth.test.ts` imports it.
- **Wider fix:** C. No structural fix stops an author from typing a wrong
  name. So the lint is the detection fix, and it checks every name in the
  folder. E applies the same lint.
- **Previous examples:**
  - `cb233fb50`, #408 on 2026-11-20, added `html_input.ts`, the first
    snake_case sidecar module, beside 95 hyphenated ones.
  - From `e4c6d2c85` to 2026-12-08, the hyphenated sidecar modules grew from
    60 to 227, against the written rule. They were 120 at `deb0bcc13`.
  - The branch of #662 first named its new module `heap-growth.ts`, and its
    review asked for `heap_growth.ts`.
- **Related:**
  - [sidecar-heap-growth-startup-untested.md](./sidecar-heap-growth-startup-untested.md):
    the same code. That item adds a startup test for `configureHeapGrowth`
    in `heap_growth.ts`, and B, C, and E of this item rename that module.
    Neither item waits for the other.
  - [heap-growth-gains-missed-template.md](./heap-growth-gains-missed-template.md):
    the same code. Its **Location** names `heap_growth.ts`, which B, C, and E
    of this item rename.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): the same file. Its
    options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md`, and option D here renames the
    sidecar modules that the README names, so the change that lands second
    updates the other's text. Neither item waits for the other.
  - [viewer-readme-passes-300-lines.md](./viewer-readme-passes-300-lines.md):
    the same file. Option E of this item adds a file-name sentence to
    `packages/viewer/README.md`, which that item shortens below 300 lines.
    The branch that lands second keeps the sentence and the length.
- **Recommendation:** C. It makes the rule match the convention that 227 of
  the 229 names already use, and the lint catches the next mismatch.
- **Action:** decide after merge, because C changes the file-name rule of
  `AGENTS.md` and widens a lint, which only the user can approve.
