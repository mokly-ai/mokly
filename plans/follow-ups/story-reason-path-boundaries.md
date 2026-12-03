# Diagnostic path rewrites misread where paths end

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Small. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 305 and its check. The check added option D and three new problems: a `)` that cuts a Vite diagnostic path, a joined absolute path that leaks, and a lost trailing separator.
- **Location:** `packages/mokly/src/sidecar/story-reason.ts:12-23`, the path patterns, with `pathCharacter` at line 20, `:75-97`, the `nameLocation` and `namePath` functions, `:171-189`, the `pathMatcher` function, `:191-208`, the `logicalPath` function, `packages/mokly/src/sidecar/vite-errors.ts:144-162`, the `viteDetail` function, with its path pattern at line 155, `tests/sidecar_storybook_failures.test.ts:111`, the test "story reasons remove absolute paths and retain their delimiters", `tests/sidecar_vite_css_diagnostics.test.ts`, `docs/protocol/mokly-storybook-failures.md`, section "The Reason", and `docs/protocol/mokly-vite-adapter.md`, section "Module Graph".
- **Reason:** Only a path with a bracket, a parenthesis, a joined absolute path, or a trailing separator meets the bug, and the fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Failure reason:** the error text that Mokly puts in a failed story
    document and in its `story-render-failed` build warning.
  - **Vite diagnostic:** the message of a Vite transform or resolution
    failure, which `viteDetail` rewrites.
  - **Known root:** the side's source root, a selected dependency root, the
    home folder, or the temporary folder. A path that starts with one of
    them gets a short name.
  - **Logical name:** the name of a file relative to its source root or its
    dependency root, such as `src/a.ts` or `node_modules/pkg/index.js`.
- **Background:**
  - The section "The Reason" of `docs/protocol/mokly-storybook-failures.md`
    says that the reason holds no absolute path. A path inside the source
    root reads relative to it. A path inside a selected dependency root reads
    as its logical name. Each other absolute path or `file:` URL becomes `…`.
  - The same section says that Mokly changes each path of the original reason
    once. Its decision gives the reason: one failure gives the same reason on
    both sides of Changes and on every machine.
  - The section "Module Graph" of `docs/protocol/mokly-vite-adapter.md` says
    that no Vite diagnostic or `diagnostic` event shows an absolute path or a
    virtual module.
  - `storyReason` reads a path up to a character outside `pathCharacter`, at
    `story-reason.ts:20`. That set leaves out white space, quotes, `<`, `>`,
    `[`, `]`, `«`, `»`, `)`, `,`, and `;`. So a bracket ends a path there.
  - `viteDetail` reads a path with the pattern at `vite-errors.ts:155`. It
    leaves out white space, quotes, `<`, `>`, `)`, `,`, and `;`. So `)` ends a
    path there, but brackets do not.
  - Both patterns accept `:`, `=`, and `|` inside a path.
  - App routers use folder names with brackets and parentheses, such as
    `[slug]`, `[[...slug]]`, and `(marketing)`.
- **Problem:**
  - Brackets: a probe of the built `storyReason` turned
    `Failed in {root}/src/[slug]/page.ts` into `Failed in src[slug]…`. The
    rewrite reads `{root}/src/` as one path, keeps `[slug]`, and reads
    `/page.ts` as a new path outside every known root.
    `{root}/app/[[...slug]]/page.tsx` gave `app[[...slug]]…`.
  - Parentheses: `{root}/app/(marketing)/page.tsx` gave `app/(marketing)…`
    in the reason. In a Vite diagnostic, `{root}/app/(marketing)/page.tsx:3:7`
    reads `app/(marketing)page.tsx:3:7`.
  - Joined paths: both rules read past `:`, `=`, and `|`, so a path under a
    known root also takes in an absolute path joined after it. The reason
    `Search path {root}/src/lib:/home/user/.cache/tool/x.json` kept the full
    home path. That breaks both protocol rules above.
  - Trailing separator: a path that ends in a separator loses it, so
    `Directory {root}/src/ is missing` reads `Directory src is missing`.
  - The protocol requires `src/[slug]/page.ts` for the first case, because
    the path is inside the source root.
- **Screenshot:** None, because no story in the repository fails with a
  bracketed path in its reason, and the probe ran in memory. A picture would
  box the Reason text of a failed story view that shows `src[slug]…`.
- **Impact if no action:** The warning and the published error document lose
  the file name that the author needs. A joined path can put a home folder
  path into a published document.
- **Root question:** Where does a path in a failure reason or a Vite
  diagnostic end, so that Mokly rewrites all of the path and nothing after
  it?
- **Options:**
  - **A.** Read brackets inside a filesystem path as part of the path. Keep
    enclosing punctuation outside the path, and add the bracketed directory
    to the existing failure test. A leaves the parentheses, the joined paths,
    and the trailing separator. Effort: Small.
  - **B.** Use the shared diagnostic path tokenizer of option B of
    [sidecar-diagnostic-text-conversion.md](./sidecar-diagnostic-text-conversion.md).
    Keep the replacement rules of each caller, and add this case as a
    regression. Effort: Medium.
  - **C.** Match the files of the bundle by their exact names first: the
    plain path, the real path, and the `file:` URL of each module of the
    generation, longest first. Then use the scanner with the rule of A.
    Effort: Medium.
  - **D.** Give `storyReason` and `viteDetail` one path-end rule:
    - A bracket or parenthesis pair that opens inside a path is part of the
      path, nested pairs included.
    - An unpartnered `]` or `)` ends the path.
    - `:`, `=`, or `|` followed by the start of an absolute path ends the
      path.
    - A trailing separator stays after the rewritten path.
    - Add the bracket, nested, route-group, enclosing, joined-path, and
      trailing-separator cases to `tests/sidecar_storybook_failures.test.ts`
      and `tests/sidecar_vite_css_diagnostics.test.ts`.
    - `detail` in `packages/mokly/src/sidecar/errors.ts` does not change.
    - Effort: Small.
- **Left out:**
  - The path field of the error alone. It misses errors that give the path
    only as text.
  - The longest prefix that exists on disk. The reason then depends on the
    files on the machine, and a missing file has no prefix.
  - A rule that starts no new path after `]` or `)`. It would keep
    `/opt/secret/x.json` in the reason.
  - A protocol change that ends a path at a bracket. It fails the goal.
- **Wider fix:** D. One end rule in both rewriters prevents each confirmed
  path-end case. The finding check of 2026-12-01 named C, but C keeps the
  end rule of A for every path that is not the name of a bundled file. So C
  does not prevent the parenthesis, joined-path, and trailing-separator
  cases.
- **Previous examples:**
  [sidecar-diagnostic-text-conversion.md](./sidecar-diagnostic-text-conversion.md)
  records earlier failures of these rewrites, with quoted paths, ordinary
  URLs, and paths with spaces.
- **Related:**
  - [sidecar-diagnostic-text-conversion.md](./sidecar-diagnostic-text-conversion.md):
    the same code. Its option B moves both rewriters into one tokenizer, and
    that tokenizer must keep the end rule of D. D can merge before or after
    that item.
  - [required-main-read-absolute-path.md](./required-main-read-absolute-path.md):
    its option C uses the same tokenizer, so it gets the end rule of D too.
  - [vite-virtual-module-entry-name.md](./vite-virtual-module-entry-name.md):
    the same code, `viteDetail`. That item changes its label at
    `vite-errors.ts:150-153`, and D changes its path pattern at `:155`. The
    two changes do not conflict.
- **Recommendation:** D. One end rule fixes every confirmed case in both
  rewriters, at Small effort. C alone keeps the defects for the joined paths
  and for the paths that are not names of bundled files.
- **Action:** fix after merge, apply D, because it is a Medium and Rare
  product bug, and the fix costs the same after the merge.
- **Done when:** A failure reason and a Vite diagnostic keep each bracketed,
  parenthesized, and trailing-separator path whole, a joined absolute path
  gets its own rewrite, and the status lines of
  `docs/protocol/mokly-storybook-failures.md` and
  `docs/protocol/mokly-vite-adapter.md` no longer name this item.
