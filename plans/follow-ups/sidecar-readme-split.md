# The sidecar README passes the split limit

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, fix round 1 of its implementation review.
- **Location:** `packages/mokly/src/sidecar/README.md`.
- **Reason:** The README passed the limit on the Storybook branch `calummoore/mokly-storybook-integration` before track I, and that branch merged into `main` on 2026-12-03 as `e7631becf` (#664), so the split is outside the scope of track I.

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
    on the Storybook branch, before track I added the entries of its sidecar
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
    (#664). The topic page `workers.md` beside them is older, and
    `crates/mokly-graph` now also has `cache.md` and `code.md`.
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
  - **B.** Split it into one README for each area of the sidecar, such as
    rendering, the Vite adapter, Storybook stories, and story component uses.
    The top README becomes the index, as in `crates/mokly-graph/`. Effort:
    Medium.
  - **C.** Move the entries of each module into the doc comment of that
    module, and keep only the entry points in the README. Effort: Medium.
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
  - [crate-topic-pages-skip-link-check.md](./crate-topic-pages-skip-link-check.md): the same cause. Option B here adds pages beside the README that are not named `README.md`. The link check at `tests/markdown_links.test.ts:22-30` does not read them, and option B of that item selects only Markdown under `crates/`, not under `packages/mokly/src/sidecar/`. Neither item waits for the other.
- **Recommendation:** B. Each page stays short, and the entry points stay in
  README pages, where the shared `documentation` skill puts them.
- **Action:** fix after merge, apply B, because the README already passes the
  limit on the Storybook branch, so the split needs its own branch.
