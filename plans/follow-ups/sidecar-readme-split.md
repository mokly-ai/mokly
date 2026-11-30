# The sidecar README passes the split limit

- **Severity:** Low. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, fix round 1 of its implementation review.
- **Location:** `packages/mokly/src/sidecar/README.md`.
- **Reason:** The README already passes the limit on the Storybook branch `calummoore/mokly-storybook-integration`, so the split is outside the scope of track I.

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
  - The README has 549 lines on `origin/main` and 1144 lines on the
    Storybook branch. Track I adds the entries of its sidecar modules on
    2026-11-30, so it has more than 1300 lines after that change.
  - The always-on rules say to target about 200 lines for a file, and to
    split a file that passes 300 lines.
  - The repository gate caps changed TypeScript and JavaScript files at 300
    lines and protocol Markdown at 250 lines. It does not cap README files.
  - The sidecar folder holds about 240 TypeScript modules in one flat
    folder.
  - Commit `fd6ca25c8` of 2026-11-24 split `crates/mokly-graph/README.md`
    into an index README and the linked topic pages `rendering.md` and
    `delivery.md`. The topic page `workers.md` beside them is older.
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
  into topic pages after it passed 300 lines.
- **Recommendation:** B. Each page stays short, and the entry points stay in
  README pages, where the shared `documentation` skill puts them.
- **Action:** fix after merge, apply B, because the README already passes the
  limit on the Storybook branch, so the split needs its own branch.
