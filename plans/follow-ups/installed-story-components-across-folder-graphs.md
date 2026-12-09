# Installed story components miss uses across folder graphs

- **Severity:** Medium. **Likelihood:** Rare. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, the check of finding 95.
- **Location:** `packages/mokly/src/sidecar/vite-evaluate.ts:177-207`, the `runInlinedModule` and `runExternalModule` methods of the evaluator in `replayGraph`, `packages/mokly/src/sidecar/vite-declaring-exports.ts:11-40`, the `viteDeclaringExports` function, `packages/mokly/src/sidecar/registry-paths.ts:25-43`, the `DeclaringPathIndex` class, `packages/mokly/src/sidecar/story-registration-inputs.ts:27-90`, the `storyRegistrationInputs` function, `packages/mokly/src/sidecar/story-components.ts:132-158`, the `matches` method, `docs/protocol/mokly-vite-adapter-folder-graphs.md`, section "One Entry For Each Value", and `docs/protocol/mokly-sidecar-definitions.md`, section "Story Registrations", which states design call I21 of track I.
- **Reason:** Only a setup with two or more Storybook folders and a story whose meta names an installed component meets the bug. The fix costs the same after the merge.

- **Source:** Review.
- **Category:** Product bug.
- **Terms:**
  - **Story component use:** a JSX element whose type is the `component` of
    a stories file's meta. Mokly records it as an instance of that stories
    entry.
  - **Folder graph:** the modules and their evaluated values of one
    Storybook folder under the Vite adapter. A module that two folders load
    has a copy in each graph.
  - **Declaring key:** a declaring module, an export name, and a member path.
    It identifies the copies of one value across folder graphs.
  - **Declaration index:** the `DeclaringPathIndex` of each folder graph. It
    maps each value that an export reaches to its declaring keys.
- **Background:**
  - The section "One Entry For Each Value" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` has this rule. Each
    copy of a registered value matches the same catalogue entry in each graph
    that loads its module. The `component` of a stories meta is a registered
    value. A copy matches by a declaring key.
  - The same section says that a value has no key only when no export leads
    to it, such as a value from a cache. Such a value matches its entry only
    in the graph that registered it.
  - The declaration index of a graph holds only the modules that the graph
    evaluates inline. `runInlinedModule` adds a module when
    `viteDeclaringExports` found its export names. That function reads only
    repository files of the Vite recipe.
  - Vite externalizes installed packages. `runExternalModule` loads them, and
    they never enter the index.
  - So the component of a story whose meta names an installed component has
    no declaring keys. The lookup from another folder graph matches a story
    of another graph only through such keys, in `matches`.
  - Only the Vite adapter has folder graphs, so esbuild does not meet this
    case.
  - Design call I21 of track I, of 2026-11-30, covers a registration whose
    component has no known module, such as an installed component. Its
    identity comes from its handle and the import closure of its stories
    module. The closure is the one in the graph of its stories file. Such a
    registration joins the shared input of every key of that graph. Fix
    round 2 of 2026-11-30 built this rule. It does not give the component
    keys.
- **Problem:** A screen in another Storybook folder graph that renders the
  installed component records no use. A probe of 2026-11-30 registered the
  real `Slot` of `@radix-ui/react-slot` and a repository `Card` as story
  components in folder `x`. Both graphs held the same `Slot` object.
  - The record of the `Slot` story had the modules `{"x":[]}`. The record of
    the `Card` story had `{"x":["shared/cards.tsx"],"y":["shared/cards.tsx"]}`.
  - In folder `y`, the lookup of `Slot` returned no entry. The lookup of
    `Card` returned `{"path":"lib/card","contentSlots":true}`.
  - In folder `x`, the lookup of `Slot` returned
    `{"path":"lib/slot","contentSlots":true}`.
  - A probe after fix round 2 gave the same lookups and the same `modules`
    maps. The identity of the `Slot` record was then `opaque`, which the core
    resolves from the import closure of its stories module.
- **Impact if no action:** The page of the installed component does not list
  the screens of other Storybook folders that render it. A package update
  that changes its output then shows as a change of each such screen, not
  once on its page.
- **Root question:** How does each folder graph that renders an installed
  component record its uses as instances of the stories entry that names it?
- **Options:**
  - **A.** State the limit: a story whose component comes from an installed
    package records uses only in the folder graph of its stories file. This
    changes the section "One Entry For Each Value" and the Storybook guide.
    Effort: Small.
  - **B.** Add installed export provenance to the shared declaration index:
    - Record each module that a graph loads from an installed package, with
      its file and its export names. An installed value then has keys in each
      graph that loads it.
    - The lookup across folder graphs, the registration identity, and the
      per-graph `modules` lists read those keys together.
    - Use the module whose own code binds the export as the declaring module,
      as the section "One Entry For Each Value" defines it.
    - Keep the fallback of design call I21 for a value with no known origin.
      Under Vite, B gives an installed component an identity from its export
      keys in place of that fallback. Update the identity rule in the section
      "Story Registrations" of `docs/protocol/mokly-sidecar-definitions.md`,
      which holds design call I21. It names an installed component as one with
      no known module.
    - Add a Vite case with two Storybook folders and an installed story
      component.
    - Effort: Medium.
  - **C.** Match an installed value by object identity across graphs. When
    two graphs load one installed file, the module cache of Node can give
    both the same object. Keep such registered values in one table that the
    lookup of every graph reads. This changes the decision of the section
    "One Entry For Each Value" that rejects a match by object. Nobody checked
    the shared module cache under folder graphs. Effort: Medium.
- **Left out:**
  - Read the import of each meta's `component` statically, and resolve it in
    each graph. B is better on every point: it reads the modules that each
    graph loads, with no static read of the stories files.
  - Evaluate each stories file in every graph. A story then compiles with the
    setup of another folder. On 2026-11-06 the user chose that stories
    compile as in their own Storybook.
- **Wider fix:** B. One index gives each value that an export reaches the
  same keys in every graph, installed or not.
- **Previous examples:** Commit `bc8205768` of track H fixed how registered
  definitions match across folder graphs. Its test is "uses a registration
  whose declaring paths do not reach another definition", at
  `tests/sidecar_registry_bridge.test.ts:209`. No earlier case of an
  installed value without keys was found.
- **Related:**
  - [story-element-type-identity.md](./story-element-type-identity.md)
    shares code. Its option E needs the same index of installed exports for
    the type of an installed supplied element.
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md)
    shares code. B adds keys that the lookup across folder graphs reads, so
    the ranking rule of that item then also applies to installed keys. B does
    not wait for that answer.
  - [story-registration-keys-for-late-loaded-modules.md](./story-registration-keys-for-late-loaded-modules.md)
    shares data. B adds installed modules to the per-graph `modules` lists
    that item changes.
  - [vite-plugin-generated-declaring-exports.md](./vite-plugin-generated-declaring-exports.md)
    shares a wider fix. Its option D classifies the exports of each module at
    evaluation, which also gives installed packages their keys. Neither item
    waits for the other.
  - [storybook-guide-passes-300-lines.md](./storybook-guide-passes-300-lines.md): a weak link, the same page, `docs/guides/authoring/storybook.md`. Option A here adds text to the Storybook guide, and that item splits the guide into pages by concept. The text then goes to the page that takes its section. Neither item waits for the other.
- **Recommendation:** B. It gives installed values the keys that the section
  "One Entry For Each Value" already requires, with no rule change.
- **Action:** fix after merge, apply B, because the likelihood is Rare, the
  severity is Medium, and the fix does not get harder after the merge.
