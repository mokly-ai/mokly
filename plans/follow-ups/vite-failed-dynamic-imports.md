# A failed dynamic import fails the whole bundle

- **Severity:** High. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-29, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`, finding 105.
  This item is its wider fix D, which the finding check added. That branch
  applied option B of the finding, a direct fix for the renderer's import.
- **Location:** Lines at commit `3d4b495db`:
  - `packages/mokly/src/sidecar/vite-graph.ts:13`, `walkVite`, which records
    every fetch before any evaluation, also the fetch of an uncalled dynamic
    import.
  - `packages/mokly/src/sidecar/vite-fetch.ts:109-112`, where the imports of
    a module hold its static and its dynamic imports in one list, and `:129`,
    where a failed fetch throws the `bundle-failed` error.
  - `packages/mokly/src/sidecar/vite-evaluate.ts:233`, the missing-fetch
    error of a replay, and `:248-256`, where evaluation loads the renderer
    only for a screen or a component.
  - `packages/mokly/src/sidecar/vite-entries.ts:47` and `:51`, and
    `packages/mokly/src/sidecar/bundle-entry.ts:39-40` and `:63-64`, the
    renderer import of the virtual entry of a graph.
  - The section "Loading Vite" of `docs/protocol/mokly-vite-adapter.md`,
    which says that a failure to run Vite fails `bundle`.
- **Reason:** The recommended option changes the rule that a failure to run
  Vite fails `bundle`, and no user decision covers that change.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **Part:** One product of a catalogue, with its own base folder, roots,
    renderer, and Storybook folder. A flat configuration is one part. The
    user chose parts on 2026-12-03, option E, "parts as the unit of setup".
    Under the Vite adapter, each part has one setup: the merged setup of its
    Storybook folder, or else the app setup of its base folder.
  - **Folder graph:** The module graph that one Vite setup compiles. When the
    parts have several setups, such as several Storybook folders, each setup
    has its own folder graph. Parts with one setup share its graph.
  - **Compiled recipe:** The record of a Vite compile: each module fetch and
    its result. Another sidecar process replays it with no transform.
  - **Walk:** The step of a Vite compile that fetches every module of a graph
    and records each fetch in the compiled recipe, before any module runs.
  - **Sidecar `diagnostic` event:** A transport event of the render sidecar,
    `{"event":"diagnostic","params":{"message":"…"}}`. The core passes its
    message to the diagnostic output of the command.
- **Background:**
  - The renderer of a part is the configured module that wraps the React
    screens and components of the part with the project's providers. Each
    part names its own renderer.
  - The walk, `walkVite`, records every fetch before any module runs. It
    also records the fetch of a dynamic import that no code calls, because
    the imports of a module include its dynamic imports. The walk keeps the
    static and the dynamic imports of a module in one list, at
    `vite-fetch.ts:109-112`, so it does not know the kind of an import.
  - Evaluation requests only recorded fetches, in the same process and in a
    replay. A replay that requests a fetch with no record fails with
    `Vite recipe has no recorded module fetch`, at `vite-evaluate.ts:233`.
  - A failed fetch in the walk throws at `vite-fetch.ts:129`, and `bundle`
    fails with `bundle-failed`. The section "Loading Vite" of
    `docs/protocol/mokly-vite-adapter.md` states the rule: after `vite`
    loads, a failure to load the setup or to run Vite fails `bundle` with
    `bundle-failed`.
  - At commit `3d4b495db`, when the roots name several Storybook folders, the
    virtual entry of a graph imports the renderer dynamically, at
    `bundle-entry.ts:39`, because `vite-entries.ts:51` passes that case as
    `deferRenderer`. A graph with no Mokly entry file gets no renderer, at
    `vite-entries.ts:47`.
  - With one graph, the virtual entry imports the renderer statically, at
    `bundle-entry.ts:40`, and exports it, at lines 63 and 64.
  - Evaluation calls the dynamic import only when an entry exports a screen
    or a component, at `vite-evaluate.ts:248-256`.
  - On 2026-11-29 the review of the branch
    `calummoore/storybook-track-h-storybook-setup-on-mc34` found that an
    unused renderer can block the bundle. A folder graph with only plain
    pages and stories failed when its setup could not compile the renderer,
    or a provider that the renderer imports. An example is a renderer that
    needs an alias that only another folder's setup has.
  - That branch applied a direct fix in commit `bc8205768`. Commit
    `1532fd291`, from round 2 of the same review, changed its form. With
    several Storybook folders, the virtual entry of a graph defers the
    renderer import. The one walk of the graph walks that import after the
    other imports, and it keeps the records of that branch only when the
    renderer compiles, at `vite-graph.ts:53-72` at commit `1532fd291`.
    Otherwise the graph records a failed renderer state with its message.
    Evaluation throws that message only when the evaluated exports of the
    graph need the renderer.
  - The parts change narrows that fix for the renderers. The renderer of
    each part runs in the graph of the part's setup. On 2026-12-06 the user
    chose answer B of the decision on the renderer stylesheet of a story
    document: each story document links the renderer stylesheet of its own
    part. The user also chose answer E of the decision on an HTML-only part
    under Vite: a graph bundles a copy of a part's renderer stylesheet
    exactly when a document links that copy. So a graph needs the renderer
    of a part to render a screen or a component of the part, and for its CSS
    when a document links the copy of that graph, also when the graph
    renders only the stories or the HTML entries of the part. A graph fails
    with `bundle-failed` only when it needs a renderer that fails to
    compile. The section "The Graph Of Each File" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` states the rule,
    and its status line says which part of it is not built yet.
  - An authored dynamic import has the same shape. A shared module can
    import a module dynamically that compiles in one folder graph and fails
    in another, while no render of the second graph calls the import.
  - The user chose answer B of decision 18e of the Storybook work on
    2026-11-27: one folder graph for each Storybook folder. Under it, the
    catalogue renderer runs in each graph that renders a React screen or
    component. The parts change of 2026-12-03 gives each setup of the parts
    its own folder graph, and the renderer of each part runs in the graph of
    the part's setup. The sections "Folder Graphs" and "The Graph Of Each
    File" of `docs/protocol/mokly-vite-adapter-folder-graphs.md` state it.
- **Problem:** A failed fetch that only a dynamic import reaches fails the
  whole `bundle`, also when no render of that graph calls the import. The
  direct fix covers only the renderer, which Mokly adds itself.
- **Impact if no action:** A catalogue fails to build when one folder graph
  cannot compile a module that only a dynamic import reaches, also when no
  story or screen of that graph calls the import.
- **Root question:** When a module that only a dynamic import reaches fails
  to compile in a graph, when does Mokly report the failure: at the compile,
  or when a render calls the import?
- **Options:**
  - **A.** Keep the rule: a failed fetch of any import fails `bundle`. The
    direct fix covers the renderer. Cost: an authored dynamic import that one
    folder graph cannot compile still blocks the catalogue. Effort: Small.
  - **B.** Record each failed fetch that only a dynamic import reaches, as a
    fetch record of the compiled recipe:
    - This covers the target of a dynamic import and each module below it
      that no static import chain from an entry reaches.
    - Throw the recorded error when evaluation requests that module, in the
      same process or in a replay.
    - A failed fetch that a static import chain from an entry reaches still
      fails `bundle`.
    - The walk must keep the kind of each import, because
      `vite-fetch.ts:109-112` keeps static and dynamic imports in one list.
    - The renderer branch of the direct fix is then one case of this rule,
      so B can extend it to each dynamic import.
    - The section "Loading Vite" of `docs/protocol/mokly-vite-adapter.md`
      states the exception.
    - Cost: an authored dynamic import that no render calls no longer fails
      `bundle`. A render that calls it fails with the recorded error.
    - Effort: Medium.
  - **C.** B, and send a sidecar `diagnostic` event for each recorded failure
    at compile time, so that the author sees it before a render calls the
    import. A `diagnostic` event is not a build warning, so `--strict` does
    not count it. Cost: new terminal text that no requirement states.
    Effort: Medium.
- **Left out:**
  - Compile every renderer in the graph of the first folder only. Answer B
    of decision 18e rejected one renderer in one graph, because the screens
    of the other graphs then lose their providers. The parts change also
    runs the renderer of each part in the graph of its own part's setup.
  - Check the definition kinds at compile time. The compile cannot see a
    screen that an externalized package defines, because Node loads such a
    package only at evaluation.
  - A build warning for each recorded failure. A new warning fails
    `--strict`, so a strict build still fails on an import that no render
    calls.
- **Wider fix:** B. Each module that only a dynamic import reaches then fails
  only when a render needs it, so neither an unused renderer nor an authored
  import can block a graph that does not use it. A renderer that a graph
  needs for its CSS still fails the build, under answer E of 2026-12-06.
- **Previous examples:** None found. The renderer case above is the first
  case of this class.
- **Related:**
  - `plans/follow-ups/vite-replay-computed-imports.md`: the same code. Its
    computed imports fail at replay with
    `Vite recipe has no recorded module fetch`. B adds recorded failures to
    the same compiled recipe, so a replay of a recorded failure throws its
    own error in place of that message.
  - `plans/follow-ups/vite-virtual-module-entry-name.md`: the same messages.
    That item changes the fetch-failure message at `vite-fetch.ts:129` and
    the missing-fetch message at `vite-evaluate.ts:233`. B records the
    fetch-failure message in the compiled recipe and throws it when
    evaluation needs the module, so the recorded text follows the answer of
    that item.
  - `plans/follow-ups/vite-recipe-shared-module-copies.md`: the same code.
    That item changes the fetch records of the compiled recipe and the
    replay map, so that each graph holds the code of a module once. B here
    adds failure records to the same records, so one change of the record
    types can serve both.
- **Recommendation:** B. A failure that no render meets changes no output,
  and a render that calls the import still fails with the recorded error. So
  a graph builds when it does not use the module.
- **Action:** ask the user, because B changes the rule in the section
  "Loading Vite" of `docs/protocol/mokly-vite-adapter.md` that a failure to
  run Vite fails `bundle`, and no user decision covers that change.
