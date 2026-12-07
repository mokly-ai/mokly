# Standalone CSS invalidates unrelated Storybook folders

- **Severity:** Medium. **Effort:** Medium. **Confidence:** High. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-12-01, from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 352 and its check. The check added options D, E, and F and the setup edit case.
- **Location:** `crates/mokly-render/src/bundle_styles.rs:116-129`, the `local_input_digest` function, `crates/mokly-render/src/graph.rs:150-161`, where the Vite path adds that digest to the environment of the side, `crates/mokly-graph/src/render_calculation.rs:120-171`, the `build_folders` function, which copies the environment into each folder graph at lines 127-131, `crates/mokly-graph/src/render_preparation.rs:102`, where the environment joins the shared part of every key, `crates/mokly-render/src/vite_stylesheets.rs:77`, the `root_folder` method, and `:91`, the `record_inputs` method, `crates/mokly-render/src/vite_folder_graphs.rs:44-54`, the `include_styles` function, `packages/mokly/src/sidecar/vite-compiler.ts:123-179`, the `stylesheet` method, `crates/mokly-sidecar/src/results.rs:147`, the `ViteCss` result type, generated as `packages/mokly/src/generated/sidecar/ViteCssResult.ts`, `packages/mokly/src/sidecar/vite-project-config.ts:40`, the `stylesheetFolder` function, and `tests/vite_stylesheet_watch.test.ts:44`.
- **Reason:** Only a catalogue with two or more Storybook folders under the Vite adapter meets the cost, and the fix changes the result of the sidecar's stylesheet transform, a boundary type with generated TypeScript.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Folder graph:** the modules that Mokly compiles with the Vite setup of
    one Storybook folder. Mokly makes folder graphs only for two or more
    Storybook folders.
  - **Vite setup:** the configuration and plugins that compile the files of
    one Storybook folder.
  - **Standalone stylesheet:** a configured or declared stylesheet that no
    module imports.
  - **Render input key:** a digest that lets Mokly reuse a render while its
    inputs stay equal. Serve reloads each open frame whose key moved.
  - **Evidence:** the files that a plugin of a setup loads or reports with
    `this.addWatchFile` during a transform, with their digests, and the
    metadata inputs of that setup.
- **Background:**
  - The section "The Graph Of Each File" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` gives a standalone
    stylesheet the setup of one folder. The steps are: the Storybook folder
    of the deepest root that holds it, then the deepest Storybook folder
    whose parent holds it, then the folder of the first root that names one.
  - The same page says that the render input key of an entry comes from the
    module graph of its own graph.
  - The section "Invalidation Through The Render Graph" of
    `docs/protocol/mokly-watch.md` says that, with several folder graphs, the
    setup inputs of a graph move the keys of that graph.
  - The section "Inputs And Serve" of
    `docs/protocol/mokly-vite-adapter-inputs.md` makes each file that a
    plugin loads or reports during a transform an input of the setup.
  - Vite 8.3.8 reports each `@import` of a stylesheet with `addWatchFile`.
    `@tailwindcss/vite` reports each file that it scans.
  - The core makes the first selection step, in `root_folder`. The sidecar
    makes the other steps, in `stylesheetFolder`. The sidecar then adds the
    setup inputs of every other setup to the metadata inputs of the result,
    at `vite-compiler.ts:155-165`.
  - With two or more folders, the side's environment holds no setup digest,
    because the compiled recipe has no single setup, at
    `packages/mokly/src/sidecar/vite-recipe.ts:75-80`.
- **Problem:**
  - `local_input_digest` merges the evidence of all standalone stylesheets
    into one digest. `graph.rs:150-157` adds it to the environment of the
    side, and `build_folders` copies that environment into the key of every
    folder graph.
  - So when only the `ui` setup reports a file during a stylesheet
    transform, an edit of that file also moves every key of the `web`
    folder.
  - An edit of the Vite config of the `web` setup also moves the `ui` keys,
    because the sidecar adds the inputs of every other setup to each
    stylesheet result.
- **Impact if no action:** Serve recomputes views in unrelated folders after
  such an edit, reloads their frames, and loses their cached fragments.
- **Root question:** How does each input of the transform of a standalone
  stylesheet move only the keys of the folder graphs whose setup owns that
  input?
- **Options:**
  - **A.** Group the existing digest by the setup selected for each
    stylesheet. Add a two-folder regression that checks that the key of the
    other folder stays equal. A keeps the inputs of other setups in each
    result. Effort: Medium.
  - **B.** Return the selected setup identity with each stylesheet result.
    Use it to attach the evidence to the render inputs of the same setup.
    B keeps the inputs of other setups in each result. Effort: Medium.
  - **C.** Collect JavaScript and stylesheet evidence in one record at the
    setup boundary, and build the keys after each setup supplied both kinds.
    This changes the order of preparation. Effort: Large.
  - **D.** Group the evidence in the core only, with the first selection
    step:
    - When `root_folder` gives a folder that has a folder graph, add the
      evidence of that stylesheet to the `resolution_digests` of that graph.
    - Keep all other evidence in the digest of the side.
    - Keep the full digest in the fallback key, and keep the path of one
      folder unchanged. Add a two-folder test.
    - Cost: a stylesheet outside every root still moves the keys of every
      folder, and the inputs of other setups still cross folders. Effort:
      Small.
  - **E.** Apply B, and split the result by setup:
    - The sidecar returns the selected folder with each stylesheet result.
    - It puts the inputs of the other setups into a separate field, which
      only the stylesheet record stamps and watches, as `record_inputs` does
      for env inputs and folder probes.
    - The core adds the reports and metadata of the selected setup to the
      `resolution_digests` of its folder graph, as `include_styles` does for
      imported stylesheets.
    - Keep the full digest in the fallback key, and keep the path of one
      folder unchanged.
    - Add a two-folder test: a `ui` report moves only `ui` keys, and an edit
      of the `web` setup keeps the `ui` keys.
    - The new fields go into the `ViteCss` result type at
      `crates/mokly-sidecar/src/results.rs:147`. Regenerate its TypeScript
      type, `packages/mokly/src/generated/sidecar/ViteCssResult.ts`.
    - Cost: one more result field and its generated type. The cached bundle
      keeps the selected folder. Effort: Medium.
  - **F.** Move the whole selection into the core. The core knows the
    configuration order. The bundle result already carries the Storybook
    setup candidates and the directories that they selected, in the
    `storybook_setups` field at `crates/mokly-sidecar/src/vite_recipe.rs:28-35`.
    The core sends `storybookFolder`, and the sidecar selection and
    `rootStorybookFolder` go. Effort: Large.
- **Left out:**
  - Drop the evidence of standalone stylesheets. A file that configured CSS
    reports must still move the JavaScript keys of the same setup, as the
    test at `tests/vite_stylesheet_watch.test.ts:44` requires.
  - Transform each standalone stylesheet once in each folder graph. B, D,
    and E are better on every point.
  - Write one digest for the side into the protocol. It fails the goal.
- **Wider fix:** E. The transform gives its setup identity and its own
  evidence to the key calculation, also when the default setup supplies the
  stylesheet.
- **Previous examples:** Commit `6c203b915` kept the keys of unaffected Serve
  renders. [render-key-input-roles.md](./render-key-input-roles.md) records
  the same class for files that plugins report during JavaScript
  transforms.
- **Related:**
  - [render-key-input-roles.md](./render-key-input-roles.md): the same
    class. Give the new evidence field of E and the per-module list of its
    option C one shape. Neither item waits for the other.
  - [folder-graph-key-projection.md](./folder-graph-key-projection.md): the
    same code, `render_calculation.rs:127-131` and `graph.rs:150-157`. E
    stores the evidence of each setup in its folder graph record, as
    `include_styles` does, so that item then carries it with no special
    case. Fix this item first.
  - [shared-preview-css-per-folder.md](./shared-preview-css-per-folder.md):
    a shared wider fix. Both need each stylesheet build to carry the folder
    whose setup made it. Neither item waits for the other.
  - [vite-stylesheet-keys-copy-lookups.md](./vite-stylesheet-keys-copy-lookups.md):
    the same result type. It changes the `metadataInputs` of the same
    `ViteCssResult`, and the status line of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` names both items.
    Give the new fields of both one shape. Neither item waits for the other.
- **Recommendation:** E. It keeps the selected setup and its evidence
  together where Mokly reads them. D is a safe Small first step when the
  boundary change must wait.
- **Action:** fix after merge, apply E, because it changes the result of the
  sidecar's stylesheet transform, and only catalogues with several Storybook
  folders under the Vite adapter meet the cost.
- **Done when:** An input of a standalone stylesheet moves only the keys of
  the folder graph whose setup owns it, and the status line of
  `docs/protocol/mokly-vite-adapter-folder-graphs.md` no longer names this
  item.
