# Serve misses edits of presets outside the roots

- **Severity:** High. **Likelihood:** Rare. **Effort:** Large. **Confidence:** High. **Harder later:** No.
- **Kind:** Needs decision.
- **Added:** 2026-11-29, from round 1 of the implementation review of the
  branch `calummoore/storybook-track-h-storybook-setup-on-mc34`. The finding
  check of code area C found it as a new problem inside the scope. The fix
  round of that review, commit `bc8205768`, recorded it here, because the fix
  needs a wider change. The fresh check of this item on the same day raised
  the severity from Medium to High, narrowed the problem, and found three
  rules in force that option C changes.
- **Location:**
  - `packages/mokly/src/sidecar/vite-config-resolution.ts:129`,
    `recordLocalModule`, which returns at lines 134 to 138 before it records
    the file, and lines 117 to 125, where the resolve hook sends a bare
    specifier of a repository-owned importer to `ViteLookup.sync`.
  - `packages/mokly/src/sidecar/path-scope.ts:23`, `repositoryOwned`, and
    `packages/mokly/src/sidecar/module-paths.ts:142`,
    `ModulePaths.dependencyDirectory`, the two checks that let the hook record
    a file.
  - `packages/mokly/src/sidecar/vite-setup-snapshot.ts:130`, `confinedInputs`,
    `packages/mokly/src/sidecar/resolution-inputs.ts:115`, `metadataPath`, and
    `packages/mokly/src/sidecar/resolution-inputs.ts:60-70`, the loop of
    `resolutionInputs`, which `packages/mokly/src/sidecar/vite-metadata.ts:44`
    calls. These steps admit each recorded setup read.
  - `packages/mokly/src/sidecar/module-paths.ts:153`, `ModulePaths.location`,
    `:263`, `ModulePaths.resolveSync`, and `:120`, `ModulePaths.name`, which
    throws at lines 129 to 131.
  - `packages/mokly/src/sidecar/vite-setup-input.ts:24`, `setupChanged`, whose
    error message holds the input name.
  - `crates/mokly-render/src/bundle_finish.rs:53`, the `resolution_files` of
    the JavaScript generation, the watch list of Serve. Lines 58 to 62 keep
    only the paths under the repository.
  - `crates/mokly-render/src/sources.rs:38`, `SideTree::mapped`, which decodes
    the input names of the reuse check.
  - `crates/mokly-watch/src/plan.rs:42`, `Plan::resolution`, and
    `crates/mokly-watch/src/native_scan.rs:11`, `parents`, which register the
    watches of these names.
  - `docs/protocol/mokly-vite-adapter-inputs.md`, section "Inputs And Serve",
    which holds the requirement.
- **Reason:** Each option changes a rule in force or adds a rejection, and no
  user decision covers that change.

- **Source:** Review: the fix round of track H, on 2026-11-29. Track H is the
  part of the Storybook support work that loads Storybook's setup under the
  Vite adapter. The finding check of round 1 of its review found the problem,
  and its fix round recorded it.
- **Category:** Product bug.
- **Terms:**
  - **Vite adapter:** The optional compile path that compiles the JavaScript
    of a catalogue through the project's own Vite setup, in Mokly's Node
    sidecar process.
  - **Source root:** The checkout that one side of a comparison compiles: the
    working repository for the head, and the extracted base commit for the
    base.
  - **Selected dependency roots:** The dependency directories that the core
    selects for one side, under the section "Source And Dependency Files" of
    `docs/protocol/mokly-sidecar-modules.md`.
  - **Setup digest:** The digest of the names and the bytes of the inputs of
    one setup. It is part of the render input key, the key that decides when
    Mokly renders an entry again.
  - **Serve:** Mokly's development server. It rebuilds the catalogue when a
    watched input changes, and its render store keeps rendered documents
    across restarts.
- **Background:**
  - Under the Vite adapter, the sidecar loads the Vite setup of each Storybook
    folder in Node, with Storybook's preset loader. Node loads `main.*`, the
    files that it imports, and the preset modules of the folder.
  - While a setup loads, a Node resolve hook resolves each import and then
    calls `recordLocalModule` for the resolved file. That function records the
    file and the digest of its bytes as a setup read.
  - The hook sends a bare specifier of a repository-owned importer, such as
    `main.*`, to `ViteLookup.sync`. That function reaches `ModulePaths.name`
    through `ModulePaths.resolveSync`. Under Storybook's setup, Node itself
    resolves each other import: a relative or an absolute specifier, and each
    bare specifier of an importer that is not repository-owned, such as
    Storybook's preset loader.
  - After the load, `confinedInputs` maps each recorded read with
    `metadataPath` and names it with `ModulePaths.metadataName`.
    `resolutionInputs` also takes each setup file. It needs the source root or
    a dependency directory that holds the file, and it throws without one.
    These names and digests give the setup digest.
  - These steps map a file through `ModulePaths.location`. The last branch of
    that function calls `ModulePaths.name`, which throws
    `module {basename} is outside sourceRoot and selected dependency roots`
    for a file outside the source root, the selected dependency roots, and
    the repository mapping. The repository mapping is the set of repository
    roots whose files map into the source root, at `module-paths.ts:165-179`.
    So a bare import of `main.*` that resolves outside these roots already
    fails the setup with that error.
  - In the core, `stamp` in `crates/mokly-render/src/bundle_attempt.rs:179-184`
    joins each input name to the repository. The reuse check,
    `InputStamp::matches` at `crates/mokly-render/src/input_stamp.rs:151`,
    which `crates/mokly-render/src/bundle.rs:75` calls, reads each name that
    is not a source name through `SideTree::mapped`. That method knows
    only the names of installed inputs and of dependency inputs, such as
    `node_modules/.mokly-roots/{index}/` names. `INSTALLED_INPUT_PREFIX` is at
    `crates/mokly-render/src/source_paths.rs:12` and at
    `packages/mokly/src/sidecar/source-dependencies.ts:14`.
  - In Serve, `finish` in `crates/mokly-render/src/bundle_finish.rs` builds
    the watch list `resolution_files` and drops each path outside the
    repository. `PlanInputs::of` in `crates/mokly-cli/src/serve_watch_plan.rs`
    gives that list to `Plan::resolution`, which joins each name to the
    repository. `native_scan::parents` and `input_parents` register only the
    directories inside the repository or inside an admitting root.
    `Plan::stylesheet_resolution` at `crates/mokly-watch/src/plan.rs:57` gives
    each external stylesheet input its admitting directory, through
    `admitted` in `crates/mokly-watch/src/stylesheet_inputs.rs:6`.
  - Other code also takes each entry of `resolution_files` as a name under
    the repository: `stylesheet_commit.rs:60` in `CachedStylesheets::deliver`,
    `stylesheet_compiler.rs:165`,
    `stylesheet_weight.rs:38`, and `vite_base_env.rs:88` in
    `crates/mokly-render/src`, and `crates/mokly-graph/src/graph.rs:130`.
  - The section "Inputs And Serve" of
    `docs/protocol/mokly-vite-adapter-inputs.md` makes "the files that
    `main.*` imports, the preset modules that Storybook's preset loader
    loads" inputs, with no root limit. It says: "A change to one of them
    causes a rebuild, reloads the setup, and moves the render input key of
    every entry that the setup compiles."
  - Three rules in force limit how Mokly can name and watch such a file:
    - The section "Source And Dependency Files" of
      `docs/protocol/mokly-sidecar-modules.md` says: "Logical names use POSIX
      separators and contain no absolute or parent path."
    - The section "Module Graph" of `docs/protocol/mokly-vite-adapter.md`
      says: "No Vite diagnostic or `diagnostic` event shows an absolute path
      or a virtual module." `setupChanged` puts the input name in its error.
    - The section "Denial Rules" of `docs/protocol/mokly-watch.md` admits an
      exact input outside the repository only inside a selected dependency
      root or a nested `node_modules` directory that package lookup reaches.
      Serve never watches the cache directory of the operating system. When
      Serve cannot resolve that cache directory, it watches no such input
      outside the repository.
  - The section "Source And Dependency Files" also says that "A file outside
    source, repository mapping, and selected dependencies fails closed for
    JavaScript and CSS alike". It speaks of the imports of the bundle. All
    options below assume that it does not cover the setup files that Node
    loads, as the "Left out" of
    `plans/follow-ups/vite-config-entry-confinement.md` assumes. If the rule
    covers them, option A applies a rule in force.
  - `build` and `publish` load the setup in a new process and read no render
    store, under the section "Stored Documents" of
    `docs/protocol/mokly-render-store.md`. So their output stays right.
- **Problem:** Under Storybook's setup, `recordLocalModule` skips each file
  that is neither repository-owned nor inside a dependency directory. So a
  file outside the source root and the selected dependency roots that Node
  itself resolves is no setup input: a preset that Storybook's preset loader
  resolves, such as one that `npm link` puts outside the checkout, or the
  target of a relative or absolute import of `main.*`. An edit of such a file moves no setup digest and starts no rebuild
  in Serve.
- **Impact if no action:** Serve keeps the old setup after an edit of such a
  file until it restarts. After a restart, its render store can still give
  the documents of the old setup, because their render input keys did not
  move.
- **Root question:** How do Serve and the render input keys see an edit of a
  setup file that Node loads from outside the source root and the selected
  dependency roots?
- **Options:**
  - **A.** Fail the setup with a confinement error when Node resolves a
    preset module or a `main.*` import outside the source root, the selected
    dependency roots, and the repository mapping. `ViteLookup.sync` already
    fails a bare import of `main.*` in this way. The project then moves the
    file into the checkout. It adds a rejection, which needs the user, and it
    fails a project whose own Storybook works. Effort: Small.
  - **B.** Keep the skip, and give one sidecar `diagnostic` event for each
    skipped file, as the inputs page does for a plugin report outside these
    roots. The event names the file without an absolute path, for example by
    its base name. State the limit on the inputs page. It narrows the reload
    rule of that page and adds terminal text, so it needs the user. Effort:
    Small.
  - **C.** Admit each such file as a setup input:
    - Give it an input name of a new kind: a fixed prefix, as
      `INSTALLED_INPUT_PREFIX` is for installed inputs, and then the real
      path of the file.
    - Let `recordLocalModule` record it, and let `confinedInputs` and
      `resolutionInputs` admit it under that name. `resolutionInputs` also
      names the directory of each file, with `ModulePaths.metadataName` at
      `resolution-inputs.ts:96`, so give that directory the same name kind,
      or keep the file out of the directory list. The setup digest then sees
      the edits of the file.
    - Decode the new name kind in `SideTree::mapped`, so that the reuse check
      reads the file.
    - Give Serve the physical path in a new field of the JavaScript
      generation, not in `resolution_files`, because the code above takes
      each entry of that list as a name under the repository. Watch the file
      with an admitting directory, such as its parent directory, as
      `Plan::stylesheet_resolution` does for an external stylesheet input.
      Keep both cache directory rules of `docs/protocol/mokly-watch.md`.
    - Test an edit of a linked preset outside the checkout in Serve, and the
      setup digest of a fresh compile after that edit.
    - Cost: it changes three rules in force. The input name and the message
      of `setupChanged` then hold an absolute path, against the naming rule
      and the diagnostic rule. Serve watches an exact input outside every
      admitted root, against the watch admission rule. A digest of the real
      path in place of the path keeps the first two rules, but then no
      message can name the file.
    - Effort: Large.
  - **D.** Give every setup file outside the source root and the selected
    dependency roots one input record, with a stable name that holds no
    absolute path and its physical watch path. It covers the files of this
    item, the env files of an outside `envDir`, and the targets of dotenv
    links. One naming rule and one watch admission rule in the protocol then
    cover all of them. Cost: it waits for the answers to two related items
    that need the user, and it changes the env inputs too. Effort: Large.
- **Left out:**
  - Change nothing. It fails the goal, because Serve and the render input
    keys miss the edits.
  - A recursive watch of the directory of each outside file. It takes in
    unrelated files and their rebuilds. C registers only the admitting
    directory of each file and acts only on the events of that file.
  - A timer that compares the digest of each outside input. It adds a delay
    and a new watch runtime rule. Option D of
    `plans/follow-ups/vite-env-link-target-watch.md` records that approach.
- **Wider fix:** D. One naming rule and one admission rule for every setup
  file outside the roots prevent this class for presets, env files, and link
  targets together.
- **Previous examples:**
  - `plans/follow-ups/vite-outside-env-directory.md`: the env files of an
    outside `envDir` meet the same `ModulePaths.name` error.
  - `plans/follow-ups/vite-env-link-target-watch.md`: Serve misses an edit
    of a dotenv link target outside the repository, through the same watch
    list.
- **Related:**
  - `plans/follow-ups/vite-config-entry-confinement.md`: the same code. Its
    option D checks each config entry with the location rule of
    `metadataPath` before the entry runs. Its "Left out" names a check of the
    presets in the Node resolve hook as a new rejection that needs the user,
    which is option A here. It also rejects an absolute input name, because a
    setup input needs a logical name, which is the naming conflict of C here.
    Whichever fix lands second keeps the rule of the first.
  - `plans/follow-ups/vite-outside-env-directory.md`: the same cause, for env
    files. It waits for the user. Its option D names an outside env
    candidate with a fixed prefix and its file name, with no absolute path. C
    here names an outside file by its real path, so the two naming rules
    conflict. One answer of the user should choose the naming rule of both
    items. Option D here waits for its answer.
  - `plans/follow-ups/vite-env-link-target-watch.md`: the same watch list and
    the same watch admission question. It waits for the user, because a watch
    of an env file outside the repository changes the watch admission rule. C
    here changes the same rule, so one answer can settle the watch of both
    items. Option D here waits for its answer.
  - `plans/follow-ups/installed-module-watch-paths.md`: the same watch list.
    Its option E gives each JavaScript watch path the dependency directory
    that admits it, and keeps the repository limit for other inputs. C here
    adds an exact input that no dependency directory admits, so the fix that
    lands second must keep both rules.
  - `plans/follow-ups/vite-setup-read-time-evidence.md`: a shared fix. Its
    wider fix C adds a read-time digest to each setup input record, also for
    Storybook's preset loader. That record holds the files that
    `recordLocalModule` records, and C here adds a new kind of input to it.
    Build both changes on one record.
  - `plans/follow-ups/vite-config-modules-own-url.md`: the same code. Its
    option D replaces the config bundle with Node module hooks and changes the
    resolve hook in `vite-config-resolution.ts`, which calls
    `recordLocalModule`. The fix that lands second keeps the record of the
    first.
  - `plans/follow-ups/vite-sass-outside-root-reads.md`: the same class, under
    the same section "Inputs And Serve": Mokly drops a read outside the
    selected roots. Its options D and E confine or fail such reads, the
    opposite direction to C here. The link is weak, because the code differs.
  - `plans/follow-ups/vite-static-build-input-evidence.md`: work that waits
    for the answer. If C or D admits setup files outside the roots, the
    static build rule of that item must say whether they take part.
  - `plans/follow-ups/vite-virtual-module-entry-name.md`: a weak link. The
    error of `setupChanged` follows the rule of
    `docs/protocol/mokly-vite-adapter.md:139-140`
    ([Module Graph](../../docs/protocol/mokly-vite-adapter.md#module-graph): "No
    Vite diagnostic or `diagnostic` event shows ...") that no Vite diagnostic
    shows a virtual module, and option C of that item changes that rule.
  - `plans/follow-ups/vite-storybook-setup-file-reads.md`: the same section
    and the same list of Storybook setup inputs. That item decides whether
    the synchronous file reads of the setup load inside the roots are setup
    inputs. This item decides how Mokly names and watches a preset file
    outside the roots. Neither waits for the other.
- **Recommendation:** C. It gives these files the rebuild that the inputs
  page promises, and it rejects no project whose own Storybook works. D best
  protects the codebase, but it waits for two answers of the user.
- **Action:** ask the user, because C changes three rules in force that no
  user decision covers: the naming rule and the diagnostic rule, which allow
  no absolute path, and the watch admission rule of
  `docs/protocol/mokly-watch.md`.
