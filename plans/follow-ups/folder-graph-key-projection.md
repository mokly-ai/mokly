# Folder graph keys copy generation fields by hand

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, finding 121, its wider fix: option E. Updated on 2026-12-01 from the branch `calummoore/mokly-storybook-integration`, Milestone 38 review round 1 of `plans/storybook-support.md`, finding 354 and its check. Options A to F of that finding are options F to K here.
- **Location:** `crates/mokly-graph/src/render_calculation.rs:120-171`, the `build_folders` function, with the drop of foreign keys at lines 161-165, `:36-58`, the `build` function, and `:60-118`, the `build_graph` function, `crates/mokly-graph/src/render_preparation.rs:44-142`, `Prepared::new`, with the module records at lines 79-85 and the exporters at lines 112-132, `:153-168`, the `exporters` method, `:171-223`, the `story_bindings` function, and `:226-264`, the `folder_story_registrations` function, `crates/mokly-render/src/graph.rs:149-160`, the copy of the generation on the Vite path, and `crates/mokly-graph/src/_tests_/render_folder_graph_tests.rs`, the test `folder_render_keys_follow_import_edges_css_bindings_and_story_registrations`.
- **Reason:** G restructures how every folder graph computes its render keys, beyond the story registrations of the track I branch, and the current calculation keeps the correct keys.

- **Source:** Review.
- **Category:** Code structure.
- **Terms:**
  - **Folder graph:** the separate Vite module graph and setup of one
    Storybook folder. The generation lists one for each folder in
    `folder_graphs`.
  - **Generation:** the `JavaScriptGeneration` record of one compiled
    JavaScript bundle. The core reads its modules, digests, environment, and
    story registrations to compute render keys.
  - **Render input key:** a digest that decides whether Mokly can reuse the
    render of an entry.
  - **Story registration:** a record that ties a component to its stories
    entry. It holds an identity, the `contentSlots` value, and the modules of
    each graph that define or export the component.
  - **Key job:** the calculation of the render input key of one entry
    module, which `build_graph` schedules for each exporter.
- **Background:**
  - Under the Vite adapter, the sidecar makes folder graphs only with two or
    more Storybook folders.
  - `build` calls `build_folders` when `folder_graphs` is not empty. For each
    folder graph, `build_folders` builds a new `JavaScriptGeneration`:
    - It copies the modules and the digests of the folder graph.
    - It copies four shared fields of the one generation: the Storybook
      previews, the runtime packages, the unattributed handles, and the story
      registrations.
    - It puts the folder and the setup digest into the environment.
    - It sets every other field to an empty value.
  - `build_folders` then calls `build_graph` with the folder name.
    `Prepared::new` passes that name to `story_bindings`, which selects the
    modules of the folder from each story registration.
  - Since fix round 2 of 2026-11-30, `build` first resolves the identity of
    each registration whose component has no known module.
    `folder_story_registrations` computes it from the import closure of its
    stories module in the graph of its stories file. `build` then copies the
    whole generation with those identities before it calls `build_folders`.
  - The render key code reads none of the fields that `build_folders` sets to
    an empty value today.
  - The watch rules require that a registration edit moves the keys of the
    consumers in each graph that can observe it. Unrelated consumers keep
    their keys. See `docs/protocol/mokly-watch.md`, section "Invalidation
    Through The Render Graph".
  - Before fix round 2 of 2026-11-30, the copy ended with
    `..Default::default()`. A check found that removing the copy of
    `story_registrations`, or passing an empty folder name, left every test
    passing. The fixture of the registration key test had one Storybook
    folder, so it ran the path of one graph.
  - Fix round 2 of 2026-11-30 applied option D below. The folder graph test
    now adds a registration with modules in two folder graphs and checks the
    keys of its consumers. `build_folders` lists every field of the folder
    generation, with no `..Default::default()`. A new field of
    `JavaScriptGeneration` then fails to compile there until its author
    places it.
  - The sidecar gives each entry module to exactly one folder graph, at
    `packages/mokly/src/sidecar/vite-entries.ts:33-57`. A folder graph also
    holds the modules of the entries of other folders that it imports.
  - `Prepared::new` makes an exporter of each binding whose module is in the
    graph, at `render_preparation.rs:112-132`. So `build_graph` schedules a
    key job for each imported entry of another folder, and `build_folders`
    drops that key, at `render_calculation.rs:161-165`. No test has a folder
    that imports an entry of another folder.
  - `folder_story_registrations` encodes the module records of each graph
    that owns an opaque story registration, at `render_preparation.rs:250-256`.
    `Prepared::new` then encodes the same records again, at `:79-85`.
  - The Vite path of `crates/mokly-render/src/graph.rs:149-160` clones the
    whole generation only to add the digest of the standalone stylesheets
    to its environment.
- **Problem:**
  - The folder projection still builds a partial generation and copies each
    shared input by hand. The author of a new field must choose its value in
    `build_folders`. An empty value there leaves that input out of the keys
    of every folder graph, and no test fails. The graph name also travels as
    an argument beside the copy.
  - The key calculation also runs key jobs for the entries of other folders
    and drops their results, and it encodes the module records of a graph
    twice. Two paths clone a whole generation to change one input.
- **Impact if no action:** A later input that a folder graph needs can miss
  its keys. Serve and Changes can then reuse a stale render in a folder
  graph, while the tests of one graph still pass. Preparation also copies
  module data and runs key work whose results it drops.
- **Root question:** How does the key calculation of each folder graph read
  every shared input and its own name in place, and compute only the keys
  that it keeps?
- **Options:**
  - **A.** Extend the folder graph test with a registration that names
    modules in two graphs. Change its identity or its binding, then assert
    the changed consumer keys and an unchanged unrelated key. Use
    `RenderKeys::build`. Fix round 2 of 2026-11-30 applied A as part of D.
    Effort: Small.
  - **B.** Extend the sidecar integration fixture with two Storybook folders.
    Edit a registration in one folder, and assert that the consumer key of
    the other folder changes while an unrelated key stays equal. This also
    checks the transport. Effort: Medium.
  - **C.** Extend the generated reference key tests with folder graphs and
    registration edit sequences, and compare each result with independent
    closure calculations. This is a test for the class, so it needs the
    user. Effort: Medium.
  - **D.** Apply A, and list every field of the folder generation in
    `build_folders`, with no `..Default::default()`. Fix round 2 of
    2026-11-30 applied D. Effort: Small.
  - **E.** Apply A, and stop building a partial generation for each folder.
    `build_graph` and `Prepared::new` read the shared inputs from the one
    generation. They read the modules, the digests, the environment suffix,
    and the graph name from one view of each folder graph. Effort: Medium.
  - **F.** Give the folder path a separate reader over its stored module and
    evidence tables, and limit key jobs to the entries that the folder owns.
    This adds a second input reader. Effort: Medium.
  - **G.** Apply E, so that both paths supply one borrowed set of key inputs.
    Select key jobs from the entries that the folder owns, and keep its whole
    module graph for dependency lookup. Encode the module records of each
    graph once, and give them to both `folder_story_registrations` and
    `Prepared::new`. Prove once on a two-folder fixture that every owned key
    stays byte-identical, and save the evidence under `.context/`. Effort:
    Medium.
  - **H.** Store the same graph type for builds with one folder and with
    several folders. Keep the combined source inventory apart. This reaches
    the catalogue and compiler boundaries. Effort: Large.
  - **I.** Select the key jobs only. Pass the roots of the folder to
    `build_graph`, make `Prepared::exporters` skip the exporters that the
    folder does not own, and remove the filter at
    `render_calculation.rs:161-165`. Keep the binding records of every
    exporter. Effort: Small.
  - **J.** Apply G, and let `RenderInputs` carry the resolved story
    registrations and the environment suffix as borrowed fields. `build` and
    the Vite path of `graph.rs:149-160` then stop cloning the whole
    generation. Effort: Medium.
  - **K.** Apply G, and keep the reuse facts of each folder graph, so that a
    Serve edit copies the unchanged keys, as commit `6c203b915` does for one
    graph. Effort: Large.
- **Left out:**
  - Change nothing beyond D. An empty value that an author chooses still
    passes.
  - Add more cases of one graph. They cannot detect an input that the folder
    projection drops.
  - Send a list of registrations for each folder from the sidecar. E is
    better on every point.
  - Add a runtime check of the folder generation. It misses both mutations of
    the check, and it adds a validation.
  - Remove the modules of other folders from the graph. The closures of the
    owned entries still read them.
  - A test that counts key jobs. A refactor gets no new test, and a
    performance run is a one-time proof.
- **Wider fix:** J. With borrowed fields, no path clones a generation to
  change one input, and no input of the generation can miss the keys of a
  folder graph. C is a detection test, and the reference model in
  `crates/mokly-graph/src/_tests_/render_reference.rs` holds neither
  registrations nor folder graphs.
- **Previous examples:** None found for a missing input in the folder
  projection. Before fix round 2, the folder graph test checked import
  edges and class maps, but not registrations. Commit `6c203b915` removed
  redundant key work in the Serve path of one graph.
- **Related:**
  - [story-registration-keys-for-late-loaded-modules.md](./story-registration-keys-for-late-loaded-modules.md)
    shares code. Both read the per-graph `modules` lists in `story_bindings`,
    with the folder name that `build_folders` passes.
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md)
    shares data. It decides which modules the sidecar writes into the list of
    each graph. G does not wait for it.
  - [vite-standalone-stylesheet-evidence-by-setup.md](./vite-standalone-stylesheet-evidence-by-setup.md)
    shares code: `render_calculation.rs:127-131` and `graph.rs:149-160`. Its
    fix stores the evidence of each setup in its folder graph record, so G
    then carries it with no special case. Fix that item first.
- **Recommendation:** G, changed from E on 2026-12-01, when a review of the
  Storybook integration branch added the dropped key jobs to this item. G
  holds E and adds the job selection, so each folder graph reads its inputs
  in one place and computes only the keys that it keeps. J best protects the codebase, but its change
  of `graph.rs` overlaps the fix of the standalone stylesheet item.
- **Action:** fix after merge, apply G, because G restructures the key
  projection of every folder graph, and the current calculation keeps the
  correct keys.
