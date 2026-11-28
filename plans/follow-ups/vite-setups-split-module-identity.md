# A split between Vite setups hides its cause

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** Yes.
- **Kind:** Needs decision.
- **Added:** 2026-11-20, from the spike for decision 18 of the Storybook
  support plan, on branch `conductor/storybook-support-j-spike-for-decision-18`,
  pull request #349, item 8 of its report. Updated on 2026-11-28 for answer D
  of decision 18e-3 of that plan, which the user chose on 2026-11-27, and for
  a fresh check of the item on the same day.
- **Location:**
  - `packages/mokly/src/authoring/components.ts:26-30`: the lookup of a
    component's wrapper and its "unexported component" error.
  - `packages/mokly/src/sidecar/describe.ts:168-183`: the
    `unknown-link-definition` diagnostic of a deferred link at describe time.
  - `packages/mokly/src/sidecar/describe-records.ts:22-28`: the
    `unknown-link-definition` error of a definition reference in metadata.
  - `packages/mokly/src/sidecar/render-session.ts:63-74`: the
    `unknown-link-definition` error of a link at render time.
  - `docs/protocol/mokly-vite-adapter-folder-graphs.md`, section "Splits
    Between Graphs", states the rule. `docs/protocol/mokly-components.md`,
    section "Registry", and `docs/protocol/mokly-entry-modules.md`, section
    "Diagnostics", hold the two exact texts.
  - The code for several Storybook folders is not built yet.
- **Reason:** The fix waits for the folder graph code and for a decision on a
  split inside one graph.

- **Source:** Review.
- **Category:** Docs or spec.
- **Terms:**
  - **Vite adapter:** an optional compile path of the render sidecar's
    `bundle` request. It compiles a catalogue with the project's own Vite
    setup.
  - **Setup:** the Vite configuration that compiles a file. With Storybook,
    each Storybook folder has its own merged setup.
  - **Folder graph:** the setup and the module graph of one Storybook folder.
    It compiles every module that the entries of its folder import.
  - **Bridge:** the key that ties the copies of one registered value in two
    folder graphs to one catalogue entry. It names the file that declares the
    value, the export, and the path of properties to the value.
  - **Split:** one import specifier that resolves to different files for two
    importers, because their setups or their aliases differ.
- **Background:**
  - The render sidecar compiles a catalogue's JavaScript for each comparison
    side, as the
    [bundling contract](../../docs/protocol/mokly-sidecar.md#bundling) says.
    Mokly ties each component and each definition that an entry module
    exports to its catalogue entry. Two errors come from a failed tie:
    - The wrapper of a component that no entry module exports fails at
      render time with this exact message:
      `{module} export {name} ({viewport}, {colorScheme}): unexported component {title} from {definedIn}`.
    - A link to a definition that no entry module exports fails with
      `unknown-link-definition` and this exact text:
      `{location}: referenced definition {title} from {definedIn} is not exported by an entry module`.
      The code raises it at describe time for a deferred link and for a
      definition reference in metadata, and at render time for a link.
    - The four code places of these errors are in **Location**. Neither
      message names a file of another setup.
  - Each import resolves in the setup that compiles the importing file. Each
    setup keeps its own aliases, resolve conditions, and `resolve.dedupe`.
    Vite applies `resolve.dedupe` from the root of each server.
  - So two setups can resolve one import, such as a workspace package name,
    to two different files. Two files are two modules, each with its own
    state. The same split happens for a virtual module id that two setups
    serve.
  - A spike on 2026-11-19 with Vite 8.3.8 showed this. Two packages, `ui`
    and `app`, each had a Storybook folder. A shared workspace package
    created a React context. The `ui` setup aliased the shared package's
    name to another file of that package.
    - With one setup for each folder, the `ui` modules got the aliased
      file, and the `app` modules got the package entry. The `app` component
      provided the context through one file, and the `ui` component read it
      from the other file. So the `ui` component rendered the default value
      `alt-default` in place of the provided value `cross-package`.
    - With one setup for every file, every importer got the same file, and
      the `ui` component rendered `cross-package`.
  - On 2026-11-19 the user chose option E of decision 18 of the Storybook
    support plan: each file compiled once, with the setup of the folder that
    owned it, and each module ran once for every folder. On 2026-11-25 the
    user chose option B below for that design. No code emits that warning,
    and `docs/protocol/mokly-build-warnings.md` has no row for it.
  - On 2026-11-27 the user chose option B of decision 18e of that plan in
    place of option E: one folder graph for each Storybook folder, plus the
    bridge. Each render uses one graph, so a split between two graphs no
    longer splits module state inside one render. Two files that one import
    gives in two graphs are two components with two bridge keys.
  - On the same day the user chose answer B of decision 18e-5 of that plan.
    A workspace package is a repository directory outside `node_modules`
    whose `package.json` has a `name`. For an importer inside a workspace
    package, a graph first applies the `resolve.alias` entries of the setup
    of the Storybook folder that owns the package, and then its own aliases.
    The owner is the deepest Storybook folder whose parent directory is the
    package root or holds it.
  - These owner aliases can bring a split back inside one graph. Take the
    spike case of 2026-11-19, with each Storybook folder in its package
    root. In the `app` graph, the `ui` component lies inside the `ui`
    package, so it gets the `ui` alias and loads the aliased file. The `app`
    component gets the package entry. So one render reads two copies of the
    context again. The protocol defines a split only between two graphs, so
    no error names this case. This case follows from the two rules, and it
    has not run yet.
  - In the spike fixture of 2026-11-27, the import `#setup` in the fixture's
    file `packages/shared/setup.tsx` resolved to a different file in each
    graph, by design. That file is part of the spike fixture, not of this
    repository.
  - A split between two graphs matters when the registered definition is in
    the file of one graph, and another graph renders the other file. Its
    wrapper then fails as an unexported component, or a link to it fails
    with `unknown-link-definition`.
  - Mokly will also record a screen's use of the `component` of a stories
    meta as a use of that stories entry. That code is on another branch and
    has not merged into this branch yet.
  - On 2026-11-28 design call H9 of that plan set the clause that option E
    adds to the end of the two errors:
    `; the import {specifier} gives {file} in the Storybook folder {folder} and {other file} in {other folder}`.
    Each path in it is a JSON-quoted repository-relative path. `{file}` and
    `{folder}` belong to the graph of the failing value, and `{other file}`
    is the file that declares the registered definition.
  - On the same day design call H6 of that plan limited the path of
    properties in a bridge key to three properties.
- **Problem:** The wrapper and link errors that a split causes do not say
  that a split caused them. The message at
  `packages/mokly/src/authoring/components.ts:29` names no file of another
  graph. If the warning of option B were built, it would fire on normal
  per-folder aliases, such as `#setup`, and fail `--strict`.
- **Impact if no action:** A wrapper or link error does not name the files or
  the folders that differ, so the author cannot see that two setups resolve
  one import differently. With option B built, a monorepo with per-folder
  aliases would fail `--strict` when every render is right.
- **Root question:** Under folder graphs, how does the user learn that a
  per-folder resolution made a render or a catalogue tie wrong? The question
  of 2026-11-20 was how a catalogue with several setups keeps one module, or
  shows the split. The options check of 2026-11-27 rewrote it, because each
  render now uses one graph, and two resolved files are two components.
- **Options:** A to C are the options of 2026-11-20, for option E of decision 18. D to F are the options of 2026-11-27, for folder graphs.
  - **A.** Report no split. The guide states the limit: each setup, and
    under folder graphs each graph, resolves imports with its own setup.
    Users align their setups by hand. Effort: Small.
  - **B.** Warn when two setups resolve one import specifier to different
    files. The warning names the specifier, both files, and both setups. It
    fails `--strict`. Effort: Medium.
  - **C.** Resolve each workspace package name in the setup that owns the
    package, for every importer. Importers then lose their own aliases for
    that package. Splits from resolve conditions, `resolve.dedupe`, and
    installed packages stay. Effort: Medium.
  - **D.** Report a split only when it makes a bridge lookup miss: a
    wrapper, a link, or a screen's use of the `component` of a stories meta.
    The warning fails `--strict`. Effort: Medium.
  - **E.** Add no warning. When a wrapper fails as unexported, or a link
    fails with `unknown-link-definition`, Mokly checks for a split. When a
    specifier that reaches the file of the failing value resolves in another
    graph to the file that declares the registered definition, the error
    names both files and both folders. The error keeps its code. A screen's
    use of the `component` of a stories meta stays silent, because two files
    are two components. Nothing new fails `--strict`. Effort: Medium.
  - **F.** Report each split as a warning that `--strict` does not count, as
    `base-dependencies` is, the warning that reports how the comparison
    prepared its base. A build with per-folder aliases still passes, but
    each build of such a monorepo prints these warnings. Effort: Medium.
- **Left out:** One resolution for each import on each side, where the first
  resolution wins: an unrelated import would then change the file that every
  importer gets. C under folder graphs: a folder's stories then lose their
  own aliases.
- **Wider fix:** E, because each render uses one graph, and E explains every
  split between two graphs that stops the build, whatever setting causes it.
  E does not cover a split inside one graph, which the owner aliases can
  cause. For option E of decision 18, the wider fix was B.
- **Previous examples:** None found.
- **Related:**
  - Decision 18e-6 of the Storybook support plan, "Owner aliases split one
    module inside a graph", waits for the user. It decides the split that the
    owner aliases of answer B of decision 18e-5 can bring back inside one
    graph. The track H orchestrator of that plan brings it to the user. The
    **Wider fix** and the **Recommendation** of this item depend on its
    answer.
  - `plans/follow-ups/suspense-hides-mokly-render-errors.md`: the same code
    and the same two errors. Inside a Suspense boundary, React drops these
    errors, so the files and folders that E adds do not show there either.
  - `plans/follow-ups/vite-virtual-module-entry-name.md`: a split also
    happens for a virtual module id. That item decides how a diagnostic names
    a virtual module, so the names that E adds follow its answer.
  - `plans/follow-ups/story-errors-hide-fatal-cleanup-errors.md`: a weaker
    link. `runCleanups` can drop an `unknown-link-definition` error, also one
    that names a split.
  - `plans/follow-ups/wrapper-plain-data-error-code.md`: a weak link. Both
    change the error path of the wrapper in
    `packages/mokly/src/authoring/components.ts`, with no shared cause.
- **Recommendation:** E. It explains the two errors that a split between two
  graphs can cause, and it stays silent where two files are two components.
  B and D would also fire for normal per-folder aliases that work as
  designed. The decision on a split inside one graph can change this
  recommendation.
- **Answer:** The user chose option B on 2026-11-25, for option E of decision 18. On 2026-11-27 the user chose option E for folder graphs, as answer D of
  decision 18e-3 of the Storybook support plan, so answer B no longer
  applies. Milestone 32 of that plan applies E.
- **Action:** ask the user, because the decision on a split inside one graph
  can change the wider fix and the recommendation of this item.
