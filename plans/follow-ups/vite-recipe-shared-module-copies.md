# Vite recipes repeat module code for each request

- **Severity:** Medium. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Outside the scope.
- **Added:** 2026-11-29, from round 2 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`. The check of
  finding 303 found it outside the scope of that round, because the walk and
  the page text came before the fix round that the round reviewed. Updated
  the same day after a fresh check of the item, with the lines of commit
  `1532fd291`.
- **Location:** Lines at commit `1532fd291`:
  - `docs/protocol/mokly-vite-adapter-folder-graphs.md:218-220`, the second
    bullet of the section "Limits", which states one copy of a shared
    module's code for each graph. Later protocol edits moved this bullet to
    lines 208-210.
  - `packages/mokly/src/sidecar/vite-graph.ts:32-52`, `walk` in `walkVite`.
    Line 37 keys each fetch record by the import URL and the importer, and
    line 41 stores the full result of Vite. Lines 53-72 walk the deferred
    renderer import, and keep its records only when the renderer compiles.
  - `packages/mokly/src/sidecar/vite-fetch.ts:81-89`, which asks Vite for each
    fetch with `cached: false` at line 87, so each result holds the full
    transformed code. Line 100 asks in the same way for a repository-owned
    file that Vite externalizes.
  - `packages/mokly/src/sidecar/vite-recipe.ts:61` and `:74`, where the recipe
    takes the records of each folder graph, or of the one graph, as they
    are.
  - `packages/mokly/src/sidecar/vite-evaluate.ts:206-211`, `:242`, and
    `:250-255`, where replay answers each request of the module runner of
    Vite from a map keyed by URL and importer, and returns the recorded
    result with its code. Line 96 gives replay the records of each folder
    graph.
  - The readers of the records on the compile side, which read the result
    but not its code: `vite-graph.ts:46`, `:112`, and `:128`,
    `vite-graph-compile.ts:56-57`, and `vite-declaring-exports.ts:16`, all
    under `packages/mokly/src/sidecar/`.
  - `crates/mokly-sidecar/src/vite_recipe.rs:64-97`, the Rust types
    `ViteModuleFetch` and `ViteFetchResult` of a fetch record, and
    `crates/mokly-sidecar/src/vite_folder_graph.rs:22`, the `fetches` of
    each folder graph. `cargo xtask generate-types` writes their TypeScript
    types under `packages/mokly/src/generated/sidecar/`.
  - `packages/mokly/src/sidecar/recipe-size.ts:58-62`, which fails a recipe
    above the frame limit.
  - `packages/mokly/src/sidecar/README.md:911-926`, the entries of
    `vite-graph.ts` and `vite-recipe.ts`, and
    `crates/mokly-sidecar/README.md:671-672`, the text of the fetch records
    of `ViteRecipe`.
  - `tests/sidecar_vite_recipe.test.ts:13`, the replay test of a fresh
    sidecar.
  - The status line of `docs/protocol/mokly-vite-adapter-folder-graphs.md`,
    whose sentence on these copies the change that adds this item writes.
- **Reason:** The problem came before the fix round that the review checked,
  and B is a Large change of the fetch records of every Vite recipe.

- **Source:** Review.
- **Category:** Performance.
- **Terms:**
  - **Vite adapter:** the optional compile path that compiles a catalogue's
    JavaScript through the project's own Vite setup.
  - **Folder graph:** the modules that Mokly compiles with the Vite setup of
    one Storybook folder, when the roots of a catalogue name two or more
    Storybook folders.
  - **Compiled recipe:** the record of a Vite compile that the `bundle`
    reply carries, and that `restoreGeneration` sends to another sidecar
    process, which replays it without a transform.
  - **Fetch record:** one entry of a compiled recipe: the requested URL, the
    importer, and the result of Vite for that request.
  - **Frame limit:** the limit of 64 MiB of JSON bytes for one request or
    one reply of the sidecar transport.
- **Background:**
  - Under the Vite adapter, Mokly walks the imports of each graph before any
    evaluation. For each import, the walk asks Vite for the module by the
    URL of the import and by its importer. It stores each answer as a fetch
    record. It walks the imports of each module once, but it stores a record
    for each request.
  - Replay in another process answers each request of the module runner of
    Vite from these records, keyed by URL and importer. The runner asks for
    each import with its URL and its importer, also for a module that
    already ran (`node_modules/vite/dist/node/module-runner.js:1196-1209`,
    Vite 8.3.8). At line 1214 of the same file, it keys its module cache by
    the URL in the result. So replay needs one record for each request, with
    both URLs.
  - The section "Limits" of
    `docs/protocol/mokly-vite-adapter-folder-graphs.md` says: "The compiled
    recipe holds one copy of the code of such a module for each graph, under
    the recipe size rule." Such a module is a module that several graphs
    load. The status line of that page says that the recipe holds one copy
    for each module that imports it, in each graph.
  - Decision 18e of the Storybook work gives each Storybook folder its own
    graph. The user chose its option B on 2026-11-27. That option
    named this cost: "The compiled recipe holds one copy of a shared
    module's code for each graph that loads it. A recipe above the 64 MiB
    frame limit fails with `bundle-failed`. The spike did not measure recipe
    bytes."
  - A recipe above the frame limit fails the `bundle` with `bundle-failed`
    and this message:
    `Compiled bundle data needs {bytes} bytes. The sidecar limit is {limit} bytes. Reduce the bundle and retry.`
    The recipe goes in the `bundle` reply, and again in the
    `restoreGeneration` request.
  - Commit `e531693fd` added the walk on 2026-11-19, on the base branch
    `calummoore/mokly-storybook-integration`. So a recipe with one graph
    has the copies too. Commit `ab6a57c2b` added the page text on
    2026-11-28, on the branch that adds this item.
- **Problem:** Each fetch record holds the full transformed code, because
  each fetch asks Vite with `cached: false`. A module that N modules of one
  graph import has N records, so the recipe holds N copies of its code in
  that graph, not one. The recipe builder copies the records as they are.
- **Impact if no action:** The "Limits" bullet of the folder graph page and
  decision 18e count fewer bytes than the recipe holds. A large catalogue
  can pass the frame limit earlier, and then fails with `bundle-failed` in
  the `bundle` reply or in the restore request.
- **Root question:** How do the folder graph page and the compiled recipe
  agree on the copies of a module's code that one graph holds?
- **Options:**
  - **A.** Correct the page. The bullet of "Limits" says that the recipe
    holds one copy of a module's code for each module that imports it, in
    each graph, and the status line drops its sentence on these copies.
    Cost: the recipe stays larger than the cost that the user accepted in
    decision 18e. So A changes a stated limit, and it needs the user.
    Effort: Small.
  - **B.** Store one body for each module in each graph:
    - Only the recipe form changes. The walk keeps its records with the code
      in memory, so the readers of the compile side that **Location** names
      stay as they are.
    - Each graph of the recipe gets a table of bodies: the code of each
      resolved id, once.
    - A fetch record keeps the requested URL and the importer. Its result
      keeps each field but the code: the URL of the result, the resolved id,
      the file, and the `invalidate` flag. The result names its code by the
      resolved id.
    - The recipe builder in `packages/mokly/src/sidecar/vite-recipe.ts` moves
      each code into the table, for each folder graph and for the one graph.
      The replay map in `packages/mokly/src/sidecar/vite-evaluate.ts` puts
      the code back, so the runner of Vite gets the same result as today.
    - Change the record types in `crates/mokly-sidecar/src/vite_recipe.rs`
      and `crates/mokly-sidecar/src/vite_folder_graph.rs`, run
      `cargo xtask generate-types`, and change the README text that
      **Location** names.
    - In `tests/sidecar_vite_recipe.test.ts`, add a module that two modules
      of one graph import. Assert one body in the recipe, and render the
      restored recipe in a fresh sidecar.
    - The page text then holds as written, and the status line drops its
      sentence on these copies.
    - Cost: a change of the private recipe types between the core and the
      sidecar. They pass a recipe only between equal versions, and the
      bundle cache stores no Vite compile.
    - Effort: Large.
  - **C.** Store each distinct code once in the whole recipe, keyed by a
    digest of the code, and let each record name its digest. This also
    removes the copies across graphs when two graphs compile a module to the
    same code. The page text then states a smaller limit, so C needs the
    user. Cost: as B, with a digest of each body. Effort: Large.
- **Left out:**
  - Raise the frame limit: it keeps the copies, and it changes the frame
    rules of `docs/protocol/mokly-sidecar.md`.
  - Compress the frames: it keeps the copies in the recipe, and it changes
    the frame rules of `docs/protocol/mokly-sidecar.md`.
  - Store only the requests, and transform again at replay: it breaks the
    rule that `restoreGeneration` replays a recipe without a read of a
    current source file and without a transform, in the section "Recipes
    And Reuse" of `docs/protocol/mokly-vite-adapter.md`.
  - Change nothing: the page then states a limit that the code does not
    meet, which fails the goal.
- **Wider fix:** B. A body table for each graph cannot hold two copies of
  the code of one module in that graph. C also removes equal copies across
  graphs, but it changes the stated limit, so it needs the user.
- **Previous examples:**
  - At commit `f367de7ea`, a second walk for the renderer of each folder
    graph, at `packages/mokly/src/sidecar/vite-graph-compile.ts:54-82`,
    recorded the requests below the renderer again, also those that the
    graph had recorded. Commit `1532fd291` moved the renderer into the one
    walk of each graph, at `vite-graph.ts:53-72`, so a graph records each
    request once.
  - Each cached stylesheet record kept a copy of the cumulative PostCSS
    import list. For 400 records that share 500 paths of 80 bytes, the
    copies added about 79 MiB to a cache of 64 MiB. Commit `c345aa04a`
    replaced the list with a tag on the entry of each file, as
    `plans/follow-ups/workspace-import-resolution-record.md:38` records.
- **Related:**
  - `plans/follow-ups/vite-failed-dynamic-imports.md`: the same code. Its
    option B adds recorded failures to the fetch records of the compiled
    recipe, and replay throws them. B here changes the same record types and
    the same replay map, so one change of the types can serve both.
  - `plans/follow-ups/vite-replay-computed-imports.md`: the same code. Its
    replay fails with `Vite recipe has no recorded module fetch` for a
    request that the walk did not record. Its option C captures more modules
    in the recipe, which adds to the bytes that this item counts.
  - `plans/follow-ups/bundle-response-single-encoding.md`: the same code. That
    item removes the second serialization of a full reuse response, in the
    reuse branch of `packages/mokly/src/sidecar/session.ts` and the size
    count of `packages/mokly/src/sidecar/recipe-size.ts`. The copies here
    make each serialization of a Vite recipe longer.
  - `plans/follow-ups/plan-names-first-at-every-bound.md`: a weak link, the
    same function `checkRecipeSize`. Above the frame limit, that function
    drops a plan before it fails. A Vite result carries no plan
    (`packages/mokly/src/sidecar/vite-compiler.ts:119`), so the copies here
    reach only its failure.
  - `plans/follow-ups/plan-record-key-omits-vite.md`: a weak link, the same
    fact. That item relies on a Vite result that carries no plan, so the
    Vite settings cannot change a planned import target. Neither item waits
    for the other.
  - `plans/follow-ups/vite-virtual-module-entry-name.md`: a weak link. That
    item changes the missing-fetch message of replay, beside the replay map
    that B changes. The message names the importer of a request that has no
    record (`vite-evaluate.ts:244`).
  - `plans/follow-ups/vite-node-loading-rule.md`: a weak link, the same code
    in `vite-fetch.ts`. Its options B and C send more imports through the
    runner of Vite, so more fetch records hold code.
  - `plans/follow-ups/worker-native-load-versions.md`: a weak link, the same
    code in `vite-fetch.ts` and `vite-evaluate.ts`. Its option C compiles
    changed dependencies through Vite, so more fetch records hold code.
  - [sidecar-readme-split.md](./sidecar-readme-split.md): a weak link, the same
    file. Its options B and C move or rewrite the text of
    `packages/mokly/src/sidecar/README.md` that the **Location** here names, so
    a line pointer here can move. Neither item waits for the other.
- **Recommendation:** B. It makes the recipe meet the limit that the page
  states and that the user accepted in decision 18e, and it changes no
  requirement. C best protects the transport, but it changes the stated
  limit, so it needs the user.
- **Action:** fix after merge, apply B, because the problem came before the
  fix round that found it, and B is a Large change of the fetch records of
  every Vite recipe.
- **Done when:** The folder graph page and the compiled recipe agree on the
  copies of a module's code in each graph, and a test shows it. The status
  line of `docs/protocol/mokly-vite-adapter-folder-graphs.md` then has no
  sentence on these copies.
