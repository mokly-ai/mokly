# The sidecar README passes the split limit

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, fix round 1 of its implementation review.
- **Location:** `packages/mokly/src/sidecar/README.md`.
- **Reason:** The README passed the limit on the Storybook branch `calummoore/mokly-storybook-integration` before the story component usage change of the **Added** line, and that branch merged into `main` on 2026-12-03 as `e7631becf` (#664), so the split is outside the scope of that change.

- **Source:** Implementation.
- **Category:** Repository rule.
- **Terms:**
  - **Render sidecar:** the Node process that compiles and renders catalogue
    code for the Rust core. Its source is under `packages/mokly/src/sidecar/`.
  - **Always-on rules:** the agent rules that apply in every repository, in
    the shared skills from `Firna-AI/skills` that `AGENTS.md` names.
- **Background:**
  - `packages/mokly/src/sidecar/README.md` is the area README of the render
    sidecar. Its section "Key Code" gives the entry points of the sidecar
    modules.
  - The section "Key Code" has these subsections:
    - esbuild compilation and reuse.
    - Resolution evidence, package folder and PnP evidence, and reading and
      verifying evidence.
    - Vite compilation and replay, Storybook's Vite setup, and Vite
      stylesheets.
    - Shared rendering and styles.
    - Story component uses.
  - On 2026-11-30 the README had 549 lines on `origin/main` and 1144 lines
    on the Storybook branch, before the story component usage change added the entries of its sidecar
    modules. The Storybook branch merged into `main` on 2026-12-03 as
    `e7631becf` (#664). The README has 1,508 lines on `origin/main` at
    `0a83e6a0a`, in release v0.26.0, and on the branch
    `calummoore/smaller-json-milestone-8-records-by-qmnl`.
  - The always-on rules say to target about 200 lines for a file, and to
    split a file that passes 300 lines.
  - The repository gate caps changed TypeScript and JavaScript files at 300
    lines and protocol Markdown at 250 lines. It does not cap README files.
  - The sidecar folder holds 250 TypeScript modules in one flat folder, with
    no subfolder.
  - Commit `fd6ca25c8` of 2026-11-24, on the Storybook branch, split
    `crates/mokly-graph/README.md` into an index README and the linked topic
    pages `rendering.md` and `delivery.md`. No branch of this repository
    holds that commit now. The two pages reached `main` with `e7631becf`
    (#664). The topic pages `workers.md` and `cache.md` beside them are older:
    both came on 2026-11-20, in `cb233fb50` and `98acea685`. Only `code.md`,
    from `6d4f4f6cf` of 2026-11-24, is newer.
  - The Markdown link check `tests/markdown_links.test.ts` reads, at lines
    22-30, `AGENTS.md`, the Markdown under `docs/` and `plans/`, each file
    named `README.md`, and the Markdown under the cloud paths. It does not
    read a topic page such as `packages/mokly/src/sidecar/vite.md`.
- **Problem:** The README is more than four times the split limit of 300
  lines. Each new sidecar module makes it longer.
- **Impact if no action:** Agents and engineers find an entry point slowly in
  one file of more than 1300 lines. Parallel branches that add modules edit the
  same file and conflict more often.
- **Root question:** How does the render sidecar keep the documentation of
  its entry points short enough to read and to edit?
- **Options:**
  - **A.** Keep one README. It stays past the limit and keeps growing.
    Effort: Small.
  - **B.** Split it into one topic page for each area of the sidecar, such
    as rendering, the Vite adapter, Storybook stories, and story component
    uses. The pages sit beside the README and have their own names, because
    the modules share one flat folder. The README becomes the index that
    links each page, as in `crates/mokly-graph/`. Cost: the link check does
    not read the topic pages, and option B of
    [crate-topic-pages-skip-link-check.md](./crate-topic-pages-skip-link-check.md)
    widens it only to the Markdown under `crates/`. So the links of the pages
    go unchecked until a change widens the check to this folder. The line
    pointers of eleven other items into the README move, as **Related** says.
    Effort: Medium.
  - **C.** Move the entries of each module into the doc comment of that
    module, and keep only the entry points in the README. Cost: a reader
    opens each module to learn what it does, and no page lists all modules of
    an area. The line pointers of eleven other items into the README move,
    as **Related** says. Effort: Medium.
- **Left out:** Move the modules into one folder for each area, each with its
  own README. It moves code to fix documentation, and B gives a reader the
  same pages.
- **Wider fix:** None. A length cap for README files would add a gate, which
  the always-on rules reserve for the user. B keeps each page to one area.
- **Previous examples:** Commit `fd6ca25c8` split `crates/mokly-graph/README.md`
  into topic pages after it passed 300 lines. They reached `main` with
  `e7631becf` (#664).
- **Related:**
  - [model-readme-passes-300-lines.md](./model-readme-passes-300-lines.md): the same class, for `crates/mokly-model/README.md`. Each item splits its own README, so neither waits for the other.
  - [changed-files-have-no-length-check.md](./changed-files-have-no-length-check.md): a shared wider fix. Its option B is the README length cap that the Wider fix here leaves to the user. It would report this README in the change that grows it.
  - [viewer-readme-passes-300-lines.md](./viewer-readme-passes-300-lines.md), [site-readme-passes-300-lines.md](./site-readme-passes-300-lines.md), [mockups-readme-passes-300-lines.md](./mockups-readme-passes-300-lines.md), [shell-readme-length.md](./shell-readme-length.md) and [operator-docs-pass-300-lines.md](./operator-docs-pass-300-lines.md): the same class. Each item splits its own files, so neither waits for the other.
  - [factory-binding-original-identity.md](./factory-binding-original-identity.md),
    [nextjs-vite-config-root.md](./nextjs-vite-config-root.md),
    [nextjs-vite-global-window.md](./nextjs-vite-global-window.md),
    [story-class-render-assignments.md](./story-class-render-assignments.md),
    [story-compile-rule-for-lowercase-bindings.md](./story-compile-rule-for-lowercase-bindings.md),
    [story-parent-order-storybook-index.md](./story-parent-order-storybook-index.md),
    [story-ref-ambiguity-rule.md](./story-ref-ambiguity-rule.md),
    [storybook-setup-before-describe.md](./storybook-setup-before-describe.md),
    [storybook-setup-failure-process-replacement.md](./storybook-setup-failure-process-replacement.md)
    and
    [vite-recipe-shared-module-copies.md](./vite-recipe-shared-module-copies.md):
    weak links, the same file. Each names `packages/mokly/src/sidecar/README.md`
    in its **Location**, at other lines. B or C here moves or rewrites the text
    that it points to, so the change that lands second updates the pointer.
    Neither side waits for the other.
  - [sidecar-file-name-convention.md](./sidecar-file-name-convention.md): the
    same file. It names `packages/mokly/src/sidecar/README.md:21`, and its
    option D renames 120 sidecar modules that the README names. B or C here
    moves those entries, so the change that lands second updates the other's
    text. Neither item waits for the other.
  - [crate-topic-pages-skip-link-check.md](./crate-topic-pages-skip-link-check.md): the same cause. Option B here adds pages beside the README that are not named `README.md`. The link check at `tests/markdown_links.test.ts:22-30` does not read them, and option B of that item selects only Markdown under `crates/`, not under `packages/mokly/src/sidecar/`. Neither item waits for the other.
- **Recommendation:** B. Each page stays short, and the index README links
  each topic page with the entry points of its area, as
  `crates/mokly-graph/README.md` does.
- **Action:** fix after merge, apply B, because the README already passes the
  limit on `origin/main`, with 1,508 lines, so the split needs its own branch.
