# Plugin-generated components lose uses across folder graphs

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 204 and its check. The check added the decorated class case.
- **Location:** `packages/mokly/src/sidecar/vite-declaring-exports.ts:11-40`, the `viteDeclaringExports` function, and `:43-107`, the `declaredNames` rule, `packages/mokly/src/sidecar/export-name-cache.ts:69`, the Babel parser plugins, `packages/mokly/src/sidecar/vite-graph-compile.ts:102`, where each graph compile calls `viteDeclaringExports`, `packages/mokly/src/sidecar/vite-evaluate.ts:174-195`, where the evaluator fills the declaration record of each graph, `packages/mokly/src/sidecar/vite-plugin.ts:148-208`, the `moklyVitePlugin` function, and `docs/protocol/mokly-vite-adapter-folder-graphs.md`, section "One Entry For Each Value".
- **Reason:** Only a catalogue with two or more Storybook folders under the Vite adapter meets the bug, with a component that a plugin generates or that the export parser rejects.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Folder graph:** the modules that Mokly compiles and evaluates with the
    Vite setup of one Storybook folder. A module that two folders load has a
    copy in each graph.
  - **Declaring key:** a declaring module, an export name, and a member path.
    It ties the copies of one value in each folder graph to one catalogue
    entry. The declaring module is the module whose own code binds the
    export.
  - **Story component use:** a JSX element whose type is the `component` of
    a stories meta. Mokly records it as an instance of that stories entry.
  - **Virtual module:** a module that a Vite plugin gives for an ID that
    names no file.
- **Background:**
  - The section "One Entry For Each Value" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` has this rule. Each
    copy of a registered value, in each graph that loads its module, matches
    the same catalogue entry. A registered value is a definition that Mokly
    registers, or the `component` of a stories meta.
  - A copy matches its entry by a declaring key. The same section says that
    a value has no key only when no export leads to it, such as a value from
    a cache.
  - Each graph compile calls `viteDeclaringExports`. It reads the export
    names of each module of the compiled recipe with the `declaredNames`
    rule, which leaves out re-exports.
  - `viteDeclaringExports` reads only a module whose ID names a repository
    file with a JavaScript or TypeScript extension, such as `.ts` or `.jsx`.
    It parses the authored bytes of that file, at
    `vite-declaring-exports.ts:18-21`.
  - When the parse fails, the module gets no names, at
    `vite-declaring-exports.ts:30-33`. The parse uses Babel 7.29.14 with the
    `typescript` plugin, at `export-name-cache.ts:69`. It adds the `jsx`
    plugin for each file that does not end in `.ts`, `.cts`, or `.mts`.
  - The evaluator adds a module to the declaration record of its graph only
    when `declaredExports` holds names for its ID, at
    `vite-evaluate.ts:189-195`. The lookups of the other graphs read that
    record.
  - A Vite plugin can turn another file into a JavaScript module, such as an
    SVG into a React component with `?react`. A plugin can also give a
    virtual module.
- **Problem:**
  - A component that a Vite plugin generates has no declaring keys. An
    in-memory sidecar probe of 2026-12-01 compiled `mark.svg?react` in two
    folder graphs. The screen of the other folder rendered `<b>icon</b>` and
    recorded zero component instances.
  - A virtual module has no keys, because its ID names no file.
  - An authored file that compiles in the project's Vite setup, but that the
    export parser rejects, also has no keys. Babel without its `decorators`
    plugin rejects `@observer export class Panel {}` and
    `export @observer class Panel {}`. A probe of 2026-12-01 confirmed both.
  - The story components of such a file lose their uses in other folders. A
    definition in such a file can also fail in another graph with
    `unexported component`, at `packages/mokly/src/authoring/components.ts:35-37`.
- **Screenshot:** None, because no catalogue in the repository has two
  Storybook folders that compile a plugin-generated component, and the probe
  ran in memory. A picture would box the Usage area of the Inspect panel of
  the icon story, where the screen from the other folder should appear.
- **Impact if no action:** Usage omits the screens of other folders that
  render a plugin-generated component, and Changes loses the link from those
  screens to the component's story. A screen of another folder that renders
  a decorated registered component can fail.
- **Root question:** How does each module that a folder graph evaluates give
  its exported values the same declaring keys in every graph, whatever
  produced its code?
- **Options:**
  - **A.** Collect local export names from the generated JavaScript of files
    such as SVGs. The current source scan still reads JavaScript and
    TypeScript files. The recipe holds each module in Vite's runner form,
    with `__vite_ssr_exportName__` calls, not in the ES module form that
    `declaredNames` reads. A also leaves out virtual modules. Effort: Medium.
  - **B.** Collect declaring exports from the JavaScript that Vite compiles,
    with one rule that leaves out re-exports. Add a two-folder regression
    that checks the usage of the generated component. B reads the same
    runner form as A, and it gives every virtual module the name
    `entry module`. Effort: Medium.
  - **C.** Read the declared exports at the end of Vite's plugin pipeline:
    - Add a new plugin object to Mokly's Vite plugins, with a `transform`
      hook of the order `post`. `moklyVitePlugin` cannot hold it, because it
      already has a `transform` hook for story bodies under `enforce: "pre"`,
      at `vite-plugin.ts:154-165`, and a plugin object has one `transform`
      hook. The new hook runs the `declaredNames` rule on the ES module code
      of each module, SVG output and virtual modules included.
    - Keep each result for each setup and module ID. Serve reuses Vite's
      cached transforms, so the hook must keep its results across requests.
    - Give each ID that names no file a portable module name.
    - Also enable Babel's `decorators` parser plugin for this read. A probe of
      2026-12-01 showed that Vite 8.3.8 without `experimentalDecorators`
      keeps a standard decorator in its output, as
      `export @observer class Panel {}`. So the hook alone does not fix the
      decorated class.
    - Add a two-folder test with a `?react` plugin, a virtual module, and a
      decorated class.
    - Cost: a user plugin that runs after the hook can still change the
      exports. Effort: Medium.
  - **D.** Classify the exports at evaluation, for each module that a graph
    loads. An export is declared unless its value is also an export of a
    module that it imports. One record then covers plugin output, virtual
    modules, syntax that the parser rejects, and installed packages. D
    changes the syntactic definition of the declaring module in the section
    "One Entry For Each Value", and the identity rule of the section "Story
    Registrations" of `docs/protocol/mokly-sidecar-definitions.md`. It also
    changes a design call of 2026-11-30: a registration whose component has
    no known module takes its identity from its handle and the import closure
    of its stories module. Effort: Large.
- **Left out:**
  - A rule for SVG files only. It misses the same defect in other plugin
    output.
  - Treat each export of a module that is not JavaScript as declared, with no
    parse. An MDX module can re-export a value.
  - Match by the import binding of the meta or by the recorded import
    resolutions. These do not give a key for a value that another export
    reaches.
  - A protocol limit for these modules. It fails the goal.
- **Wider fix:** D. It reads every module at evaluation, so the producer of
  the code no longer matters. It changes the rule of a protocol section, so
  it needs a user decision.
- **Previous examples:**
  [installed-story-components-across-folder-graphs.md](./installed-story-components-across-folder-graphs.md)
  records components that Node loads from installed packages. This item
  records repository files and virtual modules that Vite compiles in each
  folder.
- **Related:**
  - [installed-story-components-across-folder-graphs.md](./installed-story-components-across-folder-graphs.md):
    a shared wider fix. Option D here also gives installed packages their
    keys. Neither item waits for the other.
  - [vite-split-clause-declaring-files.md](./vite-split-clause-declaring-files.md):
    the same code. Both read the declaration record that the evaluator fills
    from `declaredExports`. When C names virtual modules, the import targets
    that the split clause matches must use the same names.
  - [story-parent-order-storybook-index.md](./story-parent-order-storybook-index.md):
    the same file. Its option C moves the `bindingNames` walker of
    `vite-declaring-exports.ts` into the shared export-name module. Its
    options D to H also use that walker, for the stories that Storybook's
    indexer does not list. The changes do not conflict.
  - [vite-virtual-module-entry-name.md](./vite-virtual-module-entry-name.md):
    the same code. `viteName` and `viteModuleName` in
    `packages/mokly/src/sidecar/vite-urls.ts:53-73` give every virtual module
    the name `entry module`. C here gives such a module a portable name, so
    that item's label rule must use the same names. Neither item waits for
    the other.
  - [vite-recipe-shared-module-copies.md](./vite-recipe-shared-module-copies.md):
    a weak link, the same records. That item lists
    `vite-declaring-exports.ts:16` as a reader of the recipe records that it
    changes. C moves that read into the plugin hook.
- **Recommendation:** C. It reads the exports of the code that each graph
  actually evaluates, and it keeps the rule of the protocol section. D best
  protects the codebase.
- **Action:** fix after merge, apply C, because it is a Medium and Rare
  product bug, and C adds a plugin hook that the setups of both sides of a
  comparison run.
- **Done when:** Each module that a folder graph evaluates gives its exports
  declaring keys, and the status line of
  `docs/protocol/mokly-vite-adapter-folder-graphs.md` no longer names this
  item.
