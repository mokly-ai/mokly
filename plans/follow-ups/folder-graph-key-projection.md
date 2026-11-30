# Folder graph keys copy generation fields by hand

- **Severity:** Medium. **Effort:** Medium. **Confidence:** Medium. **Harder later:** No.
- **Kind:** Fix after merge.
- **Added:** 2026-11-30, from the branch `calummoore/storybook-track-i-story-component-usage-mpng`, track I of the Storybook support plan, review round 2, finding 121, its wider fix: option E.
- **Location:** `crates/mokly-graph/src/render_calculation.rs:120-171`, the `build_folders` function, `:36-58`, the `build` function, and `:60-118`, the `build_graph` function, `crates/mokly-graph/src/render_preparation.rs:44-142`, `Prepared::new`, `:171-223`, the `story_bindings` function, and `:226-264`, the `folder_story_registrations` function, and `crates/mokly-graph/src/_tests_/render_folder_graph_tests.rs`, the test `folder_render_keys_follow_import_edges_css_bindings_and_story_registrations`.
- **Reason:** E restructures how every folder graph computes its render keys, beyond the story registrations of the track I branch.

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
- **Problem:** The folder projection still builds a partial generation and
  copies each shared input by hand. The author of a new field must choose its
  value in `build_folders`. An empty value there leaves that input out of the
  keys of every folder graph, and no test fails. The graph name also travels
  as an argument beside the copy.
- **Impact if no action:** A later input that a folder graph needs can miss
  its keys. Serve and Changes can then reuse a stale render in a folder
  graph, while the tests of one graph still pass.
- **Root question:** How does each folder graph read every shared input of
  the generation and its own name when Mokly computes its render keys?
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
- **Left out:**
  - Change nothing beyond D. An empty value that an author chooses still
    passes.
  - Add more cases of one graph. They cannot detect an input that the folder
    projection drops.
  - Send a list of registrations for each folder from the sidecar. E is
    better on every point.
  - Add a runtime check of the folder generation. It misses both mutations of
    the check, and it adds a validation.
- **Wider fix:** E. With no copy, no input of the generation can miss the
  keys of a folder graph. C is a detection test, and the reference model in
  `crates/mokly-graph/src/_tests_/render_reference.rs` holds neither
  registrations nor folder graphs.
- **Previous examples:** None found for a missing input in the folder
  projection. Before fix round 2, the folder graph test checked import
  edges and class maps, but not registrations.
- **Related:**
  - [story-registration-keys-for-late-loaded-modules.md](./story-registration-keys-for-late-loaded-modules.md)
    shares code. Both read the per-graph `modules` lists in `story_bindings`,
    with the folder name that `build_folders` passes.
  - [story-lookup-across-folder-graphs.md](./story-lookup-across-folder-graphs.md)
    shares data. It decides which modules the sidecar writes into the list of
    each graph. E does not wait for it.
- **Recommendation:** E. It removes the copy, so each folder graph reads
  every shared input and its own name from one place.
- **Action:** fix after merge, apply E, because E restructures the key
  projection of every folder graph, beyond the story registrations of the
  track I branch.
